import React, { useState, useMemo } from 'react';
import readXlsxFile from 'read-excel-file/browser';
import { collection, doc, writeBatch, serverTimestamp } from 'firebase/firestore';
import { db } from '../firebase/config';
import { leerPlanilla, clasificar, fechaCorte } from '../utils/importarCheques';

const plata = (n) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n || 0);

// Según la versión de la librería devuelve las filas o una lista de hojas.
// Las fechas del Excel vienen a medianoche UTC: en Argentina (UTC-3) caerían un día antes. Se pasan a fecha local.
const aFechaLocal = (v) => (v instanceof Date ? new Date(v.getUTCFullYear(), v.getUTCMonth(), v.getUTCDate()) : v);
const filasDe = (r) => {
  const filas = Array.isArray(r) && r[0] && !Array.isArray(r[0]) && r[0].data ? r[0].data : r;
  return filas.map((fila) => fila.map(aFechaLocal));
};

const Tabla = ({ filas, tildes, onTilde }) => (
  <div className="table-responsive" style={{ maxHeight: 260 }}>
    <table className="table table-sm table-striped mb-0" style={{ fontSize: '0.8rem' }}>
      <thead><tr>
        {onTilde && <th />}<th>#</th><th>Entrada</th><th>Librador</th><th>Banco</th><th>N° cheque</th><th>Fecha cheque</th><th className="text-end">Importe</th><th>Endosado a</th>{onTilde && <th>Para revisar</th>}
      </tr></thead>
      <tbody>
        {filas.map((c) => (
          <tr key={c.numeroOriginal ?? c.numero}>
            {onTilde && <td><input type="checkbox" checked={!!tildes[c.numero]} onChange={() => onTilde(c.numero)} /></td>}
            <td>{c.numero}</td><td>{c.fechaEntrada}</td><td>{c.librador}</td><td>{c.banco}</td><td>{c.nroCheque}</td><td>{c.fechaCheque}</td>
            <td className="text-end">{plata(c.importe)}</td><td>{c.endosadoA}</td>
            {onTilde && <td className="text-danger">{c.problemas.join('; ')}</td>}
          </tr>
        ))}
      </tbody>
    </table>
  </div>
);

const ImportarChequesPlanilla = ({ existentes, onCerrar }) => {
  const [cheques, setCheques] = useState(null);
  const [error, setError] = useState('');
  const [tildes, setTildes] = useState({});
  const [guardando, setGuardando] = useState(false);
  const [listo, setListo] = useState(null);

  const resultado = useMemo(() => (cheques ? clasificar(cheques, existentes) : null), [cheques, existentes]);

  const elegirArchivo = async (e) => {
    const archivo = e.target.files?.[0];
    if (!archivo) return;
    setError(''); setCheques(null); setListo(null); setTildes({});
    try {
      const filas = filasDe(await readXlsxFile(archivo));
      const leidos = leerPlanilla(filas, { desde: fechaCorte(new Date(), 6) });
      if (!leidos.length) setError('No encontré cheques de los últimos 6 meses en ese archivo. ¿Es la planilla del Libro de Cheques?');
      else setCheques(leidos);
    } catch (err) {
      console.error(err);
      setError('No pude leer el archivo. Tiene que ser el .xlsx del Libro de Cheques.');
    }
  };

  const aCargar = resultado ? [...resultado.nuevos, ...resultado.revisar.filter((c) => tildes[c.numero])] : [];

  const cargar = async () => {
    if (!aCargar.length) return;
    setGuardando(true);
    try {
      const batch = writeBatch(db); // 61 cheques entran en un solo lote (tope de 500)
      for (const c of aCargar) {
        const { problemas, numeroOriginal, ...datos } = c;
        batch.set(doc(collection(db, 'libroCheques')), { ...datos, importadoDePlanilla: true, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      }
      await batch.commit();
      setListo(aCargar.length);
      setCheques(null);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar. No se cargó ningún cheque; probá de nuevo.');
    }
    setGuardando(false);
  };

  return (
    <div className="card mb-4 border-success">
      <div className="card-header bg-success text-white d-flex justify-content-between">
        <h6 className="mb-0">📥 Importar planilla (últimos 6 meses)</h6>
        <button type="button" className="btn btn-sm btn-light" onClick={onCerrar}>Cerrar</button>
      </div>
      <div className="card-body">
        <p className="small text-muted mb-2">Elegí el .xlsx del Libro de Cheques. Se leen solo los cheques con fecha de entrada de los últimos 6 meses y se comparan con el libro antes de guardar nada.</p>
        <input type="file" accept=".xlsx" className="form-control form-control-sm mb-3" onChange={elegirArchivo} />
        {error && <div className="alert alert-danger py-2">{error}</div>}
        {listo !== null && <div className="alert alert-success py-2">Listo: se cargaron {listo} cheques.</div>}
        {resultado && (
          <>
            <h6>Nuevos ({resultado.nuevos.length}) — se cargan</h6>
            {resultado.nuevos.length ? <Tabla filas={resultado.nuevos} /> : <p className="small text-muted">Ninguno.</p>}
            <h6 className="mt-3">A revisar ({resultado.revisar.length}) — tildá los que quieras cargar igual</h6>
            {resultado.revisar.length ? <Tabla filas={resultado.revisar} tildes={tildes} onTilde={(n) => setTildes((p) => ({ ...p, [n]: !p[n] }))} /> : <p className="small text-muted">Ninguno.</p>}
            <p className="small mt-3 mb-2">Ya cargados en el libro (no se tocan): <strong>{resultado.yaCargados.length}</strong></p>
            <button type="button" className="btn btn-success" disabled={guardando || !aCargar.length} onClick={cargar}>
              {guardando ? 'Guardando…' : `Cargar ${aCargar.length} cheques`}
            </button>
          </>
        )}
      </div>
    </div>
  );
};

export default ImportarChequesPlanilla;
