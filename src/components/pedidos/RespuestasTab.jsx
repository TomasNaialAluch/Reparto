// Respuestas: lo que contestan los clientes. Es una bandeja de entrada pensada para mucho volumen:
// filas finas, buscador, páginas, selección de varias a la vez y un panel para corregir una por una.
// La app ordena sola lo que parece un pedido y lo que es charla ("hola", "gracias"); las decisiones las toma una persona.
// Las anota el bot cuando un cliente contesta.
import { useMemo, useState } from 'react';
import { ORIGEN_HISTORIAL_MENSAJES, esRespuestaResuelta } from '../../utils/respuestasHistorial';
import { clasificarRespuesta } from '../../utils/clasificarRespuesta';
import { filtrarPorTexto, paginar } from '../../utils/paginar';
import { parsearRenglones } from '../../utils/whatsapp';
import { useHistorialPaginado } from '../../hooks/useHistorialPaginado';
import { ETIQUETAS, input } from './estilos';
import { COLORES } from './colores';
import { Buscador, FiltroChips, Paginador, Selector } from './ListaControles';

const POR_PAGINA = 25;

const cuando = (iso) => {
  const f = new Date(iso);
  if (Number.isNaN(f.getTime())) return '';
  const hora = f.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' });
  return f.toDateString() === new Date().toDateString() ? hora : `${f.toLocaleDateString('es-AR', { day: '2-digit', month: '2-digit' })} ${hora}`;
};

const PERIODOS = [
  { clave: '7', texto: 'Últimos 7 días' },
  { clave: '30', texto: 'Últimos 30 días' },
  { clave: '90', texto: 'Últimos 90 días' },
  { clave: '0', texto: 'Todo el historial' },
];

const textoDe = (m) => `${m.cliente || ''} ${m.texto || ''}`;

/** Panel para leer, corregir y pasar a pedido UNA respuesta. */
const Detalle = ({ mensaje, onPasar, onDescartar, onSiguiente }) => {
  const [texto, setTexto] = useState(mensaje.texto || '');
  const [trabajando, setTrabajando] = useState(false);
  const [error, setError] = useState('');
  const renglones = parsearRenglones(texto);

  const pasar = async () => {
    if (renglones.length === 0) { setError('No hay nada para pasar a pedido.'); return; }
    setTrabajando(true);
    setError('');
    try {
      await onPasar(mensaje, renglones);
      onSiguiente();
    } catch (err) {
      console.error(err);
      setError('No se pudo crear el pedido.');
      setTrabajando(false);
    }
  };

  const descartar = async () => {
    setTrabajando(true);
    try { await onDescartar([mensaje.id]); onSiguiente(); } catch (err) { console.error(err); setError('No se pudo descartar.'); setTrabajando(false); }
  };

  return (
    <div className="pedidos-card" style={{ borderLeft: '4px solid #b7892b' }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <div style={{ fontWeight: 800, color: COLORES.texto, flex: 1, wordBreak: 'break-word' }}>{mensaje.cliente || 'Sin identificar'}</div>
        <span className="pedidos-mono" style={{ fontSize: '0.78rem', color: COLORES.muted }}>{cuando(mensaje.creada)}</span>
      </div>
      <div style={{ fontSize: '0.78rem', color: COLORES.muted, margin: '6px 0 4px' }}>
        Un renglón por línea (o separados con “;”). Corregí lo que haga falta antes de pasarlo.
      </div>
      <textarea
        rows={Math.min(10, Math.max(3, texto.split('\n').length + 1))}
        style={{ ...input, borderRadius: 4, width: '100%', resize: 'vertical' }}
        value={texto}
        onChange={(e) => setTexto(e.target.value)}
      />
      {error && <div style={{ color: '#991b1b', fontSize: '0.85rem', fontWeight: 600, marginTop: 4 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
        <button type="button" className="pedidos-boton" disabled={trabajando} onClick={pasar}>
          Pasar a pedido de hoy ({renglones.length})
        </button>
        <button type="button" className="pedidos-chip" disabled={trabajando} onClick={descartar}>Descartar</button>
      </div>
    </div>
  );
};

const Fila = ({ mensaje, tildada, activa, onTildar, onAbrir }) => {
  const primera = String(mensaje.texto || '').split('\n').filter(Boolean).join(' · ');
  const n = parsearRenglones(mensaje.texto).length;
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onAbrir}
      onKeyDown={(e) => { if (e.key === 'Enter') onAbrir(); }}
      style={{
        display: 'grid', gridTemplateColumns: 'auto minmax(90px, 170px) minmax(0, 1fr) auto', gap: 10, alignItems: 'center',
        padding: '7px 10px', borderBottom: `1px solid ${COLORES.divisor}`, cursor: 'pointer',
        background: activa ? '#f6ecd6' : '#fff', borderLeft: `3px solid ${activa ? '#b7892b' : 'transparent'}`,
      }}
    >
      <input
        type="checkbox"
        checked={tildada}
        onClick={(e) => e.stopPropagation()}
        onChange={onTildar}
        aria-label={`Elegir la respuesta de ${mensaje.cliente || 'un cliente'}`}
      />
      <span style={{ fontWeight: 700, color: COLORES.texto, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {mensaje.cliente || 'Sin identificar'}
      </span>
      <span style={{ color: '#495057', fontSize: '0.88rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
        {primera || '(vacío)'}
        {n > 1 && <span style={{ ...ETIQUETAS.neutra, marginLeft: 8 }}>{n} renglones</span>}
      </span>
      <span className="pedidos-mono" style={{ fontSize: '0.74rem', color: COLORES.muted, whiteSpace: 'nowrap' }}>{cuando(mensaje.creada)}</span>
    </div>
  );
};

/** Lo ya revisado: un historial que puede ser enorme, se baja de a lotes y solo si se abre. */
const Revisadas = () => {
  const [abierto, setAbierto] = useState(false);
  const [periodo, setPeriodo] = useState('7');
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const historial = useHistorialPaginado({
    coleccion: ORIGEN_HISTORIAL_MENSAJES, activo: abierto, dias: Number(periodo) || null, acepta: esRespuestaResuelta,
  });
  const filtradas = useMemo(() => filtrarPorTexto(historial.items, busqueda, textoDe), [historial.items, busqueda]);
  const pag = paginar(filtradas, pagina, POR_PAGINA);

  return (
    <div style={{ marginTop: 18 }}>
      <button
        type="button"
        onClick={() => setAbierto((v) => !v)}
        style={{ border: 'none', background: 'none', color: COLORES.muted, fontSize: '0.85rem', fontWeight: 600, padding: '6px 0', minHeight: 32 }}
      >
        {abierto ? '▾' : '▸'} Ya revisadas (historial)
      </button>
      {abierto && (
        <div style={{ marginTop: 6 }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
            <Buscador valor={busqueda} onCambiar={(t) => { setBusqueda(t); setPagina(1); }} placeholder="Buscar por cliente o texto" />
            <Selector etiqueta="Período" opciones={PERIODOS} valor={periodo} onCambiar={(v) => { setPeriodo(v); setPagina(1); }} />
          </div>
          {historial.error && <div style={{ color: '#8b1c26', fontSize: '0.85rem' }}>No se pudo cargar: {historial.error}</div>}
          <div className="pedidos-card" style={{ padding: 0 }}>
            {pag.items.map((m) => (
              <div key={m.id} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 10px', borderBottom: `1px solid ${COLORES.divisor}`, opacity: 0.8 }}>
                <span style={{ fontWeight: 700, minWidth: 110, maxWidth: 170, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{m.cliente}</span>
                <span style={{ flex: 1, minWidth: 0, color: '#495057', fontSize: '0.86rem', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {String(m.texto || '').replace(/\n/g, ' · ')}
                </span>
                <span className="pedidos-mono" style={{ fontSize: '0.74rem', color: COLORES.muted }}>{cuando(m.creada)}</span>
                <span style={m.estado === 'procesado' ? ETIQUETAS.ok : ETIQUETAS.neutra}>{m.estado === 'procesado' ? 'pasó a pedido' : 'descartada'}</span>
              </div>
            ))}
            {!historial.cargando && pag.total === 0 && (
              <div style={{ padding: 12, color: COLORES.muted, fontSize: '0.85rem' }}>
                {historial.items.length ? 'Nada coincide con la búsqueda en lo cargado.' : 'No hay respuestas revisadas en este período.'}
              </div>
            )}
          </div>
          <Paginador datos={pag} onPagina={setPagina} singular="respuesta" plural="respuestas" />
          <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10, fontSize: '0.82rem', color: COLORES.muted }}>
            {historial.cargando && <span>Cargando…</span>}
            {!historial.cargando && historial.hayMas && (
              <button type="button" className="pedidos-chip" onClick={historial.cargarMas}>
                Cargar más antiguas{busqueda.trim() ? ' y seguir buscando' : ''}
              </button>
            )}
            {!historial.cargando && !historial.hayMas && historial.items.length > 0 && <span>Esto es todo el período.</span>}
          </div>
        </div>
      )}
    </div>
  );
};

const RespuestasTab = ({ nuevos, totalNuevos, onPasarAPedido, onDescartarVarios }) => {
  const [grupo, setGrupo] = useState('pedido'); // 'pedido' | 'charla'
  const [busqueda, setBusqueda] = useState('');
  const [pagina, setPagina] = useState(1);
  const [tildadas, setTildadas] = useState(() => new Set());
  const [abiertaId, setAbiertaId] = useState(null);
  const [avance, setAvance] = useState(null); // { hechas, total } mientras se pasan varias
  const [fallos, setFallos] = useState(0);

  // Cada respuesta se clasifica una sola vez.
  const clasificadas = useMemo(() => nuevos.map((m) => ({ m, grupo: clasificarRespuesta(m.texto) })), [nuevos]);
  const cantidad = useMemo(() => ({
    pedido: clasificadas.filter((c) => c.grupo === 'pedido').length,
    charla: clasificadas.filter((c) => c.grupo === 'charla').length,
  }), [clasificadas]);

  const lista = useMemo(
    () => filtrarPorTexto(clasificadas.filter((c) => c.grupo === grupo).map((c) => c.m), busqueda, textoDe),
    [clasificadas, grupo, busqueda]
  );
  const pag = paginar(lista, pagina, POR_PAGINA);
  const abierta = lista.find((m) => m.id === abiertaId) || null;
  const tildadasVisibles = lista.filter((m) => tildadas.has(m.id));
  const paginaTildada = pag.items.length > 0 && pag.items.every((m) => tildadas.has(m.id));

  const alternar = (id) => setTildadas((prev) => { const s = new Set(prev); if (s.has(id)) s.delete(id); else s.add(id); return s; });
  const tildarPagina = () => setTildadas((prev) => {
    const s = new Set(prev);
    pag.items.forEach((m) => (paginaTildada ? s.delete(m.id) : s.add(m.id)));
    return s;
  });
  const cambiar = (fn) => (v) => { fn(v); setPagina(1); setTildadas(new Set()); setAbiertaId(null); };

  // Después de resolver una, se abre la que sigue en la lista.
  const irAlSiguiente = (id) => {
    const i = lista.findIndex((m) => m.id === id);
    setAbiertaId(lista[i + 1]?.id || lista[i - 1]?.id || null);
    setTildadas((prev) => { const s = new Set(prev); s.delete(id); return s; });
  };

  const descartarTildadas = async () => {
    const ids = tildadasVisibles.map((m) => m.id);
    await onDescartarVarios(ids);
    setTildadas(new Set());
    setAbiertaId(null);
  };

  // Se pasan de a una, tal cual vinieron, para poder mostrar el avance y no perder las que fallen.
  const pasarTildadas = async () => {
    const elegidas = tildadasVisibles;
    setFallos(0);
    setAvance({ hechas: 0, total: elegidas.length });
    let malas = 0;
    for (let i = 0; i < elegidas.length; i += 1) {
      try {
        await onPasarAPedido(elegidas[i], parsearRenglones(elegidas[i].texto));
        setTildadas((prev) => { const s = new Set(prev); s.delete(elegidas[i].id); return s; });
      } catch (err) {
        console.error(err);
        malas += 1;
      }
      setAvance({ hechas: i + 1, total: elegidas.length });
    }
    setFallos(malas);
    setAvance(null);
    setAbiertaId(null);
  };

  const ocupado = Boolean(avance);

  return (
    <div>
      <div style={{ fontWeight: 800, color: COLORES.texto, marginBottom: 8 }}>
        Para revisar {totalNuevos > 0 && <span style={ETIQUETAS.aviso}>{totalNuevos.toLocaleString('es-AR')}</span>}
      </div>
      {totalNuevos > nuevos.length && (
        <div style={{ fontSize: '0.82rem', color: COLORES.muted, marginBottom: 8 }}>
          Hay {totalNuevos.toLocaleString('es-AR')} sin revisar; acá se muestran {nuevos.length.toLocaleString('es-AR')}. A medida que resuelvas, aparecen las que siguen.
        </div>
      )}

      {totalNuevos === 0 ? (
        <div style={{ color: COLORES.muted }}>No hay respuestas nuevas.</div>
      ) : (
        <>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10, alignItems: 'center' }}>
            <Buscador valor={busqueda} onCambiar={cambiar(setBusqueda)} placeholder="Buscar por cliente o texto" />
            <FiltroChips
              opciones={[
                { clave: 'pedido', texto: 'Parecen pedidos', cantidad: cantidad.pedido },
                { clave: 'charla', texto: 'Otros (saludos, charla)', cantidad: cantidad.charla },
              ]}
              valor={grupo}
              onCambiar={cambiar(setGrupo)}
            />
          </div>

          {(tildadasVisibles.length > 0 || avance) && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', background: '#f6ecd6', border: '1px solid #b7892b', borderRadius: 4, padding: '8px 10px', marginBottom: 8 }}>
              <strong style={{ fontSize: '0.88rem' }}>
                {avance ? `Pasando ${avance.hechas} de ${avance.total}…` : `${tildadasVisibles.length} elegidas`}
              </strong>
              <button type="button" className="pedidos-boton" disabled={ocupado} onClick={pasarTildadas}>Pasar a pedido de hoy</button>
              <button type="button" className="pedidos-chip" disabled={ocupado} onClick={descartarTildadas}>Descartar</button>
              <button type="button" className="pedidos-chip" disabled={ocupado} onClick={() => setTildadas(new Set())}>Soltar selección</button>
            </div>
          )}
          {fallos > 0 && <div style={{ color: '#991b1b', fontSize: '0.85rem', fontWeight: 600, marginBottom: 8 }}>No se pudieron pasar {fallos}; siguen en la lista.</div>}

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'flex-start' }}>
            <div style={{ flex: '2 1 420px', minWidth: 0 }}>
              <div className="pedidos-card" style={{ padding: 0 }}>
                <label style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '7px 10px', borderBottom: `1px solid ${COLORES.borde}`, background: COLORES.gris, fontSize: '0.8rem', color: COLORES.muted }}>
                  <input type="checkbox" checked={paginaTildada} onChange={tildarPagina} />
                  Elegir las {pag.items.length} de esta página
                </label>
                {pag.items.map((m) => (
                  <Fila
                    key={m.id}
                    mensaje={m}
                    tildada={tildadas.has(m.id)}
                    activa={m.id === abiertaId}
                    onTildar={() => alternar(m.id)}
                    onAbrir={() => setAbiertaId(m.id)}
                  />
                ))}
                {pag.total === 0 && <div style={{ padding: 12, color: COLORES.muted, fontSize: '0.88rem' }}>No hay nada en esta lista.</div>}
              </div>
              <Paginador datos={pag} onPagina={setPagina} singular="respuesta" plural="respuestas" />
            </div>

            <div style={{ flex: '1 1 320px', minWidth: 0, position: 'sticky', top: 8 }}>
              {abierta ? (
                <Detalle
                  key={abierta.id}
                  mensaje={abierta}
                  onPasar={onPasarAPedido}
                  onDescartar={onDescartarVarios}
                  onSiguiente={() => irAlSiguiente(abierta.id)}
                />
              ) : (
                <div className="pedidos-card" style={{ color: COLORES.muted, fontSize: '0.88rem' }}>
                  Tocá una respuesta para leerla, corregirla y pasarla a pedido. O elegí varias con la casilla y pasalas o descartalas juntas.
                </div>
              )}
            </div>
          </div>
        </>
      )}

      <Revisadas />
    </div>
  );
};

export default RespuestasTab;
