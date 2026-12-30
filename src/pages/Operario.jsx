import { useMemo, useState } from 'react';
import EncabezadoZona from '../components/marca/EncabezadoZona';
import { useFirebase } from '../contexts/FirebaseContext';
import { usePedidos } from '../hooks/usePedidos';
import { useCortes } from '../hooks/useCortes';
import { useStockReal } from '../hooks/useStockReal';
import { avance, etapaDe, kgDe, renglonesDe } from '../utils/avancePedido';
import { getLocalDateString } from '../utils/date';
import { fechaLarga, formatKg } from '../utils/pesadas';
import { filtrarPorTexto, paginar } from '../utils/paginar';
import { claveCorte, diferencia, leerKg } from '../utils/stockReal';
import './OperariosChoferes.css';

const nombreCliente = (c) => String(c || '').split(' · ')[0];

// ---------- Kilos de los pedidos ----------
function CampoKilos({ renglon, alGuardar }) {
  const [texto, setTexto] = useState(renglon.kg || '');
  const [anterior, setAnterior] = useState(renglon.kg || '');
  if ((renglon.kg || '') !== anterior) { setAnterior(renglon.kg || ''); setTexto(renglon.kg || ''); }
  const guardar = () => { if (texto.trim() !== String(renglon.kg || '').trim()) alGuardar(texto); };
  return <input className="oc-input" inputMode="decimal" placeholder="kilos" value={texto} aria-label={`Kilos de ${renglon.texto}`}
    onChange={(e) => setTexto(e.target.value)} onBlur={guardar} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />;
}

function PedidoKilos({ pedido, pesar }) {
  const a = avance(pedido);
  const [error, setError] = useState('');
  const guardar = (id, kg) => Promise.resolve(pesar(pedido.id, id, kg)).then(() => setError('')).catch(() => setError('No se pudo guardar el último cambio. Probá de nuevo.'));
  return (
    <section className="oc-tarjeta" aria-label={`Pedido de ${nombreCliente(pedido.cliente)}`}>
      <div className="oc-fila">
        <h3>{nombreCliente(pedido.cliente)}</h3>
        <span className="oc-sub"><b>{a.pesados} de {a.total}</b> pesados · {a.kg.toLocaleString('es-AR')} kg · <span className={`oc-etiqueta ${a.pesados === a.total && a.total ? 'ok' : 'falta'}`}>{etapaDe(pedido).texto}</span></span>
      </div>
      {pedido.notas && <div className="oc-sub">{pedido.notas}</div>}
      <ul className="oc-renglones">
        {renglonesDe(pedido).map((r) => (
          <li key={r.id} className={kgDe(r) > 0 ? 'hecho' : ''}>
            <span className="txt">{r.texto}</span>
            <CampoKilos renglon={r} alGuardar={(kg) => guardar(r.id, kg)} />
            <span className="oc-sub" style={{ width: 70 }}>{kgDe(r) > 0 ? 'pesado' : 'falta'}</span>
          </li>
        ))}
        {renglonesDe(pedido).length === 0 && <li className="oc-sub">Este pedido no tiene renglones.</li>}
      </ul>
      {error && <div className="oc-aviso error" role="alert" style={{ marginTop: 8 }}>{error}</div>}
    </section>
  );
}

function Kilos() {
  const [fecha, setFecha] = useState(getLocalDateString());
  const { pedidos, loading, pesarRenglon } = usePedidos(fecha);
  const [filtro, setFiltro] = useState('faltan');
  const [q, setQ] = useState('');
  const [pagina, setPagina] = useState(1);
  const vivos = useMemo(() => pedidos.filter((p) => !p.boletaId && p.estado !== 'entregado'), [pedidos]);
  const faltan = (p) => renglonesDe(p).some((r) => !(kgDe(r) > 0));
  const totales = useMemo(() => ({
    pedidos: vivos.length,
    conFaltantes: vivos.filter(faltan).length,
    renglones: vivos.reduce((s, p) => s + renglonesDe(p).filter((r) => !(kgDe(r) > 0)).length, 0),
    kg: Math.round(vivos.reduce((s, p) => s + avance(p).kg, 0) * 100) / 100,
  }), [vivos]);
  const lista = useMemo(() => filtrarPorTexto(vivos.filter((p) => filtro === 'todos' || (filtro === 'faltan' ? faltan(p) : !faltan(p))), q, (p) => p.cliente), [vivos, filtro, q]);
  const pag = paginar(lista, pagina, 6);
  return (
    <>
      <div className="oc-kpis">
        <div className="oc-kpi"><b>{totales.pedidos}</b><span>Pedidos del día</span></div>
        <div className={`oc-kpi ${totales.conFaltantes ? 'alerta' : ''}`}><b>{totales.conFaltantes}</b><span>Pedidos con kilos sin cargar</span></div>
        <div className="oc-kpi"><b>{totales.renglones}</b><span>Renglones sin pesar</span></div>
        <div className="oc-kpi"><b>{totales.kg.toLocaleString('es-AR')} kg</b><span>Pesados hasta ahora</span></div>
      </div>
      <div className="oc-barra">
        <input type="date" value={fecha} onChange={(e) => { if (e.target.value) { setFecha(e.target.value); setPagina(1); } }} aria-label="Día" />
        <input type="search" placeholder="Buscar cliente" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} aria-label="Buscar cliente" />
        {[['faltan', 'Faltan kilos'], ['listos', 'Ya pesados'], ['todos', 'Todos']].map(([k, t]) => (
          <button key={k} type="button" className={`oc-chip ${filtro === k ? 'on' : ''}`} onClick={() => { setFiltro(k); setPagina(1); }}>{t}</button>
        ))}
      </div>
      {loading ? <p className="oc-vacio">Cargando…</p> : pag.items.length === 0
        ? <p className="oc-vacio">{vivos.length === 0 ? 'No hay pedidos para ese día.' : filtro === 'faltan' ? 'No falta cargar kilos en ningún pedido.' : 'No hay pedidos con ese filtro.'}</p>
        : pag.items.map((p) => <PedidoKilos key={p.id} pedido={p} pesar={pesarRenglon} />)}
      <Paginas pag={pag} ir={setPagina} />
    </>
  );
}

function Paginas({ pag, ir }) {
  if (pag.paginas <= 1) return null;
  return (
    <div className="oc-pags">
      <button type="button" className="oc-chip" disabled={pag.pagina <= 1} onClick={() => ir(pag.pagina - 1)}>Anterior</button>
      <span>{pag.desde}–{pag.hasta} de {pag.total}</span>
      <button type="button" className="oc-chip" disabled={pag.pagina >= pag.paginas} onClick={() => ir(pag.pagina + 1)}>Siguiente</button>
    </div>
  );
}

// ---------- Stock real ----------
function FilaStock({ corte, ultimo, hoy, contar }) {
  const [texto, setTexto] = useState('');
  const [nota, setNota] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const { kg } = leerKg(texto);
  const dif = kg != null && ultimo ? diferencia(ultimo.kg, kg) : null;
  const guardar = async () => {
    const r = leerKg(texto);
    if (r.error) { setError(r.error); return; }
    setGuardando(true); setError('');
    try { await contar({ corte: corte.nombre, corteId: corte.id, kg: r.kg, nota }); setTexto(''); setNota(''); }
    catch { setError('No se pudo guardar. Probá de nuevo.'); }
    setGuardando(false);
  };
  return (
    <tr>
      <td>{corte.nombre}</td>
      <td className="oc-der">{ultimo ? formatKg(ultimo.kg) : '—'}</td>
      <td className="oc-sub">{ultimo ? <>{ultimo.fecha === hoy ? 'hoy' : ultimo.fecha.split('-').reverse().join('/')}{ultimo.nombre ? ` · ${ultimo.nombre}` : ''}</> : 'sin contar'}</td>
      <td className="oc-der"><input className="oc-input" inputMode="decimal" placeholder="kg hoy" value={texto} aria-label={`Kilos de ${corte.nombre} en cámara`}
        onChange={(e) => { setTexto(e.target.value); setError(''); }} onKeyDown={(e) => { if (e.key === 'Enter') guardar(); }} /></td>
      <td><input className="oc-input" style={{ width: 150, textAlign: 'left', fontFamily: 'inherit' }} placeholder="nota (opcional)" value={nota} onChange={(e) => setNota(e.target.value)} aria-label={`Nota de ${corte.nombre}`} /></td>
      <td>
        <button type="button" className="oc-boton" disabled={guardando || !texto.trim()} onClick={guardar}>Guardar</button>
        {dif && <div className="oc-sub">{dif.texto}</div>}
        {error && <div className="oc-etiqueta mal" role="alert">{error}</div>}
      </td>
    </tr>
  );
}

function Stock() {
  const { activos } = useCortes();
  const { porClave, cargando, contar } = useStockReal();
  const { user, acceso } = useFirebase();
  const hoy = getLocalDateString();
  const [q, setQ] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [pagina, setPagina] = useState(1);
  const mail = (user?.email || '').toLowerCase();
  const ultimoDe = (c) => porClave[claveCorte(c.nombre)];
  const lista = useMemo(() => filtrarPorTexto(activos, q, (c) => c.nombre)
    .filter((c) => filtro === 'todos' || (filtro === 'hoy' ? ultimoDe(c)?.fecha === hoy : ultimoDe(c)?.fecha !== hoy)),
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [activos, q, filtro, porClave, hoy]);
  const contadosHoy = activos.filter((c) => ultimoDe(c)?.fecha === hoy).length;
  const pag = paginar(lista, pagina, 12);
  return (
    <>
      <div className="oc-aviso">Contá lo que hay en la cámara y anotalo. No cambia las compras ni las ventas: queda aparte, para comparar con lo que debería haber.</div>
      <div className="oc-kpis">
        <div className="oc-kpi"><b>{contadosHoy} de {activos.length}</b><span>Cortes contados hoy</span></div>
      </div>
      <div className="oc-barra">
        <input type="search" placeholder="Buscar corte" value={q} onChange={(e) => { setQ(e.target.value); setPagina(1); }} aria-label="Buscar corte" />
        {[['todos', 'Todos'], ['sin', 'Sin contar hoy'], ['hoy', 'Contados hoy']].map(([k, t]) => (
          <button key={k} type="button" className={`oc-chip ${filtro === k ? 'on' : ''}`} onClick={() => { setFiltro(k); setPagina(1); }}>{t}</button>
        ))}
      </div>
      {cargando ? <p className="oc-vacio">Cargando…</p> : (
        <table className="oc-tabla">
          <thead><tr><th>Corte</th><th className="oc-der">Último conteo</th><th>Cuándo y quién</th><th className="oc-der">Hay ahora (kg)</th><th>Nota</th><th /></tr></thead>
          <tbody>
            {pag.items.map((c) => <FilaStock key={c.id} corte={c} ultimo={ultimoDe(c)} hoy={hoy} contar={(d) => contar({ ...d, fecha: hoy, por: mail, nombre: acceso.nombre })} />)}
            {pag.items.length === 0 && <tr><td colSpan={6} className="oc-vacio">No hay cortes con ese filtro.</td></tr>}
          </tbody>
        </table>
      )}
      <Paginas pag={pag} ir={setPagina} />
    </>
  );
}

export default function Operario() {
  const [pestana, setPestana] = useState('kilos');
  return (
    <div className="rd" style={{ minHeight: '100vh', paddingBottom: 40 }}>
      <EncabezadoZona titulo="Mi trabajo" subtitulo={fechaLarga(getLocalDateString())} />
      <main className="oc">
        <div className="oc-barra" role="tablist">
          <button type="button" role="tab" aria-selected={pestana === 'kilos'} className={`oc-chip ${pestana === 'kilos' ? 'on' : ''}`} onClick={() => setPestana('kilos')}>Kilos de los pedidos</button>
          <button type="button" role="tab" aria-selected={pestana === 'stock'} className={`oc-chip ${pestana === 'stock' ? 'on' : ''}`} onClick={() => setPestana('stock')}>Stock real</button>
        </div>
        {pestana === 'kilos' ? <Kilos /> : <Stock />}
      </main>
    </div>
  );
}
