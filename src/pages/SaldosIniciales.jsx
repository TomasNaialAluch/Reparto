// Saldos iniciales: arrancar las cuentas de clientes y proveedores desde un día, cada una con lo que se debe de verdad.
// Se arma la lista con lo que dice el sistema, se corrige, se baja una copia y recién ahí se arranca. Se puede deshacer.
// No lee las cuentas hasta que se pide armar la lista (son varias colecciones enteras).
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import * as acciones from '../acciones/arranque';
import { actualizarContacto, crearContacto } from '../acciones/contactos';
import SelectorContactoModal from '../components/SelectorContactoModal';
import { Paginador } from '../components/pedidos/ListaControles';
import { AVISOS, armarLista, boletasEnSemanaAbierta, conCorrecciones, totales } from '../utils/arranque';
import { formatDateWithWeekday, getLocalDateString, dateToLocalString } from '../utils/date';
import { formatCurrency, parseCurrencyValue } from '../utils/money';
import { normalizarNombre } from '../utils/nombres';
import { coincide, paginar } from '../utils/paginar';
import './Gestion.css';
import './SaldosIniciales.css';

const POR_PAGINA = 25;
// Desde la compu, contra la base real (sin VITE_PRUEBA), se puede preparar todo pero no arrancar.
const SIN_PUBLICAR = import.meta.env.DEV && !import.meta.env.VITE_PRUEBA;
const PARTES = { deudas: 'Deudas', saldo: 'Último saldo', reparto: 'Repartos sin cobrar', compras: 'Boletas sin pagar' };
const FILTROS = [
  ['todos', 'Todos', () => true],
  ['mirar', 'Para mirar', (f) => f.avisos.length > 0 && !f.listo],
  ['deben', 'Nos deben', (f) => f.monto > 0.005],
  ['debemos', 'Les debemos', (f) => f.monto < -0.005],
  ['cero', 'En cero', (f) => Math.abs(f.monto) <= 0.005],
  ['faltan', 'Sin revisar', (f) => !f.listo],
];
const ORDENES = {
  nombre: ['Por nombre', (a, b) => a.nombre.localeCompare(b.nombre, 'es')],
  monto: ['Montos más grandes', (a, b) => Math.abs(b.monto) - Math.abs(a.monto)],
  viejo: ['Los más viejos', (a, b) => (a.ultima || '9').localeCompare(b.ultima || '9')],
};
const proximoLunes = () => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7)); return dateToLocalString(d); };
const enTexto = (n) => (n ? Math.abs(n).toLocaleString('es-AR', { maximumFractionDigits: 2 }) : '0');
const clase = (n) => (n > 0.005 ? 'gx-rojo' : n < -0.005 ? 'gx-ambar' : 'gx-muted');
const rotulo = (n) => (n > 0.005 ? 'Nos debe' : n < -0.005 ? 'Le debemos' : 'En cero');

/** Monto con su sentido. Se guarda al salir del campo o con Enter. */
const Monto = ({ fila, onGuardar }) => {
  const [texto, setTexto] = useState(enTexto(fila.monto));
  const [signo, setSigno] = useState(fila.monto < 0 ? -1 : 1);
  useEffect(() => { setTexto(enTexto(fila.monto)); if (fila.monto) setSigno(fila.monto < 0 ? -1 : 1); }, [fila.monto]);
  const guardar = (t, s) => { const n = Math.abs(parseCurrencyValue(t)) * s; setTexto(enTexto(n)); if (Math.abs(n - fila.monto) > 0.005) onGuardar(n); };
  return (
    <div className="si-monto">
      <select className="gx-input" aria-label={`${fila.nombre}: quién debe`} value={signo} onChange={(e) => { const s = Number(e.target.value); setSigno(s); guardar(texto, s); }}>
        <option value={1}>Nos debe</option><option value={-1}>Le debemos</option>
      </select>
      <input className="gx-input gx-mono" inputMode="decimal" aria-label={`${fila.nombre}: saldo inicial`} value={texto}
        onFocus={(e) => e.target.select()} onChange={(e) => setTexto(e.target.value)} onBlur={() => guardar(texto, signo)}
        onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
    </div>
  );
};

const Fila = ({ f, onCambiar, onFicha, onUnir }) => {
  const [abierto, setAbierto] = useState(false);
  const partes = Object.entries(f.partes).filter(([, v]) => Math.abs(v) > 0.005);
  const sinFicha = !f.contactoId;
  return (
    <tr className={f.listo ? 'listo' : ''}>
      <td>
        <div className="si-nombre">{f.nombre}</div>
        {f.avisos.length > 0 && (
          <div className="si-avisos">
            {f.avisos.map((a) => <button key={a.tipo} type="button" className={`gx-tag ${a.tipo === 'cambio' ? 'error' : 'aviso'}`} aria-expanded={abierto} onClick={() => setAbierto((v) => !v)}>{AVISOS[a.tipo]}</button>)}
          </div>
        )}
        {abierto && f.avisos.map((a) => <div key={a.tipo} className="si-detalle">{a.detalle}{a.monto ? ` Suman ${formatCurrency(a.monto)}.` : ''}</div>)}
        {abierto && f.avisos.some((a) => a.tipo === 'parecido') && !sinFicha && <Link className="si-link" to="/contactos">Unir fichas en Contactos</Link>}
        {sinFicha && !f.agregado && (
          <div style={{ marginTop: 4 }}>
            <button type="button" className="si-link" onClick={() => onUnir(f)}>Es otro nombre de…</button>
            <button type="button" className="si-link" onClick={() => onFicha(f)}>Crear ficha</button>
          </div>
        )}
      </td>
      <td>
        <div className="si-partes gx-mono">
          {partes.map(([k, v]) => <span key={k}><span>{PARTES[k]}</span><span className={clase(v)}>{formatCurrency(v)}</span></span>)}
          {partes.length !== 1 && <span style={{ fontWeight: 700 }}><span>{f.agregado ? 'Agregado a mano' : 'Total'}</span><span className={clase(f.sistema)}>{formatCurrency(f.sistema)}</span></span>}
        </div>
        {f.ultima && <div className="gx-sub">Último movimiento: {f.ultima.split('-').reverse().join('/')}</div>}
      </td>
      <td>
        <Monto fila={f} onGuardar={(monto) => onCambiar(f, { monto })} />
        {f.corregido && Math.abs(f.monto - f.sistema) > 0.005 && <button type="button" className="si-link" onClick={() => onCambiar(f, { monto: f.sistema })}>Volver a {formatCurrency(f.sistema)}</button>}
      </td>
      <td>
        <select className="gx-input" aria-label={`${f.nombre}: dónde sigue la cuenta`} value={f.destino} onChange={(e) => onCambiar(f, { destino: e.target.value })}>
          <option value="deudas">Deudas</option><option value="saldos">Saldo Proveedores</option>
        </select>
      </td>
      <td style={{ textAlign: 'center' }}>
        <input type="checkbox" className="si-check" aria-label={`${f.nombre}: revisado`} checked={f.listo} onChange={(e) => onCambiar(f, { listo: e.target.checked })} />
      </td>
    </tr>
  );
};

const bajar = (nombre, contenido) => {
  const url = URL.createObjectURL(new Blob([contenido], { type: 'application/json' }));
  const a = document.createElement('a'); a.href = url; a.download = nombre; a.click();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export default function SaldosIniciales() {
  const [estado, setEstado] = useState(null); // { borrador, aplicado }
  const [desde, setDesde] = useState(proximoLunes);
  const [datos, setDatos] = useState(null);
  const [correcciones, setCorrecciones] = useState({});
  const [agregados, setAgregados] = useState([]);
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [orden, setOrden] = useState('nombre');
  const [pagina, setPagina] = useState(1);
  const [trabajando, setTrabajando] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [copia, setCopia] = useState(null); // { documentos, archivo }
  const [uniendo, setUniendo] = useState(null);
  const [nuevo, setNuevo] = useState(null);
  const [confirmar, setConfirmar] = useState(null); // 'arrancar' | 'cero' | 'deshacer'

  const tomarEstado = (e) => {
    setEstado(e);
    setCorrecciones(e.borrador?.correcciones || {}); setAgregados(e.borrador?.agregados || []);
    if (e.borrador?.desde) setDesde(e.borrador.desde);
  };
  useEffect(() => { acciones.leerEstado().then(tomarEstado, (e) => { console.error(e); setError('No se pudo leer. Probá de nuevo.'); }); }, []);

  const hacer = async (que, f) => {
    setTrabajando(que); setError(''); setAviso('');
    try { await f(); } catch (e) { console.error(e); setError(e.message || 'No se pudo. Probá de nuevo.'); } finally { setTrabajando(''); }
  };
  const armar = () => hacer('armar', async () => { setDatos(await acciones.traerDatos()); setCopia(null); });

  const filas = useMemo(() => (datos ? conCorrecciones(armarLista(datos, desde), correcciones, agregados) : []), [datos, desde, correcciones, agregados]);
  const t = useMemo(() => totales(filas), [filas]);
  const regla = FILTROS.find(([k]) => k === filtro)[2];
  const visibles = useMemo(() => filas.filter((f) => regla(f) && coincide(f.nombre, busqueda)).sort(ORDENES[orden][1]), [filas, regla, busqueda, orden]);
  const pag = paginar(visibles, pagina, POR_PAGINA);

  const guardar = (cambios) => {
    setCorrecciones((c) => ({ ...c, ...Object.fromEntries(Object.entries(cambios).map(([k, v]) => [k, { ...c[k], ...v }])) }));
    acciones.guardarCorreccion(cambios).catch((e) => { console.error(e); setError('No se guardó el último cambio. Revisá la conexión.'); });
  };
  // `visto` es lo que decía el sistema al revisarla: si después cambia, la fila vuelve a "para mirar".
  const cambiar = (f, v) => guardar({ [f.clave]: { ...v, visto: f.sistema, ...('monto' in v ? { listo: true } : {}) } });
  const todosEnCero = () => { guardar(Object.fromEntries(filas.map((f) => [f.clave, { monto: 0, visto: f.sistema }]))); setConfirmar(null); setAviso('Listo: todos arrancan en $0. Todavía no se cambió ninguna cuenta.'); };
  const comoElSistema = () => guardar(Object.fromEntries(filas.filter((f) => !f.agregado).map((f) => [f.clave, { monto: f.sistema, visto: f.sistema, listo: false }])));
  const elegirFecha = (v) => { if (!v) return; setDesde(v); setCopia(null); acciones.guardarBorrador({ desde: v }).catch(console.error); };

  const agregar = () => {
    const nombre = nuevo.nombre.trim();
    if (!nombre) return;
    const ya = datos.contactos.find((c) => c.activo !== false && [c.nombre, ...(c.alias || [])].some((n) => normalizarNombre(n) === normalizarNombre(nombre)));
    const clave = ya ? `c:${ya.id}` : `n:${normalizarNombre(nombre)}`;
    if (filas.some((f) => f.clave === clave)) { setError(`${ya?.nombre || nombre} ya está en la lista.`); setBusqueda(ya?.nombre || nombre); setFiltro('todos'); setNuevo(null); return; }
    const mas = [...agregados, { clave, nombre: ya?.nombre || nombre, contactoId: ya?.id || null, destino: ya?.roles?.proveedor && !ya?.roles?.cliente ? 'saldos' : 'deudas',
      personas: datos.personas.filter((p) => normalizarNombre(p.nombre) === normalizarNombre(ya?.nombre || nombre)).map((p) => ({ id: p.id, saldo: 0 })) }];
    setAgregados(mas); acciones.guardarBorrador({ agregados: mas }).catch((e) => { console.error(e); setError('No se guardó. Revisá la conexión.'); });
    setBusqueda(ya?.nombre || nombre); setFiltro('todos'); setPagina(1); setNuevo(null);
  };
  const crearFicha = (f) => hacer('ficha', async () => { const r = await crearContacto(datos.contactos, f.nombre); if (r && r.ok === false) throw new Error(r.motivo); setDatos(await acciones.traerDatos()); setAviso(`${f.nombre} ya tiene ficha.`); });
  const unir = (f, contacto) => hacer('ficha', async () => {
    const actual = datos.contactos.find((c) => c.id === contacto.id);
    const r = await actualizarContacto(datos.contactos, contacto.id, { alias: [...new Set([...(actual?.alias || []), f.nombre])] });
    if (r && r.ok === false) throw new Error(r.motivo);
    setDatos(await acciones.traerDatos()); setAviso(`${f.nombre} ahora es otro nombre de ${contacto.nombre}: quedaron en una sola fila.`);
  });

  const bajarCopia = () => hacer('copia', async () => {
    const c = await acciones.armarCopia();
    const archivo = `copia-mi-reparto-${getLocalDateString()}.json`;
    bajar(archivo, JSON.stringify(c));
    setCopia({ archivo, documentos: Object.values(c.colecciones).reduce((n, x) => n + Object.keys(x).length, 0) });
  });
  const arrancar = () => hacer('arrancar', async () => {
    setConfirmar(null);
    // Se vuelve a leer todo: si algo cambió mientras se revisaba, se avisa y no se arranca.
    const frescos = await acciones.traerDatos();
    const ahora = conCorrecciones(armarLista(frescos, desde), correcciones, agregados);
    const antes = new Map(filas.map((f) => [f.clave, f]));
    const distintas = ahora.filter((f) => { const a = antes.get(f.clave); return !a || Math.abs(a.sistema - f.sistema) > 0.005; });
    if (distintas.length || ahora.length !== filas.length) {
      setDatos(frescos); setCopia(null);
      throw new Error(`No se arrancó: mientras revisabas cambió ${distintas.map((f) => f.nombre).slice(0, 5).join(', ') || 'la lista'}. Ya está actualizada: miralo y volvé a bajar la copia.`);
    }
    await acciones.arrancar({ desde, filas: ahora });
    tomarEstado(await acciones.leerEstado()); setAviso('Listo: las cuentas arrancaron.');
  });
  const deshacer = () => hacer('deshacer', async () => { setConfirmar(null); await acciones.deshacer(); tomarEstado(await acciones.leerEstado()); setDatos(null); setCopia(null); setAviso('Se deshizo el arranque: las cuentas quedaron como antes.'); });

  const mensajes = (
    <>
      {error && <div className="gx-aviso" role="alert" style={{ background: '#fee2e2', borderColor: '#e3a4aa', color: '#8b1c26' }}>{error}</div>}
      {aviso && <div className="gx-aviso" role="status" style={{ background: '#e6f4ea', borderColor: '#a7d7b4', color: '#166534' }}>{aviso}</div>}
    </>
  );
  if (!estado) return <div className="gx-page">{mensajes}{!error && <div className="gx-vacio">Cargando…</div>}</div>;

  // ── Ya arrancó ──
  if (estado.aplicado) {
    const hechas = estado.aplicado.filas;
    const th = totales(hechas.map((f) => ({ ...f, avisos: [] })));
    const ver = hechas.filter((f) => coincide(f.nombre, busqueda));
    const p = paginar(ver, pagina, POR_PAGINA);
    return (
      <div className="gx-page">
        {mensajes}
        <div className="gx-cabecera">
          <div><h1 className="gx-h1">Las cuentas arrancaron el {formatDateWithWeekday(estado.aplicado.desde).toLowerCase()}</h1>
            <div className="gx-sub">Desde ese día cuenta cada saldo inicial y lo que se cargue después. Lo anterior se sigue viendo, pero no suma.</div></div>
          {confirmar === 'deshacer'
            ? <div className="gx-acciones"><button type="button" className="gx-boton peligro" disabled={!!trabajando} onClick={deshacer}>Sí, deshacer</button><button type="button" className="gx-boton ghost" onClick={() => setConfirmar(null)}>No</button></div>
            : <button type="button" className="gx-boton peligro" disabled={!!trabajando} onClick={() => setConfirmar('deshacer')}>{trabajando === 'deshacer' ? 'Deshaciendo…' : 'Deshacer el arranque'}</button>}
        </div>
        {confirmar === 'deshacer' && <div className="gx-aviso">Se sacan los saldos iniciales y vuelve a contar todo lo anterior. Lo que cargaste desde el arranque no se toca.</div>}
        <div className="gx-kpis">
          <div className="gx-kpi rojo"><b className="gx-mono">{formatCurrency(th.nosDeben)}</b><span>Nos debían {th.deudores} al arrancar</span></div>
          <div className="gx-kpi"><b className="gx-mono">{formatCurrency(th.debemos)}</b><span>Les debíamos a {th.acreedores}</span></div>
          <div className="gx-kpi verde"><b className="gx-mono">{th.enCero}</b><span>Arrancaron en cero</span></div>
        </div>
        <div className="gx-filtros"><input type="search" className="gx-input gx-buscar" placeholder="Buscar por nombre" aria-label="Buscar por nombre" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} /></div>
        <div className="gx-tabla-scroll"><table className="gx-tabla"><thead><tr><th>Nombre</th><th className="num">Decía el sistema</th><th className="num">Arrancó con</th><th>Sigue en</th></tr></thead>
          <tbody>{p.items.map((f) => <tr key={f.clave}><td className="si-nombre">{f.nombre}</td><td className="num gx-mono gx-muted">{formatCurrency(f.sistema)}</td>
            <td className={`num gx-mono ${clase(f.monto)}`}>{formatCurrency(Math.abs(f.monto))} · {rotulo(f.monto)}</td><td>{f.destino === 'saldos' ? 'Saldo Proveedores' : 'Deudas'}</td></tr>)}</tbody></table></div>
        <Paginador datos={p} onPagina={setPagina} singular="cuenta" plural="cuentas" />
      </div>
    );
  }

  // ── Preparar ──
  const enSemana = datos ? boletasEnSemanaAbierta(datos.semanas, desde) : 0;
  const faltan = !datos ? [] : [
    SIN_PUBLICAR && 'Estás en la copia local. Primero hay que publicar Mi Reparto: la página publicada todavía no conoce la fecha y sumaría dos veces. Acá podés revisar la lista y bajar la copia.',
    getLocalDateString() < desde && `Todavía no es ${formatDateWithWeekday(desde).toLowerCase()}. Hasta ese día se puede seguir corrigiendo.`,
    enSemana > 0 && `La semana abierta tiene ${enSemana} ${enSemana === 1 ? 'boleta anterior' : 'boletas anteriores'} sin pagar. Cerrala en Gestión Semanal y abrí la nueva, para no pagarlas dos veces.`,
    !copia && 'Falta bajar la copia.',
  ].filter(Boolean);

  return (
    <div className="gx-page">
      <SelectorContactoModal isOpen={!!uniendo} onClose={() => setUniendo(null)} consulta="" onSelect={(c) => { const f = uniendo; setUniendo(null); unir(f, c); }} />
      <div className="gx-cabecera">
        <div><h1 className="gx-h1">Con cuánto arranca cada cuenta</h1>
          <div className="gx-sub">Corregí la lista tranquilo: se guarda sola y no cambia ninguna cuenta hasta que toques “Arrancar”.</div></div>
        <label className="gx-campo"><span className="gx-label">Arrancan el</span><input type="date" className="gx-input" value={desde} onChange={(e) => elegirFecha(e.target.value)} /></label>
      </div>
      {mensajes}
      {!datos ? (
        <div className="gx-card gx-vacio">
          <b>{estado.borrador ? 'Ya empezaste a revisar la lista' : 'Armá la lista con lo que dice hoy el sistema'}</b>
          Junta Deudas, Saldo Proveedores, los repartos sin cobrar y las boletas de proveedores sin pagar.
          <div style={{ marginTop: 12 }}><button type="button" className="gx-boton" disabled={!!trabajando} onClick={armar}>{trabajando === 'armar' ? 'Armando…' : estado.borrador ? 'Seguir revisando' : 'Armar la lista'}</button></div>
        </div>
      ) : (
        <>
          <div className="gx-kpis">
            <div className="gx-kpi rojo"><b className="gx-mono">{formatCurrency(t.nosDeben)}</b><span>Nos deben {t.deudores}</span></div>
            <div className="gx-kpi"><b className="gx-mono">{formatCurrency(t.debemos)}</b><span>Les debemos a {t.acreedores}</span></div>
            <div className={`gx-kpi ${t.paraMirar ? '' : 'verde'}`}><b className="gx-mono">{t.paraMirar}</b><span>Para mirar</span></div>
            <div className="gx-kpi verde"><b className="gx-mono">{t.listos} de {filas.length}</b><span>Revisados</span></div>
          </div>
          <div className="gx-filtros">
            <input type="search" className="gx-input gx-buscar" placeholder="Buscar por nombre" aria-label="Buscar por nombre" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} />
            <select className="gx-input" style={{ width: 'auto' }} aria-label="Ordenar" value={orden} onChange={(e) => { setOrden(e.target.value); setPagina(1); }}>{Object.entries(ORDENES).map(([k, [n]]) => <option key={k} value={k}>{n}</option>)}</select>
            <div className="gx-chips">{FILTROS.map(([k, n, r]) => <button key={k} type="button" className={`gx-chip ${filtro === k ? 'on' : ''}`} aria-pressed={filtro === k} onClick={() => { setFiltro(k); setPagina(1); }}>{n} <span>{filas.filter(r).length}</span></button>)}</div>
          </div>
          <div className="si-mas">
            <button type="button" className="si-link" onClick={() => setNuevo({ nombre: '' })}>+ Agregar a alguien que no está</button>
            <button type="button" className="si-link" onClick={() => setConfirmar('cero')}>Poner a todos en $0</button>
            <button type="button" className="si-link" onClick={comoElSistema}>Volver todos a lo que dice el sistema</button>
            <button type="button" className="si-link" disabled={!!trabajando} onClick={armar}>Actualizar</button>
          </div>
          {nuevo && <form className="gx-card" style={{ display: 'flex', gap: 8 }} onSubmit={(e) => { e.preventDefault(); agregar(); }}>
            <input className="gx-input" autoFocus placeholder="Nombre" aria-label="Nombre" value={nuevo.nombre} onChange={(e) => setNuevo({ nombre: e.target.value })} />
            <button type="submit" className="gx-boton">Agregar</button><button type="button" className="gx-boton ghost" onClick={() => setNuevo(null)}>Cancelar</button></form>}
          {confirmar === 'cero' && <div className="gx-aviso">Se pierde de vista lo que te deben ({formatCurrency(t.nosDeben)}) y lo que debés ({formatCurrency(t.debemos)}). También borra lo que corregiste en la lista.
            <div className="gx-acciones" style={{ marginTop: 8 }}><button type="button" className="gx-boton chico" onClick={todosEnCero}>Sí, todos en $0</button><button type="button" className="gx-boton ghost chico" onClick={() => setConfirmar(null)}>No</button></div></div>}
          {pag.total === 0 ? <div className="gx-card gx-vacio"><b>No hay nadie con ese filtro</b></div> : (
            <div className="gx-tabla-scroll"><table className="gx-tabla si-tabla"><thead><tr><th>Nombre</th><th>Dice el sistema</th><th>Arranca con</th><th>Sigue en</th><th>Revisado</th></tr></thead>
              <tbody>{pag.items.map((f) => <Fila key={f.clave} f={f} onCambiar={cambiar} onFicha={crearFicha} onUnir={setUniendo} />)}</tbody></table></div>
          )}
          <Paginador datos={pag} onPagina={setPagina} singular="cuenta" plural="cuentas" />

          <div className="si-pasos" style={{ marginTop: 20 }}>
            <div className="gx-card"><h2 className="gx-card-titulo" style={{ margin: 0 }}>1. Revisar</h2><div className="gx-sub">{t.listos === filas.length ? 'Están todos revisados.' : `Faltan ${filas.length - t.listos}. Lo que no toques arranca con lo que dice el sistema.`}</div></div>
            <div className="gx-card"><h2 className="gx-card-titulo" style={{ margin: 0 }}>2. Guardar una copia</h2>
              <div className="gx-sub">{copia ? `Bajada: ${copia.archivo}, con ${copia.documentos.toLocaleString('es-AR')} registros. Guardala en un lugar seguro.` : 'Un archivo con todas las cuentas como están ahora.'}</div>
              <button type="button" className="gx-boton ghost" disabled={!!trabajando} onClick={bajarCopia}>{trabajando === 'copia' ? 'Copiando…' : 'Bajar copia'}</button></div>
            <div className="gx-card acento"><h2 className="gx-card-titulo" style={{ margin: 0 }}>3. Arrancar</h2>
              {faltan.length > 0 ? <ul className="si-falta">{faltan.map((x) => <li key={x}>{x}</li>)}</ul> : <div className="gx-sub">{t.paraMirar ? `Quedan ${t.paraMirar} dudosos sin revisar. ` : ''}No se borra nada y se puede deshacer.</div>}
              {confirmar === 'arrancar'
                ? <div className="gx-acciones"><button type="button" className="gx-boton" disabled={!!trabajando} onClick={arrancar}>Sí, arrancar</button><button type="button" className="gx-boton ghost" onClick={() => setConfirmar(null)}>No</button></div>
                : <button type="button" className="gx-boton" disabled={faltan.length > 0 || !!trabajando} onClick={() => setConfirmar('arrancar')}>{trabajando === 'arrancar' ? 'Arrancando…' : 'Arrancar las cuentas'}</button>}</div>
          </div>
        </>
      )}
    </div>
  );
}
