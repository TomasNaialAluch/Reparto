import { useEffect, useMemo, useState } from 'react';
import EncabezadoZona from '../components/marca/EncabezadoZona';
import { useFirebase } from '../contexts/FirebaseContext';
import { usePedidos } from '../hooks/usePedidos';
import { useRepartosPedidos } from '../hooks/useRepartosPedidos';
import { anularCobro, informarCobro, informarEntrega, useCompartirUbicacion, useParadasDelDia } from '../hooks/useChofer';
import { getLocalDateString } from '../utils/date';
import { fechaLarga } from '../utils/pesadas';
import { nombreReparto } from '../utils/repartosPedidos';
import { filtrarPorTexto, paginar } from '../utils/paginar';
import { NOMBRE_MEDIO, aCobrarDe, armarCobro, cobradoDe, cobrosVigentes, estadoCobro, estadoEntrega, faltaCobrar, resumenReparto } from '../utils/entregas';
import { formatCurrency } from '../utils/money';
import './OperariosChoferes.css';

const POR_PAGINA = 8;
const FILTROS = [['por-entregar', 'Por entregar'], ['visitados', 'Ya visitados'], ['todos', 'Todos']];
const nombreCliente = (c) => String(c || '').split(' · ')[0];

function Cobro({ pedido, por, alTerminar, alFallar }) {
  const [monto, setMonto] = useState(() => (faltaCobrar(pedido) ? faltaCobrar(pedido).toLocaleString('es-AR') : ''));
  const [medio, setMedio] = useState('efectivo');
  const [error, setError] = useState('');
  const guardar = () => {
    let cobro;
    try { cobro = armarCobro({ monto, medio, por }); } catch (e) { setError(e.message); return; }
    informarCobro(pedido.id, cobro).catch(() => alFallar('No se pudo anotar el cobro. Probá de nuevo.'));
    alTerminar();
  };
  return (
    <div className="oc-cobro">
      <label className="oc-sub">Cobré $
        <input className="oc-input" inputMode="decimal" value={monto} onChange={(e) => setMonto(e.target.value)} aria-label="Monto cobrado" style={{ marginLeft: 6 }} />
      </label>
      {Object.entries(NOMBRE_MEDIO).map(([k, t]) => (
        <button key={k} type="button" className={`oc-chip ${medio === k ? 'on' : ''}`} onClick={() => setMedio(k)}>{t}</button>
      ))}
      <button type="button" className="oc-boton dorado" onClick={guardar}>Anotar cobro</button>
      <button type="button" className="oc-boton claro" onClick={alTerminar}>Cancelar</button>
      {error && <span className="oc-etiqueta mal" role="alert">{error}</span>}
    </div>
  );
}

function Parada({ pedido, parada, por }) {
  const [cobrando, setCobrando] = useState(false);
  const [anulando, setAnulando] = useState('');
  const [error, setError] = useState('');
  const estado = estadoEntrega(pedido);
  const cobro = estadoCobro(pedido);
  const aCobrar = aCobrarDe(pedido);
  const informar = (e) => { setError(''); informarEntrega(pedido.id, e, por).catch(() => setError('No se pudo guardar. Probá de nuevo.')); };
  const mapa = parada?.lat != null ? `https://www.google.com/maps/dir/?api=1&destination=${parada.lat},${parada.lng}` : '';
  return (
    <section className="oc-tarjeta" aria-label={`Entrega a ${nombreCliente(pedido.cliente)}`}>
      <div className="oc-fila">
        <div>
          <h3>{nombreCliente(pedido.cliente)}</h3>
          <div className="oc-sub">{parada?.detalle || 'Sin dirección cargada en el recorrido'}{mapa && <> · <a href={mapa} target="_blank" rel="noreferrer">Cómo llegar</a></>}</div>
        </div>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <span className={`oc-etiqueta ${estado === 'entregado' ? 'ok' : estado === 'no-entregado' ? 'mal' : 'falta'}`}>{estado === 'entregado' ? 'Entregado' : estado === 'no-entregado' ? 'No se entregó' : 'Por entregar'}</span>
          {cobro !== 'sin-boleta' && <span className={`oc-etiqueta ${cobro === 'cobrado' ? 'ok' : cobro === 'parcial' ? 'falta' : ''}`}>{cobro === 'cobrado' ? 'Cobrado' : cobro === 'parcial' ? 'Cobro parcial' : 'Sin cobrar'}</span>}
        </div>
      </div>
      <div className="oc-fila" style={{ marginTop: 8 }}>
        <span className="oc-sub">
          {aCobrar > 0 ? <>A cobrar <b>{formatCurrency(aCobrar)}</b> · cobrado <b>{formatCurrency(cobradoDe(pedido))}</b>{faltaCobrar(pedido) > 0 && <> · falta <b>{formatCurrency(faltaCobrar(pedido))}</b></>}</> : 'Todavía no tiene boleta: el total lo ve el gerente.'}
        </span>
        <span style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {estado !== 'entregado' && <button type="button" className="oc-boton" onClick={() => informar('entregado')}>Entregado</button>}
          {estado === 'por-entregar' && <button type="button" className="oc-boton claro" onClick={() => informar('no-entregado')}>No se pudo entregar</button>}
          {estado !== 'por-entregar' && <button type="button" className="oc-boton claro" onClick={() => informar('por-entregar')}>Deshacer</button>}
          {faltaCobrar(pedido) > 0 && !cobrando && <button type="button" className="oc-boton dorado" onClick={() => { setError(''); setCobrando(true); }}>Cobré</button>}
        </span>
      </div>
      {cobrando && <Cobro pedido={pedido} por={por} alTerminar={() => setCobrando(false)} alFallar={setError} />}
      {cobrosVigentes(pedido).length > 0 && (
        <ul className="oc-renglones">
          {cobrosVigentes(pedido).map((c) => (
            <li key={c.id}>
              <span className="txt oc-sub">{NOMBRE_MEDIO[c.medio]} · {formatCurrency(c.monto)}</span>
              {anulando === c.id
                ? <><span className="oc-sub">¿Lo anotaste mal?</span><button type="button" className="oc-chip" onClick={() => { setAnulando(''); anularCobro(pedido.id, c, por).catch(() => setError('No se pudo anular.')); }}>Sí, anular</button><button type="button" className="oc-chip" onClick={() => setAnulando('')}>No</button></>
                : <button type="button" className="oc-chip" onClick={() => setAnulando(c.id)}>Anular</button>}
            </li>
          ))}
        </ul>
      )}
      {error && <div className="oc-aviso error" role="alert" style={{ marginTop: 8 }}>{error}</div>}
    </section>
  );
}

const useSinSenal = () => {
  const [sin, setSin] = useState(() => navigator.onLine === false);
  useEffect(() => {
    const ver = () => setSin(navigator.onLine === false);
    window.addEventListener('online', ver); window.addEventListener('offline', ver);
    return () => { window.removeEventListener('online', ver); window.removeEventListener('offline', ver); };
  }, []);
  return sin;
};

export default function Chofer() {
  const sinSenal = useSinSenal();
  const { user, acceso } = useFirebase();
  const fecha = getLocalDateString();
  const { repartos } = useRepartosPedidos(fecha);
  const { pedidos, loading } = usePedidos(fecha);
  const paradas = useParadasDelDia(fecha);
  const [elegido, setElegido] = useState('');
  const [filtro, setFiltro] = useState('por-entregar');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);

  const reparto = repartos.find((r) => r.id === elegido) || repartos[0] || null;
  const mail = (user?.email || '').toLowerCase();
  const ubicacion = useCompartirUbicacion({ repartoId: reparto?.id, fecha, chofer: mail, nombre: acceso.nombre });

  const delReparto = useMemo(() => pedidos.filter((p) => reparto && p.repartoId === reparto.id), [pedidos, reparto]);
  const resumen = useMemo(() => resumenReparto(delReparto), [delReparto]);
  const lista = useMemo(() => {
    const porEstado = delReparto.filter((p) => filtro === 'todos' || (filtro === 'visitados' ? estadoEntrega(p) !== 'por-entregar' : estadoEntrega(p) === 'por-entregar'));
    const lugar = (p) => paradas[p.clienteId]?.orden ?? 1e6; // en el orden del recorrido; lo que no está, al final
    return filtrarPorTexto([...porEstado].sort((a, b) => lugar(a) - lugar(b)), q, (p) => `${p.cliente} ${paradas[p.clienteId]?.detalle || ''}`);
  }, [delReparto, filtro, q, paradas]);
  const pag = paginar(lista, pagina, POR_PAGINA);

  return (
    <div className="rd" style={{ minHeight: '100vh', paddingBottom: 40 }}>
      <EncabezadoZona titulo="Mis entregas" subtitulo={fechaLarga(fecha)} />
      <main className="oc">
        {repartos.length === 0 ? (
          <p className="oc-vacio">Todavía no hay un reparto armado para hoy. Cuando el gerente lo arme, aparece acá.</p>
        ) : (
          <>
            <div className="oc-barra">
              {repartos.length > 1 && (
                <select value={reparto?.id || ''} onChange={(e) => { setElegido(e.target.value); setPagina(1); }} aria-label="Reparto">
                  {repartos.map((r) => <option key={r.id} value={r.id}>{nombreReparto(r)}</option>)}
                </select>
              )}
              {repartos.length === 1 && <b>{nombreReparto(reparto)}</b>}
              <span style={{ flex: 1 }} />
              {ubicacion.activa
                ? <button type="button" className="oc-boton claro" onClick={ubicacion.detener}><span className="oc-punto vivo" />Compartiendo ubicación · dejar de compartir</button>
                : <button type="button" className="oc-boton dorado" onClick={ubicacion.iniciar}>Compartir mi ubicación</button>}
            </div>
            {sinSenal && <div className="oc-aviso" role="status">Estás sin señal. Podés seguir anotando: se manda solo cuando vuelva. No cierres esta pantalla.</div>}
            {ubicacion.error && <div className="oc-aviso error" role="alert">{ubicacion.error}</div>}
            {ubicacion.activa && !ubicacion.error && <div className="oc-aviso ok">El gerente ve por dónde vas. Dejá esta pantalla abierta: si la cerrás o se apaga, se corta.</div>}

            <div className="oc-kpis">
              <div className="oc-kpi"><b>{resumen.entregados} de {resumen.total}</b><span>Entregas hechas</span></div>
              <div className="oc-kpi"><b>{formatCurrency(resumen.efectivo)}</b><span>Efectivo cobrado</span></div>
              <div className="oc-kpi"><b>{formatCurrency(resumen.transferencias)}</b><span>Transferencias</span></div>
              <div className={`oc-kpi ${resumen.falta > 0 ? 'alerta' : ''}`}><b>{formatCurrency(resumen.falta)}</b><span>Entregado y sin cobrar</span></div>
            </div>

            <div className="oc-barra">
              <input type="search" placeholder="Buscar cliente o dirección" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} aria-label="Buscar" />
              {FILTROS.map(([k, t]) => <button key={k} type="button" className={`oc-chip ${filtro === k ? 'on' : ''}`} onClick={() => { setFiltro(k); setPagina(1); }}>{t}</button>)}
            </div>

            {loading ? <p className="oc-vacio">Cargando…</p> : pag.items.length === 0
              ? <p className="oc-vacio">{delReparto.length === 0 ? 'Este reparto no tiene pedidos.' : 'No hay entregas con ese filtro.'}</p>
              : pag.items.map((p) => <Parada key={p.id} pedido={p} parada={paradas[p.clienteId]} por={mail} />)}

            {pag.paginas > 1 && (
              <div className="oc-pags">
                <button type="button" className="oc-chip" disabled={pag.pagina <= 1} onClick={() => setPagina(pag.pagina - 1)}>Anterior</button>
                <span>{pag.desde}–{pag.hasta} de {pag.total}</span>
                <button type="button" className="oc-chip" disabled={pag.pagina >= pag.paginas} onClick={() => setPagina(pag.pagina + 1)}>Siguiente</button>
              </div>
            )}
          </>
        )}
      </main>
    </div>
  );
}
