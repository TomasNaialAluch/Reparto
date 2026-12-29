import React, { useState, useMemo } from 'react';
import {
  collection, addDoc, deleteDoc, doc,
  updateDoc, serverTimestamp, writeBatch
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';
import { ordenarCheques } from '../utils/ordenarCheques';
import ImportarChequesPlanilla from '../components/ImportarChequesPlanilla';
import { useChequesPaginados, TAMANO_PAGINA } from '../hooks/useChequesPaginados';
import { coincide, paginar } from '../utils/paginar';
import './Gestion.css';
import { useTemaGestion } from '../hooks/useTemaGestion';

const COLLECTION = 'libroCheques';
const MAX_BULK_CHEQUES = 2000;



const emptyForm = (numero = '') => ({
  numeroInterno: numero,
  fechaEntrada: getLocalDateString(),
  librador: '',
  banco: '',
  nroCheque: '',
  fechaCheque: '',
  importe: '',
  fechaSalida: '',
  endosadoA: '',
});

const emptyBulkShared = () => ({
  fechaEntrada: getLocalDateString(),
  librador: '',
  banco: '',
  fechaCheque: '',
  importe: '',
  fechaSalida: '',
  endosadoA: '',
});

/** Rango numérico consecutivo; respeta ceros a la izquierda según el primer valor. */
function expandConsecutiveNumbers(firstStr, countRaw) {
  const t = String(firstStr || '').trim();
  const count = Math.min(
    MAX_BULK_CHEQUES,
    Math.max(1, parseInt(String(countRaw), 10) || 0)
  );
  if (!t) return { items: [], error: 'Ingresá el primer N° de cheque.' };
  if (!/^\d+$/.test(t)) {
    return {
      items: [],
      error: 'En modo rango el primer N° debe ser solo dígitos. Para otros formatos usá "Lista".',
    };
  }
  const width = t.length;
  const start = parseInt(t, 10);
  if (Number.isNaN(start)) return { items: [], error: '~N° inválido.' };
  const items = [];
  for (let i = 0; i < count; i++) {
    const v = start + i;
    const padded = String(v).padStart(width, '0');
    items.push(padded.length > width ? String(v) : padded);
  }
  return { items, error: null };
}

function parseListaNumeros(text) {
  const parts = String(text || '')
    .split(/\r?\n|[,;]/)
    .map((s) => s.trim())
    .filter(Boolean);
  const seen = new Set();
  const out = [];
  for (const n of parts) {
    if (seen.has(n)) continue;
    seen.add(n);
    out.push(n);
  }
  return out.slice(0, MAX_BULK_CHEQUES);
}

const formatImporte = (val) => {
  if (!val && val !== 0) return '';
  // Los importes guardados son números: no hay que sacarles el punto (era el decimal y se multiplicaba por 10).
  const num = typeof val === 'number' ? val : parseFloat(String(val).replace(/\./g, '').replace(',', '.'));
  if (isNaN(num)) return val;
  return new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', minimumFractionDigits: 2 }).format(num);
};

const parseImporte = (val) => {
  if (!val) return 0;
  return parseFloat(String(val).replace(/\./g, '').replace(',', '.')) || 0;
};


/** Cuánto falta para que venza el cheque: { texto, clase } o null. */
const vencimiento = (fechaCheque) => {
  if (!fechaCheque) return null;
  const diff = Math.ceil((new Date(`${fechaCheque}T00:00:00`) - new Date()) / 86400000);
  if (diff < 0) return { texto: 'vencido', clase: 'gx-rojo' };
  if (diff === 0) return { texto: 'hoy', clase: 'gx-ambar' };
  if (diff <= 7) return { texto: `en ${diff} d`, clase: 'gx-ambar' };
  return null;
};

const COLUMNAS = [
  ['numero', '#'], ['fechaEntrada', 'Entrada'], ['librador', 'Librador / Endosante'], ['banco', 'Banco'],
  ['nroCheque', 'N° cheque'], ['fechaCheque', 'Fecha cheque'], ['importe', 'Importe'], ['fechaSalida', 'Salida'], ['endosadoA', 'Endosado a'],
];

const Campo = ({ label, clase = '', children }) => (
  <label className={`gx-campo ${clase}`}><span className="gx-label">{label}</span>{children}</label>
);

const LibroCheques = () => {
  useTemaGestion();
  const [form, setForm] = useState(emptyForm());
  const [showForm, setShowForm] = useState(false);
  const [showBulkForm, setShowBulkForm] = useState(false);
  const [bulkShared, setBulkShared] = useState(emptyBulkShared);
  const [bulkModoNumeros, setBulkModoNumeros] = useState('rango');
  const [bulkPrimerNro, setBulkPrimerNro] = useState('');
  const [bulkCantidad, setBulkCantidad] = useState('10');
  const [bulkListaTexto, setBulkListaTexto] = useState('');
  const [editId, setEditId] = useState(null);
  const [busqueda, setBusqueda] = useState('');
  const [filtroBanco, setFiltroBanco] = useState('');
  const [filtroEndosado, setFiltroEndosado] = useState('');
  const [masFiltros, setMasFiltros] = useState(false);
  const [guardando, setGuardando] = useState(false);
  const [showImportar, setShowImportar] = useState(false);
  const [orden, setOrden] = useState({ col: 'numero', dir: 'desc' }); // lo más nuevo primero
  const [pagTodo, setPagTodo] = useState(1);

  // Lo normal es traer de a una página. Solo se baja todo el libro si hace falta mirarlo entero.
  const hayBusqueda = busqueda.trim().length >= 2;
  const ordenNormal = orden.col === 'numero' && orden.dir === 'desc';
  const todo = hayBusqueda || masFiltros || showImportar || !ordenNormal;
  const {
    filas, cargando: loading, pagina, haySiguiente, resumen, maxNumero, siguiente, anterior, recargar,
  } = useChequesPaginados({ todo });
  const cheques = filas;

  const siguienteNumero = () => Math.max(maxNumero, ...cheques.map((c) => c.numero || 0)) + 1;

  const previewBulkNumeros = useMemo(() => {
    if (bulkModoNumeros === 'rango') return expandConsecutiveNumbers(bulkPrimerNro, bulkCantidad);
    const items = parseListaNumeros(bulkListaTexto);
    if (items.length === 0) return { items: [], error: 'Ingresá al menos un N° de cheque (línea, coma o punto y coma).' };
    return { items, error: null };
  }, [bulkModoNumeros, bulkPrimerNro, bulkCantidad, bulkListaTexto]);

  const guardar = async () => {
    if (!form.librador.trim() && !form.nroCheque.trim()) return;
    setGuardando(true);
    try {
      const datos = { ...form, importe: parseImporte(form.importe), updatedAt: serverTimestamp() };
      if (editId) {
        await updateDoc(doc(db, COLLECTION, editId), { ...datos, numero: parseInt(form.numeroInterno) || 0 });
        setEditId(null);
      } else {
        await addDoc(collection(db, COLLECTION), {
          ...datos, numero: parseInt(form.numeroInterno) || siguienteNumero(), createdAt: serverTimestamp(),
        });
      }
      setForm(emptyForm());
      setShowForm(false);
      recargar();
    } catch (e) {
      console.error(e);
    }
    setGuardando(false);
  };

  const cancelarBulk = () => {
    setShowBulkForm(false);
    setBulkShared(emptyBulkShared());
    setBulkPrimerNro('');
    setBulkCantidad('10');
    setBulkListaTexto('');
    setBulkModoNumeros('rango');
  };

  const guardarMasivo = async () => {
    const { items: numeros, error: prevError } = previewBulkNumeros;
    if (prevError || numeros.length === 0) return;
    if (!bulkShared.librador.trim() && !bulkShared.banco.trim()) {
      window.alert('Completá al menos Librador o Banco (datos comunes del lote).');
      return;
    }
    if (!window.confirm(`¿Registrar ${numeros.length} cheques en el libro?`)) return;

    setGuardando(true);
    try {
      const baseFields = {
        fechaEntrada: bulkShared.fechaEntrada,
        librador: bulkShared.librador,
        banco: bulkShared.banco,
        fechaCheque: bulkShared.fechaCheque || '',
        importe: parseImporte(bulkShared.importe),
        fechaSalida: bulkShared.fechaSalida || '',
        endosadoA: bulkShared.endosadoA || '',
        updatedAt: serverTimestamp(),
      };
      let nextInternal = siguienteNumero();
      const batchSize = 450;
      let batch = writeBatch(db);
      let ops = 0;
      for (const nroCheque of numeros) {
        const ref = doc(collection(db, COLLECTION));
        batch.set(ref, { ...baseFields, numeroInterno: String(nextInternal), nroCheque, numero: nextInternal, createdAt: serverTimestamp() });
        nextInternal += 1;
        ops += 1;
        if (ops >= batchSize) { await batch.commit(); batch = writeBatch(db); ops = 0; }
      }
      if (ops > 0) await batch.commit();

      cancelarBulk();
      recargar();
      window.alert(`Se guardaron ${numeros.length} cheques.`);
    } catch (e) {
      console.error(e);
      window.alert('No se pudo guardar el lote. Revisá la consola o la conexión.');
    }
    setGuardando(false);
  };

  const eliminar = async (id) => {
    if (!window.confirm('¿Eliminar este cheque?')) return;
    await deleteDoc(doc(db, COLLECTION, id));
    recargar();
  };

  const editar = (cheque) => {
    setForm({
      numeroInterno: cheque.numero ? String(cheque.numero) : '',
      fechaEntrada: cheque.fechaEntrada || '',
      librador: cheque.librador || '',
      banco: cheque.banco || '',
      nroCheque: cheque.nroCheque || '',
      fechaCheque: cheque.fechaCheque || '',
      importe: cheque.importe ? String(cheque.importe) : '',
      fechaSalida: cheque.fechaSalida || '',
      endosadoA: cheque.endosadoA || '',
    });
    setEditId(cheque.id);
    setShowBulkForm(false);
    setShowForm(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelar = () => { setForm(emptyForm()); setEditId(null); setShowForm(false); };

  const fb = (campo) => (e) => setBulkShared((p) => ({ ...p, [campo]: e.target.value }));
  const f = (campo) => (e) => setForm((p) => ({ ...p, [campo]: e.target.value }));

  // Opciones de los filtros: salen de todo el libro, que se baja recién cuando se piden.
  const bancos = [...new Set(cheques.map((c) => c.banco).filter(Boolean))].sort();
  const endosados = [...new Set(cheques.map((c) => c.endosadoA).filter(Boolean))].sort();

  // En modo "todo" se filtra acá; en modo página, lo que llega ya es la página pedida.
  const filtrados = todo
    ? cheques.filter((c) => (
      (!hayBusqueda || coincide(`${c.librador || ''} ${c.banco || ''} ${c.nroCheque || ''} ${c.endosadoA || ''}`, busqueda))
      && (!filtroBanco || c.banco === filtroBanco) && (!filtroEndosado || c.endosadoA === filtroEndosado)
    ))
    : cheques;
  const ordenados = useMemo(() => (todo ? ordenarCheques(filtrados, orden) : filtrados), [todo, filtrados, orden]);
  const pag = todo ? paginar(ordenados, pagTodo, TAMANO_PAGINA) : null;
  const visibles = todo ? pag.items : ordenados;

  const hayFiltro = hayBusqueda || !!filtroBanco || !!filtroEndosado;
  const totalImporte = todo ? filtrados.reduce((s, c) => s + (c.importe || 0), 0) : resumen.importe;
  const cantidad = todo ? filtrados.length : resumen.cantidad;
  const cargandoTodo = todo && loading;

  const ordenarPor = (col) => {
    setOrden((o) => (o.col === col ? { col, dir: o.dir === 'asc' ? 'desc' : 'asc' } : { col, dir: col === 'numero' ? 'desc' : 'asc' }));
    setPagTodo(1);
  };
  const limpiar = () => { setBusqueda(''); setFiltroBanco(''); setFiltroEndosado(''); setMasFiltros(false); setOrden({ col: 'numero', dir: 'desc' }); setPagTodo(1); };
  const flecha = (col) => (orden.col === col ? (orden.dir === 'asc' ? ' ▲' : ' ▼') : '');

  const acciones = (c) => (
    <>
      <button type="button" className="gx-icono" onClick={() => editar(c)} title="Editar" aria-label="Editar cheque">✏️</button>
      <button type="button" className="gx-icono peligro" onClick={() => eliminar(c.id)} title="Eliminar" aria-label="Eliminar cheque">×</button>
    </>
  );

  return (
    <div className="gx-page">
      <div className="gx-cabecera">
        <div>
          <div className="gx-eyebrow">Cheques</div>
          <h1 className="gx-h1">Libro de cheques</h1>
        </div>
        {!showForm && !showBulkForm && (
          <div className="gx-acciones">
            <button type="button" className="gx-boton" onClick={() => { setShowBulkForm(false); setForm(emptyForm(String(siguienteNumero()))); setShowForm(true); }}>
              + Nuevo cheque
            </button>
            <button type="button" className="gx-boton ghost" onClick={() => { cancelar(); cancelarBulk(); setShowBulkForm(true); }}>Carga masiva</button>
            <button type="button" className="gx-boton ghost" onClick={() => { cancelar(); setShowImportar(true); }}>Importar planilla</button>
          </div>
        )}
      </div>

      {showImportar && <ImportarChequesPlanilla existentes={cheques} onCerrar={() => { setShowImportar(false); recargar(); }} />}

      {/* Resumen: lo primero que se mira */}
      <div className="gx-kpis">
        <div className="gx-kpi">
          <b className="gx-mono">{totalImporte == null ? '—' : formatImporte(totalImporte)}</b>
          <span>{hayFiltro ? 'Importe de la búsqueda' : 'Importe total del libro'}</span>
        </div>
        <div className="gx-kpi">
          <b className="gx-mono">{cantidad == null ? '—' : cantidad.toLocaleString('es-AR')}</b>
          <span>{hayFiltro ? 'Cheques encontrados' : 'Cheques registrados'}</span>
        </div>
      </div>

      {showForm && (
        <div className="gx-card acento">
          <h2 className="gx-card-titulo">{editId ? 'Editar cheque' : `Nuevo cheque (N° ${siguienteNumero()})`}</h2>
          <div className="gx-form">
            <Campo label="# Interno"><input type="number" className="gx-input" placeholder="Auto" value={form.numeroInterno} onChange={f('numeroInterno')} min="1" /></Campo>
            <Campo label="Fecha entrada"><input type="date" className="gx-input" value={form.fechaEntrada} onChange={f('fechaEntrada')} /></Campo>
            <Campo label="Librador / Endosante" clase="medio"><input type="text" className="gx-input" placeholder="Ej: Roque" value={form.librador} onChange={f('librador')} /></Campo>
            <Campo label="Banco"><input type="text" className="gx-input" placeholder="Ej: Galicia" value={form.banco} onChange={f('banco')} /></Campo>
            <Campo label="N° cheque"><input type="text" className="gx-input" placeholder="Ej: 9579" value={form.nroCheque} onChange={f('nroCheque')} /></Campo>
            <Campo label="Fecha de cheque"><input type="date" className="gx-input" value={form.fechaCheque} onChange={f('fechaCheque')} /></Campo>
            <Campo label="Importe"><input type="number" className="gx-input" placeholder="0" value={form.importe} onChange={f('importe')} min="0" step="0.01" inputMode="decimal" /></Campo>
            <Campo label="Fecha salida"><input type="date" className="gx-input" value={form.fechaSalida} onChange={f('fechaSalida')} /></Campo>
            <Campo label="Endosado a"><input type="text" className="gx-input" placeholder="Ej: Tito" value={form.endosadoA} onChange={f('endosadoA')} /></Campo>
          </div>
          <div className="gx-acciones" style={{ marginTop: 12 }}>
            <button type="button" className="gx-boton" onClick={guardar} disabled={guardando || (!form.librador.trim() && !form.nroCheque.trim())}>
              {guardando ? 'Guardando…' : editId ? 'Actualizar' : 'Guardar'}
            </button>
            <button type="button" className="gx-boton ghost" onClick={cancelar}>Cancelar</button>
          </div>
        </div>
      )}

      {showBulkForm && !editId && (
        <div className="gx-card acento">
          <h2 className="gx-card-titulo">Carga masiva de cheques</h2>
          <p className="gx-sub" style={{ marginBottom: 10 }}>
            Completá los datos que comparten todos los cheques. Después indicá los N° con un rango consecutivo o una lista.
          </p>
          <div className="gx-form">
            <Campo label="Fecha entrada"><input type="date" className="gx-input" value={bulkShared.fechaEntrada} onChange={fb('fechaEntrada')} /></Campo>
            <Campo label="Librador / Endosante" clase="medio"><input type="text" className="gx-input" placeholder="Ej: Roque" value={bulkShared.librador} onChange={fb('librador')} /></Campo>
            <Campo label="Banco"><input type="text" className="gx-input" placeholder="Ej: Galicia" value={bulkShared.banco} onChange={fb('banco')} /></Campo>
            <Campo label="Fecha de cheque"><input type="date" className="gx-input" value={bulkShared.fechaCheque} onChange={fb('fechaCheque')} /></Campo>
            <Campo label="Importe"><input type="number" className="gx-input" placeholder="0" value={bulkShared.importe} onChange={fb('importe')} min="0" step="0.01" inputMode="decimal" /></Campo>
            <Campo label="Fecha salida"><input type="date" className="gx-input" value={bulkShared.fechaSalida} onChange={fb('fechaSalida')} /></Campo>
            <Campo label="Endosado a"><input type="text" className="gx-input" value={bulkShared.endosadoA} onChange={fb('endosadoA')} /></Campo>
          </div>

          <div className="gx-chips" style={{ margin: '12px 0' }}>
            <button type="button" className={`gx-chip${bulkModoNumeros === 'rango' ? ' on' : ''}`} onClick={() => setBulkModoNumeros('rango')}>Rango consecutivo</button>
            <button type="button" className={`gx-chip${bulkModoNumeros === 'lista' ? ' on' : ''}`} onClick={() => setBulkModoNumeros('lista')}>Lista de números</button>
          </div>

          {bulkModoNumeros === 'rango' ? (
            <div className="gx-form" style={{ marginBottom: 10 }}>
              <Campo label="Primer N° (solo dígitos)"><input type="text" className="gx-input" placeholder="Ej: 00012345" value={bulkPrimerNro} onChange={(e) => setBulkPrimerNro(e.target.value)} /></Campo>
              <Campo label="Cantidad"><input type="number" className="gx-input" min="1" max={MAX_BULK_CHEQUES} value={bulkCantidad} onChange={(e) => setBulkCantidad(e.target.value)} /></Campo>
            </div>
          ) : (
            <Campo label="Un N° por línea (o separados por coma)">
              <textarea className="gx-input gx-mono" rows={6} placeholder={'1234567\n1234570\n1234581'} value={bulkListaTexto} onChange={(e) => setBulkListaTexto(e.target.value)} />
            </Campo>
          )}

          {previewBulkNumeros.error && <div className="gx-aviso" style={{ marginTop: 10 }}>{previewBulkNumeros.error}</div>}
          {!previewBulkNumeros.error && previewBulkNumeros.items.length > 0 && (
            <div className="gx-tabla-scroll" style={{ maxHeight: 200, margin: '10px 0' }}>
              <div className="gx-sub" style={{ padding: '6px 8px' }}>
                Vista previa: <b>{previewBulkNumeros.items.length}</b> cheques
                {previewBulkNumeros.items.length >= MAX_BULK_CHEQUES && <span className="gx-rojo"> (máx. {MAX_BULK_CHEQUES})</span>}
              </div>
              <table className="gx-tabla">
                <thead><tr><th># interno (al guardar)</th><th>N° cheque</th></tr></thead>
                <tbody>
                  {previewBulkNumeros.items.slice(0, 40).map((nro, i) => (
                    <tr key={`${nro}-${i}`}><td className="gx-muted gx-mono">{siguienteNumero() + i}</td><td className="gx-mono"><b>{nro}</b></td></tr>
                  ))}
                </tbody>
              </table>
              {previewBulkNumeros.items.length > 40 && <div className="gx-sub" style={{ padding: 8 }}>… y {previewBulkNumeros.items.length - 40} más</div>}
            </div>
          )}

          <div className="gx-acciones" style={{ marginTop: 12 }}>
            <button type="button" className="gx-boton" onClick={guardarMasivo} disabled={guardando || !!previewBulkNumeros.error || previewBulkNumeros.items.length === 0}>
              {guardando ? 'Guardando…' : `Guardar ${previewBulkNumeros.items.length || 0} cheques`}
            </button>
            <button type="button" className="gx-boton ghost" onClick={cancelarBulk}>Cancelar</button>
          </div>
        </div>
      )}

      {/* Buscador y filtros */}
      <div className="gx-filtros">
        <input
          type="search" className="gx-input gx-buscar" placeholder="Buscar librador, banco, N° de cheque o endosado"
          aria-label="Buscar cheques" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagTodo(1); }}
        />
        {!masFiltros && <button type="button" className="gx-chip" onClick={() => setMasFiltros(true)}>Filtrar por banco o endosado</button>}
        {masFiltros && (
          <>
            <select className="gx-input" style={{ width: 'auto', flex: '1 1 150px' }} aria-label="Banco" value={filtroBanco} onChange={(e) => { setFiltroBanco(e.target.value); setPagTodo(1); }} disabled={cargandoTodo}>
              <option value="">Todos los bancos</option>
              {bancos.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
            <select className="gx-input" style={{ width: 'auto', flex: '1 1 150px' }} aria-label="Endosado a" value={filtroEndosado} onChange={(e) => { setFiltroEndosado(e.target.value); setPagTodo(1); }} disabled={cargandoTodo}>
              <option value="">Todos los endosados</option>
              {endosados.map((b) => <option key={b} value={b}>{b}</option>)}
            </select>
          </>
        )}
        {(hayFiltro || masFiltros || !ordenNormal) && <button type="button" className="gx-chip" onClick={limpiar}>Limpiar</button>}
        {!todo && (
          <select className="gx-input gx-solo-celular" style={{ width: 'auto' }} aria-label="Ordenar" value="numero" onChange={(e) => ordenarPor(e.target.value)}>
            <option value="numero">Más nuevos primero</option>
            {COLUMNAS.slice(1).map(([c, t]) => <option key={c} value={c}>Ordenar por {t}</option>)}
          </select>
        )}
      </div>
      {todo && <div className="gx-sub" style={{ marginBottom: 8 }}>{cargandoTodo ? 'Buscando en todo el libro…' : 'Mirando todo el libro. Con “Limpiar” volvés a ver de a páginas.'}</div>}

      {loading ? (
        <div className="gx-vacio">Cargando…</div>
      ) : visibles.length === 0 ? (
        <div className="gx-vacio">
          <b>{(cantidad || 0) === 0 && !hayFiltro ? 'No hay cheques registrados' : 'No hay resultados'}</b>
          {(cantidad || 0) === 0 && !hayFiltro ? 'Agregá el primero con “Nuevo cheque”.' : 'Probá con otra búsqueda o limpiá los filtros.'}
        </div>
      ) : (
        <>
          {/* Celular: una tarjeta por cheque */}
          <div className="gx-solo-celular gx-lista">
            {visibles.map((c) => {
              const v = vencimiento(c.fechaCheque);
              return (
                <div key={c.id} className={`gx-fila ${v?.texto === 'vencido' ? 'rojo' : v ? 'ambar' : ''}`}>
                  <div className="gx-fila-top">
                    <span className="gx-fila-nombre">{c.librador || 'Sin librador'}</span>
                    <span className="gx-fila-monto gx-mono">{c.importe ? formatImporte(c.importe) : '—'}</span>
                  </div>
                  <div className="gx-fila-meta">
                    <span><b>#</b><span className="gx-mono">{c.numero}</span></span>
                    {c.banco && <span><b>Banco</b>{c.banco}</span>}
                    {c.nroCheque && <span><b>N°</b><span className="gx-mono">{c.nroCheque}</span></span>}
                    {c.fechaCheque && <span><b>Cheque</b><span className="gx-mono">{c.fechaCheque}</span>{v && <span className={v.clase}> · {v.texto}</span>}</span>}
                    {c.endosadoA && <span><b>Endosado a</b>{c.endosadoA}</span>}
                    {c.fechaSalida && <span><b>Salida</b><span className="gx-mono">{c.fechaSalida}</span></span>}
                  </div>
                  <div className="gx-fila-pie">{acciones(c)}</div>
                </div>
              );
            })}
          </div>

          {/* Escritorio: tabla */}
          <div className="gx-solo-escritorio gx-tabla-scroll">
            <table className="gx-tabla">
              <thead>
                <tr>
                  {COLUMNAS.map(([col, titulo]) => (
                    <th key={col} className={`orden${col === 'importe' ? ' num' : ''}`} onClick={() => ordenarPor(col)} title={`Ordenar por ${titulo}`}
                      aria-sort={orden.col === col ? (orden.dir === 'asc' ? 'ascending' : 'descending') : 'none'}>
                      {titulo}{flecha(col)}
                    </th>
                  ))}
                  <th />
                </tr>
              </thead>
              <tbody>
                {visibles.map((c) => {
                  const v = vencimiento(c.fechaCheque);
                  return (
                    <tr key={c.id} className={editId === c.id ? 'editando' : ''}>
                      <td className="gx-mono gx-muted"><b>{c.numero}</b></td>
                      <td className="gx-mono">{c.fechaEntrada || ''}</td>
                      <td><b>{c.librador || ''}</b></td>
                      <td>{c.banco || ''}</td>
                      <td className="gx-mono">{c.nroCheque || ''}</td>
                      <td className={`gx-mono ${v?.clase || ''}`}>{c.fechaCheque || ''}{v && <small> · {v.texto}</small>}</td>
                      <td className="num gx-mono"><b>{c.importe ? formatImporte(c.importe) : ''}</b></td>
                      <td className="gx-mono">{c.fechaSalida || ''}</td>
                      <td>{c.endosadoA || ''}</td>
                      <td><div style={{ display: 'flex', gap: 4 }}>{acciones(c)}</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="gx-pie-lista">
            {todo ? (
              <>
                <span>{pag.desde}–{pag.hasta} de {pag.total.toLocaleString('es-AR')} cheques</span>
                {pag.paginas > 1 && (
                  <div className="gx-acciones" style={{ alignItems: 'center' }}>
                    <button type="button" className="gx-chip" disabled={pag.pagina <= 1} onClick={() => setPagTodo(pag.pagina - 1)}>‹ Anterior</button>
                    <span>Página {pag.pagina} de {pag.paginas}</span>
                    <button type="button" className="gx-chip" disabled={pag.pagina >= pag.paginas} onClick={() => setPagTodo(pag.pagina + 1)}>Siguiente ›</button>
                  </div>
                )}
              </>
            ) : (
              <>
                <span>Página {pagina + 1}{resumen.cantidad != null ? ` de ${Math.max(1, Math.ceil(resumen.cantidad / TAMANO_PAGINA)).toLocaleString('es-AR')}` : ''}</span>
                <div className="gx-acciones" style={{ alignItems: 'center' }}>
                  <button type="button" className="gx-chip" disabled={pagina === 0} onClick={anterior}>‹ Anterior</button>
                  <button type="button" className="gx-chip" disabled={!haySiguiente} onClick={siguiente}>Siguiente ›</button>
                </div>
              </>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default LibroCheques;
