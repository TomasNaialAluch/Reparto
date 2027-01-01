// "Validar y facturar reparto": a la izquierda los pedidos del reparto con su estado, a la derecha el detalle del elegido
// para completar lo que falte (cliente, corte, kilos, precio). Con todo listo: crea las boletas (comprobante no fiscal),
// arma la lista en Mi Reparto e imprime los comprobantes y la lista. Nada de esto es factura electrónica de ARCA.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import PrintDocument from '../../PrintDocument';
import { BuscarOtro } from './PasarABoletaModal';
import ElegirProducto from './ElegirProductoModal';
import { leerPrecio } from '../../../utils/datosFiscales';
import { esConsumidorFinal } from '../../../utils/consumidorFinal';
import { conCliente } from '../../../utils/pedidoABoleta';
import { calcular, preciosPorProducto } from '../../../utils/armadoBoleta';
import { estadoDePedido, filasActivas, filasParaValidar, resumenDeLote } from '../../../utils/validarReparto';
import { nombreReparto } from '../../../utils/repartosPedidos';
import { guardarRecorrido } from '../../../acciones/recorridoReparto';
import { enOrdenDelRecorrido } from '../../../utils/recorridoReparto';
import { armarListaMiReparto, boletaYaCreada, clientesDeLista, imprimirComprobantes } from './accionesReparto';
import './facturarReparto.css';

const pesos = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const nombreCliente = (c) => String(c || '').split(' · ')[0];

export default function FacturarRepartoModal({ reparto, pedidos, fecha, boleta, onSoltar, onListaArmada, onCerrar }) {
  const { productos, nombreDe, fichaDe, clientes } = boleta;
  const [edits, setEdits] = useState(() => Object.fromEntries(pedidos.filter((p) => !p.boletaId).map((p) => {
    const cliente = fichaDe(p);
    return [p.id, { cliente, filas: filasParaValidar(p, productos, cliente) }];
  })));
  const [selId, setSelId] = useState(() => (pedidos.find((p) => !p.boletaId && estadoDePedido(edits[p.id]?.cliente, edits[p.id]?.filas || []).clave !== 'listo')
    || pedidos.find((p) => !p.boletaId) || pedidos[0])?.id || null); // arranca en el primero que hay que revisar
  const [cambiando, setCambiando] = useState(false);
  const [vista, setVista] = useState('lista'); // solo celular: 'lista' o 'detalle' (una cosa a la vez)
  const [guardarPrecios, setGuardarPrecios] = useState(true);
  const [ocupado, setOcupado] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [listaImprimir, setListaImprimir] = useState(null);
  const enCurso = useRef(false); // un solo trabajo a la vez, aunque se toque el botón dos veces

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape' && !ocupado) onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [ocupado, onCerrar]);

  // El orden se fija al abrir (los que tienen problemas primero) para que la lista no se mueva mientras se corrige.
  const [orden] = useState(() => {
    const rango = (p) => (p.boletaId ? 2 : estadoDePedido(edits[p.id]?.cliente, edits[p.id]?.filas || []).clave === 'listo' ? 1 : 0);
    return [...pedidos].sort((a, b) => rango(a) - rango(b)).map((p) => p.id);
  });
  const [filtro, setFiltro] = useState(() => (pedidos.some((p) => !p.boletaId && estadoDePedido(edits[p.id]?.cliente, edits[p.id]?.filas || []).clave !== 'listo') ? 'revisar' : 'todos'));
  const pendientes = pedidos.filter((p) => !p.boletaId);
  const hechos = pedidos.filter((p) => p.boletaId);
  const estadoDe = (p) => estadoDePedido(edits[p.id]?.cliente, edits[p.id]?.filas || []);
  const lote = resumenDeLote(pendientes.map(estadoDe));
  const problemas = pendientes.filter((p) => estadoDe(p).clave !== 'listo');
  const visibles = orden.map((id) => pedidos.find((p) => p.id === id)).filter(Boolean).filter((p) => {
    if (filtro === 'revisar') return !p.boletaId && estadoDe(p).clave !== 'listo';
    if (filtro === 'listos') return p.boletaId || estadoDe(p).clave === 'listo';
    return true;
  });
  const hayMas = problemas.filter((p) => p.id !== selId);
  const siguiente = () => { const n = hayMas[0]; if (n) { setSelId(n.id); setCambiando(false); setVista('detalle'); } };
  const resumenProblemas = Object.entries(lote.porClave).filter(([k]) => k !== 'listo')
    .map(([k, n]) => `${n} ${{ cliente: 'sin cliente', corte: 'con corte sin reconocer', kilos: 'sin kilos', precio: 'sin precio' }[k]}`).join(' · ');
  const ordenados = useMemo(() => [...productos].sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion), 'es')), [productos]);

  const sel = pedidos.find((p) => p.id === selId) || null;
  const edit = sel && edits[sel.id];

  const cambiarFila = (renglonId, cambios) => setEdits((e) => ({ ...e, [selId]: { ...e[selId], filas: e[selId].filas.map((f) => (f.renglonId === renglonId ? { ...f, ...cambios } : f)) } }));
  const cambiarPrecio = (renglonId, cambios) => cambiarFila(renglonId, { ...cambios, deFicha: false });
  const elegirCliente = (c) => { setEdits((e) => ({ ...e, [selId]: { cliente: c, filas: conCliente(e[selId].filas, c) } })); setCambiando(false); };

  // Un corte con dos precios en la misma boleta no se guarda en la ficha (no se elige uno sin preguntar): se avisa.
  const enDuda = guardarPrecios ? pendientes.flatMap((p) => {
    const { cliente, filas } = edits[p.id];
    return cliente?.id && !esConsumidorFinal(cliente) ? [...preciosPorProducto(filasActivas(filas))].filter(([, v]) => v.length > 1).map(([id]) => `${nombreDe(id)} de ${cliente.nombre}`) : [];
  }) : [];

  const facturar = async () => {
    const creadas = {};
    for (const p of pendientes) {
      const previa = await boletaYaCreada(p.id); // si ya tiene boleta (otra ventana u otro toque), no se crea otra
      if (previa) { creadas[p.id] = previa; continue; }
      const { cliente, filas } = edits[p.id];
      const activas = filasActivas(filas);
      let r;
      try {
        r = await boleta.crear(p, cliente, activas);
        if (!r) throw new Error('sin precio');
        if (guardarPrecios && cliente.id && !esConsumidorFinal(cliente)) { // al Consumidor final no: es gente distinta cada vez
          await Promise.all([...preciosPorProducto(activas)]
            .filter(([id, precios]) => precios.length === 1 && activas.some((f) => f.productoId === id && !f.deFicha))
            .map(([id, [precioKg]]) => boleta.guardarPrecioKg(cliente.id, id, precioKg, nombreDe(id)).catch(console.error)));
        }
      } catch (e) {
        console.error(e);
        throw new Error(`No se pudo crear la boleta de ${nombreCliente(p.cliente)}. Ya se crearon ${Object.keys(creadas).length}; las demás siguen pendientes.`);
      }
      creadas[p.id] = r;
    }
    return pedidos.map((p) => (creadas[p.id] ? { ...p, boletaId: creadas[p.id].boletaId, boletaTotal: creadas[p.id].total } : p));
  };
  // El recorrido es para el chofer. Si no se puede armar, las boletas y la lista salen igual, y se avisa.
  const armarRecorrido = async (ps) => {
    try { return await guardarRecorrido({ repartoId: reparto.id, pedidos: ps, fichaDe }); } catch (e) { console.error('No se armó el recorrido:', e); return null; }
  };
  const textoRecorrido = (r) => (!r ? ' No se pudo armar el recorrido: armalo desde Entregas y cobros.'
    : r.sinUbicar ? ` Recorrido armado. Sin ubicar en el mapa, al final: ${r.paradas.slice(-r.sinUbicar).slice(0, 5).map((p) => p.nombre).join(', ')}${r.sinUbicar > 5 ? ` y ${r.sinUbicar - 5} más` : ''}.` : ' Recorrido armado.');
  const armarLista = async (ps, recorrido) => {
    const id = await armarListaMiReparto({ reparto, fecha, clientes: clientesDeLista(enOrdenDelRecorrido(ps, recorrido), fichaDe) });
    await onListaArmada(reparto.id, id);
  };
  // Los comprobantes salen juntos; la lista del reparto se imprime con la ventana que ya usa Mi Reparto.
  const imprimir = async (ps) => { const clientes = await imprimirComprobantes({ pedidos: ps, fichaDe }); setListaImprimir({ clientes, fecha }); };

  const correr = (nombre, fn, ok) => async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    setOcupado(nombre); setError(''); setAviso('');
    try { const extra = await fn(); setAviso(ok + (extra || '')); } catch (e) { console.error(e); setError(e.message || 'Algo salió mal. Probá de nuevo.'); }
    enCurso.current = false;
    setOcupado('');
  };
  const soloFacturar = correr('facturar', async () => textoRecorrido(await armarRecorrido(await facturar())), 'Boletas creadas. Ya están en Facturación como Sin facturar.');
  const soloLista = correr('lista', async () => { const r = await armarRecorrido(pedidos); await armarLista(pedidos, r); return textoRecorrido(r); }, 'Lista armada: está en Mi Reparto.');
  const soloImprimir = correr('imprimir', async () => { await imprimir(enOrdenDelRecorrido(pedidos, reparto.recorrido)); }, 'Listo, se mandó a imprimir.');
  const todo = correr('todo', async () => {
    const ps = pendientes.length ? await facturar() : pedidos;
    const r = await armarRecorrido(ps);
    if (!reparto.listaMiRepartoId) await armarLista(ps, r);
    await imprimir(enOrdenDelRecorrido(ps, r || reparto.recorrido));
    return textoRecorrido(r);
  }, 'Boletas creadas, lista armada en Mi Reparto y comprobantes enviados a imprimir. Falta imprimir la lista.');

  const puedeFacturar = pendientes.length > 0 && lote.todoListo && !ocupado;
  const puedeLista = pendientes.length === 0 && hechos.length > 0 && !reparto.listaMiRepartoId && !ocupado;
  const puedeImprimir = hechos.length > 0 && !ocupado;
  const puedeTodo = (pendientes.length > 0 ? lote.todoListo : hechos.length > 0) && !ocupado;
  const totalDe = (p) => (edits[p.id] ? calcular(filasActivas(edits[p.id].filas).filter((f) => f.productoId)).total : Number(p.boletaTotal) || 0);

  return createPortal(
    <div className={`fr-fondo${listaImprimir ? ' fr-oculto' : ''}`}>
      <div className="fr" role="dialog" aria-modal="true" aria-labelledby="fr-titulo">
        <header className="fr-cab">
          <h2 id="fr-titulo">Facturar {nombreReparto(reparto)}</h2>
          <p>{pedidos.length} {pedidos.length === 1 ? 'pedido' : 'pedidos'}{hechos.length ? ` · ${hechos.length} ya con boleta` : ''}
            {pendientes.length > 0 && <> · <b>{lote.listos} listos</b>{problemas.length > 0 && <>, <b>{problemas.length} para revisar</b></>}</>}</p>
          {pendientes.length > 0 && <div className="fr-barra" role="img" aria-label={`${lote.listos} de ${pendientes.length} listos`}><i style={{ width: `${Math.round((lote.listos / pendientes.length) * 100)}%` }} /></div>}
          {resumenProblemas && <p className="fr-resumen">{resumenProblemas}</p>}
        </header>
        <div className={`fr-cuerpo fr-vista-${vista}`}>
          <div className="fr-izq">
          <div className="fr-filtros" role="group" aria-label="Qué pedidos ver">
            {[['revisar', 'Para revisar', problemas.length], ['listos', 'Listos', pedidos.length - problemas.length], ['todos', 'Todos', pedidos.length]].map(([k, t, n]) => (
              <button key={k} type="button" className={filtro === k ? 'on' : ''} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t} <span>{n}</span></button>
            ))}
          </div>
          <ul className="fr-lista">
            {visibles.map((p) => {
              const hecha = Boolean(p.boletaId);
              const est = hecha ? { clave: 'hecha', texto: 'Con boleta' } : estadoDe(p);
              return (
                <li key={p.id}>
                  <button type="button" className={`fr-item${p.id === selId ? ' on' : ''}`} onClick={() => { setSelId(p.id); setCambiando(false); setVista('detalle'); }}>
                    <span><b>{nombreCliente(p.cliente)}</b><small>{totalDe(p) ? `$ ${pesos(totalDe(p))}` : '—'}</small></span>
                    <span className={`fr-est ${est.clave}`}>{est.texto}</span>
                  </button>
                </li>
              );
            })}
            {visibles.length === 0 && <li className="fr-aviso">{filtro === 'revisar' ? 'No queda nada para revisar. ¡Todo listo!' : 'No hay pedidos para mostrar.'}</li>}
          </ul>
          </div>
          <div className="fr-det">
            <button type="button" className="fr-volver" onClick={() => setVista('lista')}>← Volver a la lista ({problemas.length ? `${problemas.length} para revisar` : 'todo listo'})</button>
            {!sel && <p>Elegí un pedido de la lista.</p>}
            {sel && sel.boletaId && <><h3>{nombreCliente(sel.cliente)}</h3><p className="fr-aviso">Ya tiene su boleta por <b>$ {pesos(sel.boletaTotal || 0)}</b>. Está en Facturación como Sin facturar.</p></>}
            {sel && edit && !sel.boletaId && (
              <>
                <h3>{edit.cliente ? edit.cliente.nombre : nombreCliente(sel.cliente)}</h3>
                {(!edit.cliente || cambiando) ? (
                  <>
                    {!edit.cliente && <p className="fr-aviso">No encontré la ficha de "{nombreCliente(sel.cliente)}". Buscala acá.</p>}
                    <BuscarOtro clientes={clientes} onElegir={elegirCliente} />
                  </>
                ) : <button type="button" className="fr-link" onClick={() => setCambiando(true)}>No es este cliente: buscar otro</button>}
                {edit.filas.some((f) => !f.afuera && !(leerPrecio(f.kg) > 0)) && <p className="fr-aviso">Faltan kilos. Cargalos acá o dejá afuera el renglón que no se mandó.</p>}
                <table className="fr-tabla">
                  <thead><tr><th>Producto</th><th>Kilos</th><th>$ por kg</th><th>Subtotal</th><th><span className="visually-hidden">Dejar afuera</span></th></tr></thead>
                  <tbody>
                    {edit.filas.map((f) => {
                      const sub = (leerPrecio(f.kg) || 0) * (leerPrecio(f.precioKg) || 0);
                      return (
                        <tr key={f.renglonId} className={f.afuera ? 'afuera' : ''}>
                          <td>{f.productoId ? <b>{nombreDe(f.productoId)}</b> : (
                            <ElegirProducto texto={f.texto} productos={ordenados} candidatos={f.candidatos} cliente={edit.cliente} onElegir={(id) => cambiarPrecio(f.renglonId, { productoId: id, ...(edit.cliente ? conCliente([{ ...f, productoId: id }], edit.cliente)[0] : {}) })} />
                          )}{f.productoId && f.deFicha && <small> · de su ficha</small>}</td>
                          <td className="fr-der" data-et="Kilos"><input inputMode="decimal" value={f.kg} placeholder="kilos" aria-label={`Kilos de ${f.texto}`} disabled={f.afuera} onChange={(e) => cambiarFila(f.renglonId, { kg: e.target.value })} /></td>
                          <td className="fr-der" data-et="$ por kg"><input inputMode="decimal" value={f.precioKg} placeholder="precio" aria-label={`Precio por kg de ${f.texto}`} disabled={f.afuera} onChange={(e) => cambiarPrecio(f.renglonId, { precioKg: e.target.value })} /></td>
                          <td className="fr-der" data-et="Subtotal">{!f.afuera && sub ? pesos(sub) : '—'}</td>
                          <td className="fr-der"><button type="button" className="fr-link" onClick={() => cambiarFila(f.renglonId, { afuera: !f.afuera })}>{f.afuera ? 'Volver a sumar' : 'Dejar afuera'}</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
                <div className="fr-total"><span>Total</span><b>$ {pesos(totalDe(sel))}</b></div>
                <div className="fr-det-pie">
                  {hayMas.length > 0 && <button type="button" className="fr-sig" onClick={siguiente}>Siguiente para revisar ({hayMas.length}) →</button>}
                  <button type="button" className="fr-link" onClick={() => onSoltar(sel.id)}>Sacar este pedido del reparto</button>
                </div>
              </>
            )}
          </div>
        </div>
        <footer className="fr-pie">
          <label className="fr-chk"><input type="checkbox" checked={guardarPrecios} onChange={(e) => setGuardarPrecios(e.target.checked)} /> Guardar los precios nuevos en la ficha del cliente</label>
          {enDuda.length > 0 && <p className="fr-aviso">Con más de un precio en la misma boleta, no se cambia la ficha: {enDuda.join(', ')}.</p>}
          {error && <div className="fr-error" role="alert">{error}</div>}
          {aviso && <div role="status" className="fr-ok">{aviso}</div>}
          <div className="ac">
            <button type="button" onClick={onCerrar} disabled={Boolean(ocupado)}>Cerrar</button>
            <button type="button" className="pri" onClick={todo} disabled={!puedeTodo} aria-describedby="fr-razon">{ocupado === 'todo' ? 'Trabajando…' : pendientes.length ? 'Facturar, armar lista e imprimir' : reparto.listaMiRepartoId ? 'Imprimir de nuevo' : 'Armar lista e imprimir'}</button>
          </div>
          <p id="fr-razon" className="fr-razon">{pendientes.length > 0 && !lote.todoListo ? `Para seguir, resolvé los ${problemas.length} pedidos para revisar.` : pendientes.length > 0 ? `Crea ${pendientes.length} boletas, arma la lista de Mi Reparto e imprime todo.` : 'Todas las boletas ya están creadas.'}</p>
          <details className="fr-pasos">
            <summary>Hacer un solo paso</summary>
            <div>
              <button type="button" onClick={soloFacturar} disabled={!puedeFacturar}>Solo facturar</button>
              <button type="button" onClick={soloLista} disabled={!puedeLista} title={reparto.listaMiRepartoId ? 'La lista ya está armada en Mi Reparto' : ''}>{reparto.listaMiRepartoId ? 'Lista ya armada' : 'Solo armar la lista de Mi Reparto'}</button>
              <button type="button" onClick={soloImprimir} disabled={!puedeImprimir}>Solo imprimir</button>
            </div>
          </details>
        </footer>
      </div>
      {listaImprimir && <PrintDocument data={listaImprimir} type="reparto" onClose={() => setListaImprimir(null)} />}
    </div>,
    document.body
  );
}
