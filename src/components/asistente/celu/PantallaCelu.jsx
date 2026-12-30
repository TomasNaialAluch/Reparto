import React, { useCallback, useEffect, useRef, useState } from 'react';
import TarjetaAccionApp from '../TarjetaAccionApp';
import { TextoRico } from '../cajas';
import QueHacerConComprobante from './QueHacerConComprobante';
import useDictado from './useDictado';
import { boletaIdDeAccion, sumarDictado } from './comprobanteCelu';
import { armarPedido, LIBRE, OTRAS, PRINCIPALES } from './tareas';
import { CLAVE_CHARLA } from './charlaGuardada';
import '../asistente.css';
import './celu.css';

// Está pensada para gente grande que no usa mucho el celular: letra y botones grandes, una cosa por vez,
// y botones con palabras en vez de dibujos. Lo complejo queda para la compu.

const cargar = () => {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_CHARLA));
    if (Array.isArray(g)) return g;
  } catch { /* sin historial */ }
  return [];
};

const mensajeDeError = (err) => {
  const code = err?.code || '';
  if (code.includes('not-found') || code.includes('unavailable')) return 'El asistente no está disponible en este momento. Probá de nuevo en un rato.';
  if (code.includes('unauthenticated')) return 'Tenés que volver a entrar con tu cuenta.';
  if (code.includes('deadline-exceeded')) return 'Tardé demasiado en contestar. Probá de nuevo.';
  return err?.message || 'Algo salió mal. Probá de nuevo.';
};

const IconMic = () => (
  <svg viewBox="0 0 24 24" width="32" height="32" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H9.5a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2H13v-2.59A6 6 0 0 0 18 11.5Z" /></svg>
);

const esPendiente = (a) => a.tipo === 'app' && ['pendiente', 'trabajando', 'error'].includes(a.estado);

/**
 * Asistente para el celular: pantalla completa, sin menús.
 * Es la misma lógica y las mismas tarjetas que el asistente de la compu; cambia solo cómo se maneja.
 * `chat({ mensajes, pantalla })` devuelve { texto, acciones }.
 */
const PantallaCelu = ({ chat, alSalir }) => {
  const [mensajes, setMensajes] = useState(cargar);
  const [texto, setTexto] = useState('');
  const [tarea, setTarea] = useState(null); // lo que se eligió en el inicio, hasta que se manda
  const [masCosas, setMasCosas] = useState(false);
  const [escribiendo, setEscribiendo] = useState(false);
  const [cambiando, setCambiando] = useState(false); // hay una tarjeta para confirmar y se tocó "Cambiar algo"
  const [preguntaSalir, setPreguntaSalir] = useState(false); // hay algo sin confirmar y se tocó "Volver al inicio"
  const [pensando, setPensando] = useState(false);
  const [faltaVer, setFaltaVer] = useState(false);
  const finRef = useRef(null);
  const ultimoRef = useRef(null);
  const listaRef = useRef(null);
  const ultimoToque = useRef(0);

  // Lo dictado queda escrito en la caja: la persona lo lee, lo corrige si hace falta y lo manda.
  const dictado = useDictado({ alTerminar: (t) => setTexto((antes) => sumarDictado(antes, t)) });

  const acciones = mensajes.flatMap((m) => m.acciones || []);
  const guardando = acciones.some((a) => a.estado === 'trabajando');
  const hayPendiente = acciones.some(esPendiente);
  // Lo último que se pidió ya quedó hecho: abajo se ofrece terminar, sin competir con las opciones del comprobante.
  const hecho = !hayPendiente && (mensajes.at(-1)?.acciones || []).some((a) => a.tipo === 'app' && a.estado === 'ejecutada');
  // Sin elegir ningún botón también se puede pedir cualquier cosa: al hablar o escribir, el inicio deja lugar a eso.
  const pidiendo = !mensajes.length && (tarea || (dictado.escuchando || escribiendo || texto ? LIBRE : null));
  const enInicio = !mensajes.length && !pidiendo;

  useEffect(() => {
    try {
      // Las acciones sin confirmar no se guardan: no tendrían sentido tras recargar.
      const limpio = mensajes.slice(-40).map((m) => ({ ...m, acciones: (m.acciones || []).filter((a) => a.tipo !== 'app' || a.estado === 'ejecutada' || a.estado === 'cancelada').map(({ reciente: _r, ...a }) => a) }));
      localStorage.setItem(CLAVE_CHARLA, JSON.stringify(limpio));
    } catch { /* ignorar */ }
  }, [mensajes]);

  // Al llegar una tarjeta se muestra desde arriba, para leer cliente, kilos y precios antes de llegar a Confirmar.
  useEffect(() => {
    const tarjeta = pensando ? null : ultimoRef.current?.querySelector('.as-tarjeta');
    if (!tarjeta) {
      finRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
      return undefined;
    }
    // La tarjeta crece cuando termina de leer los datos: se acomoda de nuevo, salvo que la persona ya haya tocado la pantalla.
    const ro = new ResizeObserver(() => tarjeta.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    const soltar = () => ro.disconnect();
    ro.observe(tarjeta);
    window.addEventListener('pointerdown', soltar, { once: true });
    return () => { soltar(); window.removeEventListener('pointerdown', soltar); };
  }, [mensajes.length, pensando]);

  // Si queda algo más abajo, un botón lo dice: no todos se dan cuenta de que hay que deslizar.
  useEffect(() => {
    const el = listaRef.current;
    if (!el) return undefined;
    const medir = () => setFaltaVer(el.scrollHeight - el.scrollTop - el.clientHeight > 60);
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    [...el.children].forEach((c) => ro.observe(c));
    el.addEventListener('scroll', medir, { passive: true });
    return () => { ro.disconnect(); el.removeEventListener('scroll', medir); };
  }, [mensajes.length, pensando]);

  const enviar = useCallback(async (contenido) => {
    const t = String(contenido || '').trim();
    if (!t || pensando) return;
    const historial = [...mensajes, { id: `u${Date.now()}`, rol: 'user', texto: t, acciones: [] }];
    setMensajes(historial);
    setTexto('');
    setTarea(null);
    setMasCosas(false);
    setEscribiendo(false);
    setCambiando(false);
    setPensando(true);
    try {
      const payload = historial.filter((m) => !m.error).map((m) => ({ rol: m.rol, texto: m.texto }));
      const data = await chat({ mensajes: payload, pantalla: '/celu' });
      const nuevas = (data.acciones || []).map((a) => (a.tipo === 'app' ? { ...a, estado: 'pendiente' } : a));
      // Una boleta nueva corregida reemplaza a la anterior que seguía sin confirmar.
      const reemplaza = nuevas.some((a) => a.kind === 'boleta_nueva');
      const soltar = (m) => (reemplaza ? { ...m, acciones: (m.acciones || []).map((a) => (a.kind === 'boleta_nueva' && (a.estado === 'pendiente' || a.estado === 'error') ? { ...a, estado: 'cancelada' } : a)) } : m);
      setMensajes((prev) => [...prev.map(soltar), { id: `m${Date.now()}`, rol: 'model', texto: data.texto, acciones: nuevas }]);
    } catch (err) {
      setMensajes((prev) => [...prev, { id: `e${Date.now()}`, rol: 'model', texto: mensajeDeError(err), acciones: [], error: true }]);
    } finally {
      setPensando(false);
    }
  }, [pensando, mensajes, chat]);

  const actualizarAccion = (id, cambios) =>
    setMensajes((prev) => prev.map((m) => ({ ...m, acciones: (m.acciones || []).map((a) => (a.id === id ? { ...a, ...cambios, ...(cambios.estado === 'ejecutada' ? { reciente: true } : {}) } : a)) })));

  const irAlInicio = () => {
    dictado.descartar();
    setMensajes([]); setTexto(''); setTarea(null); setMasCosas(false); setEscribiendo(false); setCambiando(false); setPreguntaSalir(false);
  };
  const elegir = (t) => (t.directo ? enviar(t.pedido) : setTarea(t));

  const conCaja = escribiendo || !!texto || !dictado.disponible;
  // Con una tarjeta para confirmar, lo importante es la tarjeta: abajo queda un solo botón.
  const soloCambiar = hayPendiente && !cambiando && !texto && !dictado.escuchando;

  // Hay quien toca dos veces seguidas: el segundo toque no cuenta, porque caería en un botón que recién aparece.
  const sinDobleToque = (e) => {
    if (!e.target.closest('button, a')) return;
    const ahora = Date.now();
    if (ahora - ultimoToque.current < 600) { e.preventDefault(); e.stopPropagation(); return; }
    ultimoToque.current = ahora;
  };

  return (
    <div className="celu" onClickCapture={sinDobleToque}>
      <header className="celu__cab">
        <strong className="celu__titulo">La Trinidad</strong>
        {(!enInicio || masCosas) && (
          <button type="button" className="celu__inicio" disabled={pensando || guardando} onClick={() => (hayPendiente ? setPreguntaSalir(true) : irAlInicio())}>Volver al inicio</button>
        )}
      </header>

      {enInicio && (
        <main className="celu__pantalla">
          <h1 className="celu__pregunta">{masCosas ? 'Más cosas' : '¿Qué querés hacer?'}</h1>
          <div className="celu__opciones">
            {(masCosas ? OTRAS : PRINCIPALES).map((t) => (
              <button key={t.id} type="button" className="celu__opcion" onClick={() => elegir(t)}>{t.titulo}</button>
            ))}
            {!masCosas && <button type="button" className="celu__opcion celu__opcion--mas" onClick={() => setMasCosas(true)}>Más cosas</button>}
          </div>
          {masCosas && alSalir && <button type="button" className="celu__salir" onClick={alSalir}>Salir de mi cuenta</button>}
        </main>
      )}

      {pidiendo && (
        <main className="celu__pantalla">
          <h1 className="celu__pregunta">{pidiendo.titulo}</h1>
          <p className="celu__ayuda">{pidiendo.pregunta}</p>
          <p className="celu__ejemplo"><span>Por ejemplo:</span> “{pidiendo.ejemplo}”</p>
        </main>
      )}

      {mensajes.length > 0 && (
        <div className="as-chat celu__chat">
          <div className="as-msgs" ref={listaRef}>
            {mensajes.map((m, i) => (
              <div key={m.id} ref={i === mensajes.length - 1 ? ultimoRef : null} className={`as-msg ${m.rol === 'user' ? 'as-msg--user' : 'as-msg--bot'}`}>
                <div className={`as-burbuja ${m.rol === 'user' ? 'as-burbuja--user' : 'as-burbuja--bot'}${m.error ? ' as-burbuja--error' : ''}`}>
                  {m.rol === 'user' ? m.texto : <TextoRico texto={m.texto} />}
                </div>
                {(m.acciones || []).map((a) => {
                  const boletaId = boletaIdDeAccion(a);
                  return (
                    <React.Fragment key={a.id || a.ruta}>
                      {a.tipo === 'app' && <TarjetaAccionApp accion={a} alCambiar={actualizarAccion} />}
                      {a.tipo === 'cambio' && <p className="cq-aviso">Este cambio se confirma desde la compu: {a.resumen}</p>}
                      {a.tipo === 'abrir' && <a className="as-abrir celu__abrir" href={a.ruta}>Ir a {a.titulo}</a>}
                      {boletaId && <QueHacerConComprobante boletaId={boletaId} abierto={!!a.reciente} conFactura={a.kind === 'factura' || !!a.resultado?.numero} />}
                    </React.Fragment>
                  );
                })}
              </div>
            ))}
            {pensando && <div className="as-pensando" role="status">Un momento…</div>}
            <div ref={finRef} />
          </div>
          {faltaVer && !dictado.escuchando && (
            <button type="button" className="celu__bajar" onClick={() => listaRef.current?.scrollBy({ top: listaRef.current.clientHeight * 0.75, behavior: 'smooth' })}>Hay más abajo ↓</button>
          )}
        </div>
      )}

      {!pensando && !(enInicio && masCosas) && (
        <footer className="celu__pie">
          {dictado.fallo && <p className="celu__escucho celu__escucho--rojo" role="alert">{dictado.fallo}</p>}
          {dictado.escuchando ? (
            <>
              <p className="celu__escucho" role="status"><b>Te escucho…</b> {dictado.parcial}</p>
              <button type="button" className="celu__grande celu__grande--rojo" onClick={dictado.parar}>Ya terminé</button>
            </>
          ) : soloCambiar ? (
            <button type="button" className="celu__segundo" disabled={guardando} onClick={() => setCambiando(true)}>Cambiar algo</button>
          ) : hecho ? (
            <button type="button" className="celu__segundo" onClick={irAlInicio}>Terminé, hacer otra cosa</button>
          ) : conCaja && !enInicio ? (
            <form onSubmit={(e) => { e.preventDefault(); enviar(armarPedido(tarea, texto)); }}>
              <label className="celu__rotulo" htmlFor="celu-texto">{texto && !escribiendo ? 'Entendí esto. ¿Está bien?' : 'Escribí acá:'}</label>
              <textarea
                id="celu-texto" value={texto} autoFocus={escribiendo}
                rows={Math.min(5, Math.max(2, Math.ceil(texto.length / 26)))}
                onFocus={() => setEscribiendo(true)} onChange={(e) => setTexto(e.target.value)}
              />
              <button type="submit" className="celu__grande" disabled={!texto.trim()}>Mandar</button>
              <div className="celu__par">
                {dictado.disponible && <button type="button" className="celu__segundo" onClick={dictado.empezar}>{texto ? 'Agregar hablando' : 'Hablar'}</button>}
                {(texto || dictado.disponible) && <button type="button" className="celu__segundo" onClick={() => { setTexto(''); setEscribiendo(false); }}>{texto ? 'Borrar' : 'Volver'}</button>}
              </div>
            </form>
          ) : (
            <>
              {enInicio && <p className="celu__rotulo celu__otra">O pedime cualquier otra cosa:</p>}
              {dictado.disponible && <button type="button" className="celu__grande" onClick={dictado.empezar}><IconMic /> Tocá y hablá</button>}
              <button type="button" className="celu__segundo" onClick={() => setEscribiendo(true)}>{dictado.disponible ? 'Prefiero escribir' : 'Escribir'}</button>
            </>
          )}
        </footer>
      )}

      {preguntaSalir && (
        <div className="celu__velo">
          <div className="celu__dialogo" role="alertdialog" aria-modal="true" aria-labelledby="celu-dejar">
            <p id="celu-dejar"><b>Todavía no confirmaste.</b> Si volvés al inicio, esto no se guarda.</p>
            <button type="button" className="celu__grande" autoFocus onClick={() => setPreguntaSalir(false)}>Seguir acá</button>
            <button type="button" className="celu__segundo" onClick={irAlInicio}>Volver sin guardar</button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PantallaCelu;
