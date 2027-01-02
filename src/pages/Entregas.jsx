import { useEffect, useMemo, useRef, useState } from 'react';
import { collection, getDocs, query, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import EncabezadoZona from '../components/marca/EncabezadoZona';
import { usePedidos } from '../hooks/usePedidos';
import { useRepartosPedidos } from '../hooks/useRepartosPedidos';
import { useUbicacionReparto } from '../hooks/useChofer';
import { pasarCobrosALista } from '../acciones/entregas';
import { guardarRecorrido } from '../acciones/recorridoReparto';
import { useAcceso } from '../contexts/FirebaseContext';
import { novedadDe } from '../utils/novedadesReparto';
import { enOrdenDelRecorrido } from '../utils/recorridoReparto';
import { linkGoogleMaps, tienePunto } from '../utils/mapaReparto';
import { getLocalDateString } from '../utils/date';
import { fechaLarga } from '../utils/pesadas';
import { nombreReparto } from '../utils/repartosPedidos';
import { filtrarPorTexto, paginar } from '../utils/paginar';
import { NOMBRE_MEDIO, aCobrarDe, cobradoDe, estadoCobro, estadoEntrega, faltaCobrar, filasEnConflicto, listaAlDia, resumenReparto } from '../utils/entregas';
import { enlaceMapa, estadoUbicacion } from '../utils/ubicacionChofer';
import { CLAVE_MAPS, cargarGoogleMaps } from '../utils/cargarGoogleMaps';
import { crearMapaCamioneta } from '../utils/mapaCamioneta';
import { formatCurrency } from '../utils/money';
import './Entregas.css';

const nombreCliente = (c) => String(c || '').split(' · ')[0];
const FILTROS = [['todos', 'Todos'], ['por-entregar', 'Por entregar'], ['visitados', 'Ya visitados'], ['deben', 'Entregados y sin cobrar']];
const POR_PAGINA = 10;

/** Mapa de Google (la misma clave que Zonas) con nuestros colores y la camioneta que se mueve. Si no carga, queda el enlace. */
function Mapa({ lat, lng, vivo }) {
  const caja = useRef(null);
  const [mapa, setMapa] = useState(null);
  const [falla, setFalla] = useState(false);
  const inicial = useRef({ lat, lng });
  useEffect(() => {
    let sigue = true;
    cargarGoogleMaps()
      .then((maps) => { if (sigue && caja.current) setMapa(crearMapaCamioneta(maps, caja.current, inicial.current, { fullscreenControl: true })); })
      .catch((e) => { console.error('Mapa de la camioneta:', e); if (sigue) setFalla(true); });
    return () => { sigue = false; };
  }, []);
  useEffect(() => { mapa?.mover({ lat, lng }); mapa?.viva(vivo); }, [mapa, lat, lng, vivo]);
  if (falla) return <p className="oc-sub">No se pudo cargar el mapa. Podés abrirlo en Google Maps.</p>;
  return <div ref={caja} className="oc-mapa" role="region" aria-label="Mapa con la camioneta" />;
}

function Camion({ ubi }) {
  const [, tic] = useState(0);
  useEffect(() => { const t = setInterval(() => tic((n) => n + 1), 30000); return () => clearInterval(t); }, []); // "hace X min" se renueva solo
  const e = estadoUbicacion(ubi);
  return (
    <section className="oc-tarjeta" aria-label="Dónde está la camioneta">
      <div className="oc-fila"><h3>La camioneta</h3><span className="oc-sub"><span className={`oc-punto ${e.vivo ? 'vivo' : ''}`} />{e.texto}</span></div>
      {ubi ? (
        <>
          {CLAVE_MAPS && <Mapa key={ubi.repartoId} lat={ubi.lat} lng={ubi.lng} vivo={e.vivo} />}
          <div className="oc-sub" style={{ marginTop: 6 }}>{ubi.nombre || ubi.chofer} · <a href={enlaceMapa(ubi)} target="_blank" rel="noreferrer">Abrir en Google Maps</a></div>
        </>
      ) : <p className="oc-vacio">El chofer todavía no compartió su ubicación.</p>}
    </section>
  );
}

/** El recorrido que ve el chofer: cuántas paradas tiene, cuáles no están en el mapa, y armarlo de nuevo. */
function Recorrido({ reparto, pedidos }) {
  const { esGerente } = useAcceso();
  const [estado, setEstado] = useState('');
  const paradas = reparto.recorrido?.paradas || [];
  const ids = new Set(paradas.map((p) => p.id));
  const faltan = pedidos.filter((p) => !ids.has(p.id)).length;
  const sin = paradas.filter((p) => !tienePunto(p));
  const ubicadas = paradas.filter(tienePunto);
  const link = ubicadas.length > 1 ? linkGoogleMaps(ubicadas[0], ubicadas.slice(1)) : null;
  const armar = async () => {
    setEstado('armando');
    try { await guardarRecorrido({ repartoId: reparto.id, pedidos }); setEstado(''); } catch (e) { console.error(e); setEstado('error'); }
  };
  return (
    <section className="oc-tarjeta" aria-label="Recorrido del chofer">
      <h3>El recorrido</h3>
      <p className="oc-sub" style={{ margin: '4px 0' }}>{paradas.length ? `${paradas.length} ${paradas.length === 1 ? 'parada' : 'paradas'} en orden.` : 'Todavía no está armado.'}{paradas.length > 0 && faltan > 0 && ` Faltan ${faltan} que se sumaron después.`}</p>
      {sin.length > 0 && <p className="oc-sub" style={{ margin: '4px 0' }}>Sin ubicar en el mapa, van al final: {sin.slice(0, 5).map((p) => p.nombre).join(', ')}{sin.length > 5 ? ` y ${sin.length - 5} más` : ''}. Se ubican en Zonas, Clientes.</p>}
      {link && <p className="oc-sub" style={{ margin: '4px 0' }}><a href={link} target="_blank" rel="noreferrer">Ver en Google Maps</a>{ubicadas.length > 11 && ' (las primeras 11 paradas)'}</p>}
      {estado === 'error' && <div className="oc-aviso error">No se pudo armar. Probá de nuevo.</div>}
      {esGerente && pedidos.length > 0 && <button type="button" className="oc-boton claro" disabled={estado === 'armando'} onClick={armar}>{estado === 'armando' ? 'Armando…' : paradas.length ? 'Armar de nuevo' : 'Armar el recorrido'}</button>}
    </section>
  );
}

export default function Entregas() {
  const [fecha, setFecha] = useState(getLocalDateString());
  const { repartos } = useRepartosPedidos(fecha);
  const { pedidos, loading } = usePedidos(fecha);
  const [elegido, setElegido] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const [lista, setLista] = useState(null); // la lista de Mi Reparto de este reparto: { id, clientes } o null
  const [mensaje, setMensaje] = useState(null);

  const reparto = repartos.find((r) => r.id === elegido) || repartos[0] || null;
  const ubi = useUbicacionReparto(reparto?.id);
  const delReparto = useMemo(() => enOrdenDelRecorrido(pedidos.filter((p) => reparto && p.repartoId === reparto.id), reparto?.recorrido), [pedidos, reparto]);
  const resumen = useMemo(() => resumenReparto(delReparto), [delReparto]);

  // Solo se trae la lista de Mi Reparto de este reparto (no todas las de la base).
  const cargarLista = async () => {
    if (!reparto) { setLista(null); return; }
    const snap = await getDocs(query(collection(db, 'repartos'), where('repartoPedidosId', '==', reparto.id)));
    const d = snap.docs[0];
    setLista(d ? { id: d.id, clientes: d.data().clientes || [] } : null);
  };
  useEffect(() => { setLista(null); setMensaje(null); cargarLista().catch(() => setLista(null)); }, [reparto?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const conflictos = lista ? filasEnConflicto(lista.clientes, delReparto) : [];
  const alDia = lista ? listaAlDia(lista.clientes, delReparto) : true;
  const pasarALista = async () => {
    try {
      await pasarCobrosALista(lista.id, delReparto);
      await cargarLista();
      setMensaje({ tipo: 'ok', texto: 'Listo: la lista de Mi Reparto ya tiene quién pagó y quién debe.' });
    } catch { setMensaje({ tipo: 'error', texto: 'No se pudo actualizar la lista de Mi Reparto.' }); }
  };

  const filas = useMemo(() => {
    const porFiltro = delReparto.filter((p) => filtro === 'todos' || (filtro === 'deben' ? estadoEntrega(p) === 'entregado' && faltaCobrar(p) > 0 : filtro === 'visitados' ? estadoEntrega(p) !== 'por-entregar' : estadoEntrega(p) === 'por-entregar'));
    return filtrarPorTexto(porFiltro, q, (p) => p.cliente);
  }, [delReparto, filtro, q]);
  const pag = paginar(filas, pagina, POR_PAGINA);

  return (
    <div className="rd" style={{ minHeight: '100vh', paddingBottom: 96 }}>
      <EncabezadoZona titulo="Entregas y cobros" subtitulo={fechaLarga(fecha)} />
      <main className="oc">
        <div className="oc-barra">
          <input type="date" value={fecha} onChange={(e) => { if (e.target.value) { setFecha(e.target.value); setElegido(''); setPagina(1); } }} aria-label="Día" />
          {repartos.length > 0 && (
            <select value={reparto?.id || ''} onChange={(e) => { setElegido(e.target.value); setPagina(1); }} aria-label="Reparto">
              {repartos.map((r) => <option key={r.id} value={r.id}>{nombreReparto(r)}</option>)}
            </select>
          )}
        </div>
        {repartos.length === 0 ? <p className="oc-vacio">No hay repartos armados para ese día.</p> : (
          <>
            <div className="oc-kpis">
              <div className="oc-kpi"><b>{resumen.entregados} de {resumen.total}</b><span>Entregas hechas{resumen.noEntregados ? ` · ${resumen.noEntregados} sin entregar` : ''}</span></div>
              <div className="oc-kpi"><b>{formatCurrency(resumen.efectivo)}</b><span>Efectivo que debe traer</span></div>
              <div className="oc-kpi"><b>{formatCurrency(resumen.transferencias)}</b><span>Transferencias a revisar</span></div>
              <div className={`oc-kpi ${resumen.falta > 0 ? 'alerta' : ''}`}><b>{formatCurrency(resumen.falta)}</b><span>Sin cobrar de {resumen.conDeuda} {resumen.conDeuda === 1 ? 'entrega hecha' : 'entregas hechas'}</span></div>
            </div>
            <div className="oc-dos">
              <div>
                {lista && !alDia && (
                  <div className="oc-aviso">
                    La lista de Mi Reparto todavía no tiene los cobros que informó el chofer.{' '}
                    <button type="button" className="oc-boton dorado" onClick={pasarALista}>Pasar a Mi Reparto</button>
                  </div>
                )}
                {conflictos.length > 0 && <div className="oc-aviso error">No coincide lo cargado a mano en Mi Reparto con lo que informó el chofer: {conflictos.slice(0, 5).map((c) => c.clientName).join(', ')}{conflictos.length > 5 ? ` y ${conflictos.length - 5} más` : ''}. No se tocó: revisalo vos.</div>}
                {mensaje && <div className={`oc-aviso ${mensaje.tipo}`} role="status">{mensaje.texto}</div>}
                <div className="oc-barra">
                  <input type="search" placeholder="Buscar cliente" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} aria-label="Buscar cliente" />
                  {FILTROS.map(([k, t]) => <button key={k} type="button" className={`oc-chip ${filtro === k ? 'on' : ''}`} onClick={() => { setFiltro(k); setPagina(1); }}>{t}</button>)}
                </div>
                {loading ? <p className="oc-vacio">Cargando…</p> : (
                  <table className="oc-tabla">
                    <thead><tr><th>Cliente</th><th>Entrega</th><th className="oc-der">A cobrar</th><th className="oc-der">Cobrado</th><th className="oc-der">Falta</th></tr></thead>
                    <tbody>
                      {pag.items.map((p) => {
                        const est = estadoEntrega(p);
                        const medios = Object.keys(NOMBRE_MEDIO).filter((m) => cobradoDe(p, m) > 0).map((m) => NOMBRE_MEDIO[m].toLowerCase()).join(' y ');
                        return (
                          <tr key={p.id}>
                            <td>{nombreCliente(p.cliente)}</td>
                            <td><span className={`oc-etiqueta ${est === 'entregado' ? 'ok' : est === 'no-entregado' ? 'mal' : 'falta'}`}>{est === 'entregado' ? 'Entregado' : est === 'no-entregado' ? 'No se entregó' : novedadDe(p)?.texto || 'Por entregar'}</span></td>
                            <td className="oc-der" data-et="A cobrar">{aCobrarDe(p) ? formatCurrency(aCobrarDe(p)) : '—'}</td>
                            <td className="oc-der" data-et="Cobrado">{cobradoDe(p) ? formatCurrency(cobradoDe(p)) : '—'}{medios && <div className="oc-sub" style={{ fontFamily: 'inherit' }}>{medios}</div>}</td>
                            <td className="oc-der" data-et="Falta">{estadoCobro(p) === 'sin-boleta' ? <span className="oc-sub">sin boleta</span> : faltaCobrar(p) > 0 ? formatCurrency(faltaCobrar(p)) : '—'}</td>
                          </tr>
                        );
                      })}
                      {pag.items.length === 0 && <tr><td colSpan={5} className="oc-vacio">No hay entregas con ese filtro.</td></tr>}
                    </tbody>
                  </table>
                )}
                {pag.paginas > 1 && (
                  <div className="oc-pags">
                    <button type="button" className="oc-chip" disabled={pag.pagina <= 1} onClick={() => setPagina(pag.pagina - 1)}>Anterior</button>
                    <span>{pag.desde}–{pag.hasta} de {pag.total}</span>
                    <button type="button" className="oc-chip" disabled={pag.pagina >= pag.paginas} onClick={() => setPagina(pag.pagina + 1)}>Siguiente</button>
                  </div>
                )}
                <p className="oc-sub" style={{ marginTop: 10 }}>Contar la plata sigue siendo de una persona: esto muestra lo que informó el chofer, no reemplaza el control al volver.</p>
              </div>
              <div><Camion ubi={ubi} /><Recorrido key={reparto?.id} reparto={reparto} pedidos={delReparto} /></div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
