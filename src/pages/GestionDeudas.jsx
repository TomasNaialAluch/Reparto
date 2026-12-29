import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  collection, addDoc, deleteDoc, doc, onSnapshot, orderBy, query, serverTimestamp, where,
  limit, startAfter, getDocs, getAggregateFromServer, sum, count,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { formatCurrency } from '../utils/money';
import { getLocalDateString } from '../utils/date';
import { coincide, paginar } from '../utils/paginar';
import './Gestion.css';
import { useTemaGestion } from '../hooks/useTemaGestion';

const COL_PERSONAS = 'deudaPersonas';
const COL_MOVIMIENTOS = 'deudaMovimientos';
const POR_PAGINA = 12;
const MOVIMIENTOS_POR_VEZ = 30;

// suma → aumenta el saldo (nos deben más / les pagamos); resta → lo reduce (nos pagaron / les debemos más).
const TIPOS_SUMA = ['suma', 'deuda'];
const TIPOS_RESTA = ['resta', 'pago'];
const esSuma = (m) => TIPOS_SUMA.includes(m.tipo);

/** Saldo y cantidad de movimientos de UNA persona, contados por la base (no se bajan los movimientos). */
const resumenPersona = async (personaId) => {
  const por = (tipos) => getAggregateFromServer(
    query(collection(db, COL_MOVIMIENTOS), where('personaId', '==', personaId), where('tipo', 'in', tipos)),
    { total: sum('monto'), cantidad: count() },
  ).then((s) => s.data());
  const [a, b] = await Promise.all([por(TIPOS_SUMA), por(TIPOS_RESTA)]);
  return { saldo: (a.total || 0) - (b.total || 0), cantidad: (a.cantidad || 0) + (b.cantidad || 0) };
};

/** Saldo neto de todas las personas juntas. */
const resumenGeneral = async () => {
  const por = (tipos) => getAggregateFromServer(
    query(collection(db, COL_MOVIMIENTOS), where('tipo', 'in', tipos)), { total: sum('monto') },
  ).then((s) => s.data().total || 0);
  const [a, b] = await Promise.all([por(TIPOS_SUMA), por(TIPOS_RESTA)]);
  return a - b;
};

const clase = (saldo) => (saldo > 0 ? 'rojo' : saldo < 0 ? 'ambar' : 'verde');
const textoSaldo = (saldo) => (saldo > 0 ? 'Nos debe' : saldo < 0 ? 'Le debemos' : 'Saldado');

const GestionDeudas = () => {
  useTemaGestion();
  const [personas, setPersonas] = useState([]);
  const [loading, setLoading] = useState(true);
  const [personaActiva, setPersonaActiva] = useState(null);
  const [version, setVersion] = useState(0); // sube cuando se guarda o borra algo: los totales se vuelven a pedir
  const [resumenes, setResumenes] = useState({}); // personaId → { saldo, cantidad }
  const [neto, setNeto] = useState(null);

  const [showFormPersona, setShowFormPersona] = useState(false);
  const [nombreNuevo, setNombreNuevo] = useState('');
  const [guardandoPersona, setGuardandoPersona] = useState(false);

  const [showFormMov, setShowFormMov] = useState(null); // 'suma' | 'resta'
  const [formMov, setFormMov] = useState({ monto: '', fecha: getLocalDateString(), descripcion: '' });
  const [guardandoMov, setGuardandoMov] = useState(false);

  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);

  // Historial de la persona abierta: de a pocos, los más nuevos primero.
  const [movs, setMovs] = useState([]);
  const [hayMasMovs, setHayMasMovs] = useState(false);
  const [cargandoMovs, setCargandoMovs] = useState(false);
  const [cursor, setCursor] = useState(null);

  // Las personas son pocas: se leen todas. Los movimientos NO se leen por lista.
  useEffect(() => {
    const q = query(collection(db, COL_PERSONAS), orderBy('createdAt', 'asc'));
    return onSnapshot(q, (snap) => {
      setPersonas(snap.docs.map((d) => ({ id: d.id, ...d.data() })));
      setLoading(false);
    });
  }, []);

  useEffect(() => { resumenGeneral().then(setNeto).catch(() => setNeto(null)); }, [version]);

  const ordenadas = useMemo(
    () => [...personas].sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')),
    [personas],
  );
  const encontradas = useMemo(() => ordenadas.filter((p) => coincide(p.nombre, busqueda)), [ordenadas, busqueda]);
  const pag = paginar(encontradas, pagina, POR_PAGINA);
  const idsPagina = pag.items.map((p) => p.id).join('|');

  // Solo se piden los saldos de las personas que se ven en pantalla.
  useEffect(() => {
    let vigente = true;
    (idsPagina ? idsPagina.split('|') : []).forEach((id) => {
      resumenPersona(id).then((r) => { if (vigente) setResumenes((prev) => ({ ...prev, [id]: r })); }).catch(() => {});
    });
    return () => { vigente = false; };
  }, [idsPagina, version]);

  // Detalle de una persona: saldo exacto + primera tanda de movimientos.
  const cargarMovs = useCallback(async (personaId, desde) => {
    setCargandoMovs(true);
    const q = query(
      collection(db, COL_MOVIMIENTOS), where('personaId', '==', personaId), orderBy('fecha', 'desc'),
      ...(desde ? [startAfter(desde)] : []), limit(MOVIMIENTOS_POR_VEZ + 1),
    );
    const snap = await getDocs(q);
    const tanda = snap.docs.slice(0, MOVIMIENTOS_POR_VEZ);
    setHayMasMovs(snap.docs.length > MOVIMIENTOS_POR_VEZ);
    setCursor(tanda.length ? tanda[tanda.length - 1] : desde);
    setMovs((prev) => (desde ? [...prev, ...tanda.map((d) => ({ id: d.id, ...d.data() }))] : tanda.map((d) => ({ id: d.id, ...d.data() }))));
    setCargandoMovs(false);
  }, []);

  useEffect(() => {
    if (!personaActiva) return;
    setMovs([]); setCursor(null);
    cargarMovs(personaActiva.id, null).catch((e) => { console.error(e); setCargandoMovs(false); });
  }, [personaActiva, version, cargarMovs]);

  const refrescar = () => setVersion((v) => v + 1);

  const agregarPersona = async () => {
    if (!nombreNuevo.trim()) return;
    setGuardandoPersona(true);
    await addDoc(collection(db, COL_PERSONAS), { nombre: nombreNuevo.trim(), createdAt: serverTimestamp() });
    setNombreNuevo('');
    setShowFormPersona(false);
    setGuardandoPersona(false);
  };

  const eliminarPersona = async (personaId) => {
    if (!window.confirm('¿Eliminar esta persona y todos sus movimientos?')) return;
    const snap = await getDocs(query(collection(db, COL_MOVIMIENTOS), where('personaId', '==', personaId)));
    await Promise.all(snap.docs.map((d) => deleteDoc(doc(db, COL_MOVIMIENTOS, d.id))));
    await deleteDoc(doc(db, COL_PERSONAS, personaId));
    setPersonaActiva(null);
    refrescar();
  };

  const agregarMovimiento = async () => {
    if (!formMov.monto || !personaActiva) return;
    setGuardandoMov(true);
    await addDoc(collection(db, COL_MOVIMIENTOS), {
      personaId: personaActiva.id,
      tipo: showFormMov, // 'suma' | 'resta'
      monto: parseFloat(formMov.monto) || 0,
      fecha: formMov.fecha,
      descripcion: formMov.descripcion,
      createdAt: serverTimestamp(),
    });
    setFormMov({ monto: '', fecha: getLocalDateString(), descripcion: '' });
    setShowFormMov(null);
    setGuardandoMov(false);
    refrescar();
  };

  const eliminarMovimiento = async (movId) => {
    if (!window.confirm('¿Eliminar este movimiento?')) return;
    await deleteDoc(doc(db, COL_MOVIMIENTOS, movId));
    refrescar();
  };

  // ── DETALLE ────────────────────────────────────────────────────────────────
  if (personaActiva) {
    const r = resumenes[personaActiva.id];
    const saldo = r?.saldo ?? null;
    // Saldo después de cada movimiento, de atrás para adelante: arranca en el saldo total y resta lo más nuevo.
    let restante = saldo ?? 0;
    const filas = movs.map((m) => {
      const fila = { m, acum: restante };
      restante -= esSuma(m) ? m.monto : -m.monto;
      return fila;
    });

    return (
      <div className="gx-page" style={{ maxWidth: 1000 }}>
        <div className="gx-cabecera">
          <div>
            <button type="button" className="gx-boton ghost chico" onClick={() => { setPersonaActiva(null); setShowFormMov(null); }}>‹ Volver</button>
            <h1 className="gx-h1" style={{ marginTop: 10 }}>{personaActiva.nombre}</h1>
          </div>
          {saldo != null && <span className={`gx-tag ${saldo === 0 ? 'ok' : saldo > 0 ? 'error' : 'aviso'}`}>{textoSaldo(saldo)}</span>}
        </div>

        <div className="gx-kpis">
          <div className={`gx-kpi ${saldo == null ? '' : saldo === 0 ? 'verde' : saldo > 0 ? 'rojo' : ''}`}>
            <b className="gx-mono">{saldo == null ? '…' : saldo === 0 ? 'Saldado' : formatCurrency(Math.abs(saldo))}</b>
            <span>{saldo == null || saldo === 0 ? 'Saldo' : saldo > 0 ? 'Nos debe' : 'Le debemos'}</span>
          </div>
          <div className="gx-kpi"><b className="gx-mono">{r ? r.cantidad.toLocaleString('es-AR') : '…'}</b><span>Movimientos</span></div>
        </div>

        <div className="gx-acciones" style={{ marginBottom: 10 }}>
          <button type="button" className={`gx-boton ${showFormMov === 'suma' ? '' : 'ghost'}`} style={{ flex: 1 }} onClick={() => setShowFormMov(showFormMov === 'suma' ? null : 'suma')}>+ Suma al saldo</button>
          <button type="button" className={`gx-boton ${showFormMov === 'resta' ? '' : 'ghost'}`} style={{ flex: 1 }} onClick={() => setShowFormMov(showFormMov === 'resta' ? null : 'resta')}>− Resta del saldo</button>
        </div>

        {!showFormMov && (
          <div className="gx-sub" style={{ marginBottom: 12 }}>
            <b>Suma:</b> me deben algo nuevo / le pagué algo a ellos. <b>Resta:</b> me pagaron / les debo algo nuevo.
          </div>
        )}

        {showFormMov && (
          <div className="gx-card acento">
            <h2 className="gx-card-titulo">{showFormMov === 'suma' ? 'Suma al saldo' : 'Resta del saldo'}</h2>
            <div className="gx-form">
              <label className="gx-campo"><span className="gx-label">Monto</span>
                <input type="number" className="gx-input" placeholder="0" inputMode="decimal" value={formMov.monto} onChange={(e) => setFormMov((p) => ({ ...p, monto: e.target.value }))} min="0" autoFocus />
              </label>
              <label className="gx-campo"><span className="gx-label">Fecha</span>
                <input type="date" className="gx-input" value={formMov.fecha} onChange={(e) => setFormMov((p) => ({ ...p, fecha: e.target.value }))} />
              </label>
              <label className="gx-campo ancho"><span className="gx-label">Descripción (opcional)</span>
                <input type="text" className="gx-input" placeholder="Ej: Pago parcial, Mercadería, Préstamo…" value={formMov.descripcion}
                  onChange={(e) => setFormMov((p) => ({ ...p, descripcion: e.target.value }))}
                  onKeyDown={(e) => e.key === 'Enter' && formMov.monto && agregarMovimiento()} />
              </label>
            </div>
            <div className="gx-acciones" style={{ marginTop: 12 }}>
              <button type="button" className="gx-boton" onClick={agregarMovimiento} disabled={guardandoMov || !formMov.monto}>{guardandoMov ? 'Guardando…' : 'Guardar'}</button>
              <button type="button" className="gx-boton ghost" onClick={() => setShowFormMov(null)}>Cancelar</button>
            </div>
          </div>
        )}

        <div className="gx-grupo">Historial</div>
        {movs.length === 0 ? (
          <div className="gx-vacio">{cargandoMovs ? 'Cargando…' : <><b>Sin movimientos todavía</b>Usá “Suma” o “Resta” para cargar el primero.</>}</div>
        ) : (
          <>
          <div className="gx-solo-celular gx-lista">
            {filas.map(({ m, acum }) => (
              <div key={m.id} className={`gx-fila ${esSuma(m) ? 'rojo' : 'verde'}`}>
                <div className="gx-fila-top">
                  <span className="gx-fila-nombre">{m.descripcion || (esSuma(m) ? 'Suma' : 'Resta')}</span>
                  <span className={`gx-fila-monto gx-mono ${esSuma(m) ? 'gx-rojo' : 'gx-verde'}`}>{esSuma(m) ? '+' : '−'}{formatCurrency(m.monto)}</span>
                </div>
                <div className="gx-fila-meta">
                  <span className="gx-mono">{m.fecha}</span>
                  <span><b>Saldo</b><span className="gx-mono">{formatCurrency(Math.abs(acum))}</span> {acum > 0 ? 'nos debe' : acum < 0 ? 'le debemos' : ''}</span>
                  <button type="button" className="gx-icono peligro" style={{ marginLeft: 'auto', width: 30, height: 30 }} onClick={() => eliminarMovimiento(m.id)} aria-label="Eliminar movimiento">×</button>
                </div>
              </div>
            ))}
          </div>
          <div className="gx-solo-escritorio gx-tabla-scroll">
            <table className="gx-tabla">
              <thead><tr><th>Fecha</th><th>Descripción</th><th className="num">Monto</th><th className="num">Saldo después</th><th /></tr></thead>
              <tbody>
                {filas.map(({ m, acum }) => (
                  <tr key={m.id}>
                    <td className="gx-mono">{m.fecha}</td>
                    <td><b>{m.descripcion || (esSuma(m) ? 'Suma' : 'Resta')}</b></td>
                    <td className={`num gx-mono ${esSuma(m) ? 'gx-rojo' : 'gx-verde'}`}><b>{esSuma(m) ? '+' : '−'}{formatCurrency(m.monto)}</b></td>
                    <td className="num gx-mono">{formatCurrency(Math.abs(acum))} <span className="gx-muted">{acum > 0 ? 'nos debe' : acum < 0 ? 'le debemos' : ''}</span></td>
                    <td><button type="button" className="gx-icono peligro" onClick={() => eliminarMovimiento(m.id)} aria-label="Eliminar movimiento">×</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          </>
        )}
        <div className="gx-pie-lista">
          {r && <span>Mostrando {movs.length.toLocaleString('es-AR')} de {r.cantidad.toLocaleString('es-AR')} movimientos</span>}
          {hayMasMovs && (
            <button type="button" className="gx-chip" disabled={cargandoMovs} onClick={() => cargarMovs(personaActiva.id, cursor)}>
              {cargandoMovs ? 'Cargando…' : `Ver ${MOVIMIENTOS_POR_VEZ} anteriores`}
            </button>
          )}
        </div>

        <div style={{ marginTop: 24, textAlign: 'center' }}>
          <button type="button" className="gx-boton peligro chico" onClick={() => eliminarPersona(personaActiva.id)}>Eliminar a {personaActiva.nombre}</button>
        </div>
      </div>
    );
  }

  // ── LISTA DE PERSONAS ──────────────────────────────────────────────────────
  return (
    <div className="gx-page">
      <div className="gx-cabecera">
        <div>
          <div className="gx-eyebrow">Deudas</div>
          <h1 className="gx-h1">Gestión de deudas</h1>
        </div>
        <button type="button" className="gx-boton" onClick={() => setShowFormPersona(true)}>+ Agregar persona</button>
      </div>

      <div className="gx-kpis">
        <div className="gx-kpi"><b className="gx-mono">{personas.length.toLocaleString('es-AR')}</b><span>Personas registradas</span></div>
        <div className={`gx-kpi ${neto > 0 ? 'rojo' : ''}`}>
          <b className="gx-mono">{neto == null ? '…' : formatCurrency(Math.abs(neto))}</b>
          <span>{neto == null || neto === 0 ? 'Saldo neto de todos' : neto > 0 ? 'Nos deben en total (neto)' : 'Les debemos en total (neto)'}</span>
        </div>
      </div>

      {showFormPersona && (
        <div className="gx-card acento">
          <h2 className="gx-card-titulo">Nueva persona</h2>
          <label className="gx-campo"><span className="gx-label">Nombre</span>
            <input type="text" className="gx-input" placeholder="Ej: Juan" value={nombreNuevo} onChange={(e) => setNombreNuevo(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && agregarPersona()} autoFocus />
          </label>
          <div className="gx-sub" style={{ margin: '6px 0 10px' }}>Si nos debe o le debemos se ve solo, según los movimientos.</div>
          <div className="gx-acciones">
            <button type="button" className="gx-boton" onClick={agregarPersona} disabled={guardandoPersona || !nombreNuevo.trim()}>{guardandoPersona ? 'Guardando…' : 'Agregar'}</button>
            <button type="button" className="gx-boton ghost" onClick={() => { setShowFormPersona(false); setNombreNuevo(''); }}>Cancelar</button>
          </div>
        </div>
      )}

      <div className="gx-filtros">
        <input type="search" className="gx-input gx-buscar" placeholder="Buscar persona" aria-label="Buscar persona" value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }} />
      </div>

      {loading ? (
        <div className="gx-vacio">Cargando…</div>
      ) : pag.total === 0 ? (
        <div className="gx-vacio"><b>{personas.length === 0 ? 'No hay personas registradas' : 'No hay resultados'}</b>{personas.length === 0 ? 'Agregá la primera con “Agregar persona”.' : 'Probá con otro nombre.'}</div>
      ) : (
        <>
          <div className="gx-grilla">
            {pag.items.map((p) => {
              const r = resumenes[p.id];
              return (
                <div key={p.id} className={`gx-fila click ${r ? clase(r.saldo) : ''}`} onClick={() => setPersonaActiva(p)} role="button" tabIndex={0}
                  onKeyDown={(e) => { if (e.key === 'Enter') setPersonaActiva(p); }}>
                  <div className="gx-fila-top">
                    <span className="gx-fila-nombre">{p.nombre}</span>
                    {r && <span className={`gx-tag ${r.saldo === 0 ? 'ok' : r.saldo > 0 ? 'error' : 'aviso'}`}>{textoSaldo(r.saldo)}</span>}
                  </div>
                  <div className="gx-fila-monto gx-mono">{r ? (r.saldo === 0 ? '—' : formatCurrency(Math.abs(r.saldo))) : '…'}</div>
                  <div className="gx-fila-meta">{r ? `${r.cantidad.toLocaleString('es-AR')} movimiento${r.cantidad === 1 ? '' : 's'}` : ''}</div>
                </div>
              );
            })}
          </div>
          <div className="gx-pie-lista">
            <span>{pag.desde}–{pag.hasta} de {pag.total.toLocaleString('es-AR')} personas</span>
            {pag.paginas > 1 && (
              <div className="gx-acciones" style={{ alignItems: 'center' }}>
                <button type="button" className="gx-chip" disabled={pag.pagina <= 1} onClick={() => setPagina(pag.pagina - 1)}>‹ Anterior</button>
                <span>Página {pag.pagina} de {pag.paginas}</span>
                <button type="button" className="gx-chip" disabled={pag.pagina >= pag.paginas} onClick={() => setPagina(pag.pagina + 1)}>Siguiente ›</button>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
};

export default GestionDeudas;
