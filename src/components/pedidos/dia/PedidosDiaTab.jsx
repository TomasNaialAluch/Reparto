// Pedidos del día: todos los pedidos de una fecha en una tabla, con filtros y búsqueda, y a la derecha
// los totales por corte para preparar en la planta. Los datos son los mismos de la página Hoy.
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useCortes } from '../../../hooks/useCortes';
import { usePedidos } from '../../../hooks/usePedidos';
import { getLocalDateString } from '../../../utils/date';
import { textoCantidades, textoParaPlanta, totalesPorCorte } from '../../../utils/totalesPorCorte';
import { normalizarNombre } from '../../../utils/nombres';
import { paginar } from '../../../utils/paginar';
import { Paginador } from '../ListaControles';
import { useImpresionTickets } from './useImpresionTickets';
import BarraImpresion from './BarraImpresion';
import IconoImpresora from './IconoImpresora';
import PanelPesaje from './PanelPesaje';
import PasarABoletaModal from './PasarABoletaModal';
import NuevoPedidoModal from './NuevoPedidoModal';
import RepartosBarra from './RepartosBarra';
import FacturarRepartoModal from './FacturarRepartoModal';
import { useRepartosPedidos } from '../../../hooks/useRepartosPedidos';
import { asignarPedidosAReparto } from '../../../acciones/pedidos';
import { nombreReparto } from '../../../utils/repartosPedidos';
import { usePasarABoleta } from './usePasarABoleta';
import { avance, etapaDe, sePuedePasarABoleta, sinKilos } from '../../../utils/avancePedido';

const POR_PAGINA = 40; // filas de la tabla que se dibujan a la vez

const ESTADOS = {
  pendiente: { texto: 'Pendiente', clase: 'pend' },
  armado: { texto: 'Armado', clase: 'arm' },
  entregado: { texto: 'Entregado', clase: 'ent' },
};
const ORIGEN = { whatsapp: 'WhatsApp', web: 'Web', manual: 'A mano' };
const FILTROS = [['todos', 'Todos'], ['pendiente', 'Pendientes'], ['armado', 'Armados'], ['entregado', 'Entregados']];

const fechaLarga = (f) => new Date(`${f}T12:00:00`).toLocaleDateString('es-AR', { weekday: 'long', day: '2-digit', month: '2-digit' });
const textoDe = (r) => String(typeof r === 'string' ? r : r?.texto || '');
const nombreCliente = (c) => String(c || '').split(' · ')[0];

const PedidosDiaTab = () => {
  const [fecha, setFecha] = useState(getLocalDateString());
  const [filtro, setFiltro] = useState('todos');
  const [busqueda, setBusqueda] = useState('');
  const [corteElegido, setCorteElegido] = useState(null);
  const [copiado, setCopiado] = useState(false);
  const { pedidos, loading, error, ...acciones } = usePedidos(fecha);
  const [elegidoId, setElegidoId] = useState(null);
  const elegido = pedidos.find((p) => p.id === elegidoId) || null;
  const [nuevoAbierto, setNuevoAbierto] = useState(false);
  const [pasando, setPasando] = useState(null); // pedido que se está pasando a boleta
  const [hecha, setHecha] = useState(null); // { cliente, total } de la última boleta creada
  const boleta = usePasarABoleta({ vincularBoleta: acciones.vincularBoleta });
  const navigate = useNavigate();
  const { activos: cortes } = useCortes();
  const impresion = useImpresionTickets(fecha);
  const reps = useRepartosPedidos(fecha);
  const [repFiltro, setRepFiltro] = useState('todos'); // 'todos' | 'sin' | id de reparto
  const [facturando, setFacturando] = useState(null); // id del reparto que se está validando
  const [marcados, setMarcados] = useState(() => new Set());
  const repDe = (p) => reps.repartos.find((r) => r.id === p.repartoId);
  const alternar = (id) => setMarcados((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const totales = useMemo(() => totalesPorCorte(pedidos, cortes), [pedidos, cortes]);
  const cuenta = (estado) => pedidos.filter((p) => p.estado === estado).length;
  const kg = totales.cortes.reduce((s, c) => s + (c.cantidades.kg || 0), 0);

  const visibles = useMemo(() => {
    const q = normalizarNombre(busqueda);
    const delCorte = corteElegido ? new Set(totales.cortes.find((c) => c.clave === corteElegido)?.pedidos || []) : null;
    return pedidos.filter((p) => (filtro === 'todos' || p.estado === filtro)
      && (repFiltro === 'todos' || (repFiltro === 'sin' ? !repDe(p) : p.repartoId === repFiltro))
      && (!delCorte || delCorte.has(p.id))
      && (!q || normalizarNombre(`${p.cliente} ${(p.renglones || []).map(textoDe).join(' ')}`).includes(q)));
  }, [pedidos, filtro, busqueda, corteElegido, totales, repFiltro, reps.repartos]);

  // La tabla se dibuja de a páginas (con cientos de pedidos en el día no se traba); los totales y la impresión usan todos.
  const [pagina, setPagina] = useState(1);
  useEffect(() => { setPagina(1); }, [filtro, busqueda, corteElegido, repFiltro, fecha]);
  const pag = paginar(visibles, pagina, POR_PAGINA);

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(textoParaPlanta(fechaLarga(fecha), totales));
      setCopiado(true);
      setTimeout(() => setCopiado(false), 2500);
    } catch (err) {
      console.error(err);
    }
  };

  // Para armar: los pendientes de los que se ven (respeta filtro, búsqueda y corte elegido)
  const paraArmar = visibles.filter((p) => p.estado === 'pendiente');
  const sinEntregar = pedidos.filter((p) => p.estado !== 'entregado').length;

  const corteNombre = corteElegido && totales.cortes.find((c) => c.clave === corteElegido)?.corte;

  return (
    <div className="pedidos-dia">
      <div className="pedidos-dia-cabecera">
        <label className="pedidos-fecha">
          <span>Fecha</span>
          <input type="date" value={fecha} onChange={(e) => e.target.value && setFecha(e.target.value)} />
        </label>
        <button type="button" className="pedidos-btn-nuevo" onClick={() => setNuevoAbierto(true)}>
          <span className="pedidos-btn-nuevo__mas" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" /></svg></span>
          Nuevo pedido
        </button>
        <BarraImpresion pendientes={paraArmar.length} ancho={impresion.ancho} onAncho={impresion.cambiarAncho}
          onImprimir={() => impresion.imprimirPedidos(paraArmar)} />
        <button type="button" className="pedidos-boton" onClick={copiar} disabled={!totales.cortes.length}>
          {copiado ? 'Copiado ✓' : 'Copiar totales para la planta'}
        </button>
      </div>

      <div className="pedidos-kpis">
        <div className="pedidos-kpi"><b className="pedidos-mono">{pedidos.length}</b><span>pedidos · {fechaLarga(fecha)}</span></div>
        <div className="pedidos-kpi"><b className="pedidos-mono">{cuenta('pendiente')}</b><span>pendientes de armar</span></div>
        <div className="pedidos-kpi"><b className="pedidos-mono">{cuenta('armado')}</b><span>armados, sin entregar</span></div>
        <div className="pedidos-kpi"><b className="pedidos-mono">{kg ? `${textoCantidades({ kg })}` : '—'}</b><span>kilos pedidos (sin entregar)</span></div>
      </div>

      {error && <div style={{ color: '#8b1c26' }}>No se pudieron cargar los pedidos: {error}</div>}

      <RepartosBarra repartos={reps.repartos} pedidos={pedidos} filtro={repFiltro} onFiltro={setRepFiltro} marcados={marcados}
        onFacturar={setFacturando} onZonas={() => navigate('/zonas')} onCrear={reps.crearReparto} onDescripcion={reps.cambiarDescripcion}
        onAsignar={async (id) => { await asignarPedidosAReparto([...marcados], id); setMarcados(new Set()); }}
        onBorrar={async (r) => {
          if (!window.confirm(`¿Borrar ${nombreReparto(r)}? Sus pedidos quedan sin reparto.`)) return;
          await reps.borrarReparto(r.id, pedidos.filter((p) => p.repartoId === r.id).map((p) => p.id));
          setRepFiltro('todos');
        }} />

      <div className="pedidos-dia-grid">
        <section className="pedidos-card" aria-label="Pedidos">
          <div className="pedidos-filtros">
            {FILTROS.map(([clave, texto]) => (
              <button key={clave} type="button" className={`pedidos-chip${filtro === clave ? ' on' : ''}`} onClick={() => setFiltro(clave)}>
                {texto} <span className="pedidos-mono">{clave === 'todos' ? pedidos.length : cuenta(clave)}</span>
              </button>
            ))}
            <input
              className="pedidos-buscar"
              type="search"
              placeholder="Buscar cliente o corte"
              aria-label="Buscar cliente o corte"
              value={busqueda}
              onChange={(e) => setBusqueda(e.target.value)}
            />
          </div>
          {corteNombre && (
            <div className="pedidos-filtro-corte">
              Mostrando los pedidos con <strong>{corteNombre}</strong>
              <button type="button" onClick={() => setCorteElegido(null)}>Quitar filtro</button>
            </div>
          )}
          {loading ? (
            <div className="pedidos-vacio">Cargando…</div>
          ) : visibles.length === 0 ? (
            <div className="pedidos-vacio">{pedidos.length ? 'Ningún pedido coincide con el filtro.' : 'No hay pedidos para esta fecha. Se cargan en Hoja del día o llegan por el bot.'}</div>
          ) : (
            <div className="pedidos-tabla-scroll">
              <table className="pedidos-tabla">
                <thead><tr><th><span className="visually-hidden">Elegir</span></th><th>Cliente</th><th>Pedido</th><th>Origen</th><th>Avance</th><th>Reparto</th><th>Estado</th><th><span className="visually-hidden">Imprimir</span></th></tr></thead>
                <tbody>
                  {pag.items.map((p) => {
                    const av = avance(p);
                    const etapa = etapaDe(p);
                    return (
                    <tr key={p.id} className={`pedidos-fila${p.id === elegidoId ? ' on' : ''}`} onClick={() => setElegidoId(p.id === elegidoId ? null : p.id)}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" checked={marcados.has(p.id)} onChange={() => alternar(p.id)} aria-label={`Elegir el pedido de ${nombreCliente(p.cliente)}`} />
                      </td>
                      <td><strong>{nombreCliente(p.cliente)}</strong></td>
                      <td>{(p.renglones || []).map(textoDe).filter((t) => !t.startsWith('⚠')).join(', ') || '—'}
                        {(p.renglones || []).some((r) => textoDe(r).startsWith('⚠')) && <span className="pedidos-tag aviso" style={{ marginLeft: 6 }}>Revisar</span>}
                      </td>
                      <td>{ORIGEN[p.origen] || p.origen || '—'}</td>
                      <td className="pedidos-avance"><span className="pesaje-barra pesaje-barra--chica"><i style={{ width: `${av.pct}%` }} /></span> <span className="pedidos-mono">{av.hechos}/{av.total}</span></td>
                      <td>{repDe(p) ? <span className="pedidos-tag arm">Reparto {repDe(p).numero}</span> : <span className="pedidos-sub">—</span>}</td>
                      <td><span className={`pedidos-tag etapa-${etapa.clave}`}>{etapa.texto}</span></td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <button type="button" className="pedidos-imprimir-uno" title="Imprimir el ticket de este pedido"
                          aria-label={`Imprimir el ticket de ${nombreCliente(p.cliente)}`} onClick={() => impresion.imprimirPedidos([p])}>
                          <IconoImpresora />
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
          <div className="pedidos-pie-tabla">{visibles.length} de {pedidos.length} pedidos</div>
          <Paginador datos={pag} onPagina={setPagina} singular="pedido" plural="pedidos" />
        </section>

        <div className="pedidos-lado">
        {elegido && (
          <PanelPesaje pedido={elegido} acciones={acciones} onCerrar={() => setElegidoId(null)}
            onImprimir={() => impresion.imprimirPedidos([elegido])}
            puedePasar={sePuedePasarABoleta(elegido)} faltan={sinKilos(elegido).length}
            onPasarABoleta={() => { setHecha(null); setPasando(elegido); }} />
        )}
        {hecha && (
          <div className="pedidos-card pesaje-hecha" role="status">
            Boleta creada para <b>{hecha.cliente}</b> por <b>$ {Number(hecha.total).toLocaleString('es-AR')}</b>. Está en <Link to="/facturacion">Facturación</Link> como Sin facturar.
          </div>
        )}
        <aside className="pedidos-card" aria-label="Para preparar">
          <div className="pedidos-h2-fila">
            <h2 className="pedidos-h2">Para preparar</h2>
            <button type="button" className="pedidos-boton pedidos-boton--imprimir" disabled={!totales.cortes.length}
              onClick={() => impresion.imprimirTotales(totales, sinEntregar)} title="Un ticket con el total de mercadería para preparar">
              <IconoImpresora /> Imprimir total
            </button>
          </div>
          <p className="pedidos-sub">Totales por corte de lo que falta entregar. Tocá un corte para ver qué clientes lo llevan.</p>
          {totales.cortes.length === 0 && <div className="pedidos-vacio">Nada para preparar.</div>}
          <ul className="pedidos-cortes">
            {totales.cortes.map((c) => (
              <li key={c.clave}>
                <button
                  type="button"
                  className={corteElegido === c.clave ? 'on' : ''}
                  aria-pressed={corteElegido === c.clave}
                  onClick={() => setCorteElegido(corteElegido === c.clave ? null : c.clave)}
                >
                  <span>{c.corte}</span>
                  <span className="pedidos-mono">{textoCantidades(c.cantidades)} · {c.pedidos.length} {c.pedidos.length === 1 ? 'pedido' : 'pedidos'}</span>
                </button>
              </li>
            ))}
          </ul>
          {totales.sinReconocer.length > 0 && (
            <details className="pedidos-sinreconocer">
              <summary>{totales.sinReconocer.length} renglones sin reconocer: revisalos a mano</summary>
              <ul>{totales.sinReconocer.map((s, i) => <li key={`${s.pedidoId}_${i}`}>{s.texto}</li>)}</ul>
            </details>
          )}
        </aside>
        </div>
      </div>
      {facturando && reps.repartos.find((r) => r.id === facturando) && boleta.productos.length > 0 && (
        <FacturarRepartoModal key={facturando} reparto={reps.repartos.find((r) => r.id === facturando)} fecha={fecha} boleta={boleta}
          pedidos={pedidos.filter((p) => p.repartoId === facturando)}
          onSoltar={(id) => asignarPedidosAReparto([id], null)}
          onListaArmada={reps.marcarListaArmada}
          onCerrar={() => setFacturando(null)} />
      )}
      {nuevoAbierto && (
        <NuevoPedidoModal clientes={boleta.clientes} fechaTexto={fechaLarga(fecha)} onCrear={acciones.crearPedido}
          onCerrar={() => setNuevoAbierto(false)} />
      )}
      {pasando && boleta.productos.length > 0 && (
        <PasarABoletaModal key={pasando.id} pedido={pasando} pedidoVivo={pedidos.find((p) => p.id === pasando.id) || pasando} cliente={boleta.fichaDe(pasando)} clientes={boleta.clientes}
          productos={boleta.productos} nombreDe={boleta.nombreDe}
          onCrear={(cliente, filas) => boleta.crear(pasando, cliente, filas)}
          onCerrar={(r) => { setPasando(null); if (r) setHecha({ cliente: nombreCliente(pasando.cliente), total: r.total }); }} />
      )}
    </div>
  );
};

export default PedidosDiaTab;
