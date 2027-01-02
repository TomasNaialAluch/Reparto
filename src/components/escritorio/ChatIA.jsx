import React, { useCallback, useEffect, useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase/config';
import { useEscritorio } from './EscritorioContext';
import BarraMotor from '../asistente/BarraMotor';
import useMotor from '../asistente/useMotor';
import IngresoGoogle from '../asistente/IngresoGoogle';
import TarjetaAccionApp from '../asistente/TarjetaAccionApp';
import TarjetaMuestra from '../asistente/TarjetaMuestra';
import { Aviso, Dato, Fila, Tarjeta, TextoRico } from '../asistente/cajas';
import '../asistente/asistente.css';
import { useFirebase } from '../../contexts/FirebaseContext';
import { interpretar } from '../../acciones/asistente';
import { textoParaHistorial } from '../asistente/textoRespuesta';
import { soltarReemplazadas } from '../asistente/vistaArbol';
import NotaDeVoz, { IconMic } from '../asistente/voz/NotaDeVoz';
import useNotaDeVoz from '../asistente/voz/useNotaDeVoz';

const LS_KEY = 'mireparto_chat_ia_v1';
const SUGERENCIAS = [
  '¿Cuáles son los mayores saldos a cobrar?',
  'Anotá mercadería que entró',
  'Haceme una boleta',
  '¿Qué tengo anotado en la agenda?',
  'Resumime la semana actual',
];

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
const confirmarAccion = httpsCallable(functions, 'confirmarAccion');

const BIENVENIDA = {
  id: 'bienvenida',
  rol: 'model',
  texto:
    '¡Hola! Soy tu asistente de Mi Reparto. Te explico cómo se hace cada cosa, busco clientes, proveedores, saldos y pedidos, y te abro la pantalla que necesites. También puedo anotar mercadería, armar facturas y boletas, cargar pedidos, pagos, gastos y cheques: siempre te muestro lo que entendí en cajitas y recién guardo cuando tocás Confirmar.',
  acciones: [],
};

function cargarHistorial() {
  try {
    const guardado = JSON.parse(localStorage.getItem(LS_KEY));
    if (Array.isArray(guardado) && guardado.length) return guardado;
  } catch {
    /* sin historial */
  }
  return [BIENVENIDA];
}

function mensajeDeError(err) {
  const code = err?.code || '';
  if (code.includes('not-found') || code.includes('unavailable') || err?.message === 'internal') {
    return 'El asistente todavía no está disponible. Falta publicarlo.';
  }
  if (code.includes('unauthenticated')) return 'Tu sesión venció. Volvé a iniciar sesión.';
  if (code.includes('deadline-exceeded')) return 'Tardé demasiado en responder. Probá de nuevo.';
  return err?.message || 'Algo salió mal. Probá de nuevo.';
}

const fmt = (v) => {
  if (v === null || v === undefined) return '—';
  if (typeof v === 'boolean') return v ? 'Sí' : 'No';
  if (typeof v === 'number') return v.toLocaleString('es-AR');
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
};

const TarjetaCambio = ({ accion, onResolver }) => {
  const { estado = 'pendiente' } = accion;
  const campos = Object.entries(accion.datos || {});
  return (
    <Tarjeta tipo={`${accion.operacion === 'crear' ? 'Nuevo registro' : 'Cambio propuesto'} · ${accion.coleccion}`} resumen={accion.resumen} estado={estado}>
      <Fila>
        {campos.map(([k, v]) => (
          <Dato key={k} etiqueta={k}>
            {accion.operacion === 'actualizar' && accion.antes ? (
              <><span style={{ textDecoration: 'line-through', opacity: 0.6 }}>{fmt(accion.antes[k])}</span> → {fmt(v)}</>
            ) : fmt(v)}
          </Dato>
        ))}
      </Fila>
      {estado === 'error' && <Aviso rojo>No se pudo aplicar{accion.error ? `: ${accion.error}` : ''}</Aviso>}
      {estado === 'pendiente' || estado === 'trabajando' || estado === 'error' ? (
        <div className="as-botones">
          <button type="button" className="as-btn as-btn--ok" disabled={estado === 'trabajando'} onClick={() => onResolver(accion, true)}>Confirmar</button>
          <button type="button" className="as-btn as-btn--no" disabled={estado === 'trabajando'} onClick={() => onResolver(accion, false)}>Cancelar</button>
        </div>
      ) : (
        <div className="as-final">{estado === 'ejecutada' ? '✔ Aplicado' : 'Cancelado'}</div>
      )}
    </Tarjeta>
  );
};

const ChatIA = () => {
  const { abrirRuta } = useEscritorio();
  const [mensajes, setMensajes] = useState(cargarHistorial);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const { user } = useFirebase();
  const conGoogle = !!user && !user.isAnonymous;
  const { motor, elegirMotor, resumen, actualizarResumen, sinPermiso } = useMotor(conGoogle ? user.uid : null);
  const finRef = useRef(null);
  const msgsRef = useRef(null);
  const siguiendo = useRef(true);
  const inputRef = useRef(null);

  // La tarjeta crece después de aparecer (termina de leer la ficha): se sigue el final para que los botones no queden
  // abajo, salvo que la persona haya movido la conversación.
  useEffect(() => {
    const ultimo = [...(msgsRef.current?.querySelectorAll('.as-msg') || [])].pop();
    if (!ultimo || typeof ResizeObserver === 'undefined') return undefined;
    siguiendo.current = true;
    let alto = ultimo.offsetHeight;
    const ojo = new ResizeObserver(() => {
      const crecio = ultimo.offsetHeight - alto;
      alto = ultimo.offsetHeight;
      if (siguiendo.current) finRef.current?.scrollIntoView({ block: 'end' });
      // Escribiendo un precio aparece el aviso: se corre solo eso, para que el casillero siga a la vista.
      else if (crecio > 0 && ultimo.contains(document.activeElement)) msgsRef.current?.scrollBy(0, crecio);
    });
    ojo.observe(ultimo);
    return () => ojo.disconnect();
  }, [mensajes.length]);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [mensajes.length, pensando]);

  useEffect(() => {
    try {
      // Las acciones pendientes no se guardan: no tendrían sentido tras recargar
      const limpio = mensajes.slice(-40).map((m) => ({ ...m, acciones: (m.acciones || []).filter((a) => (a.tipo !== 'cambio' && a.tipo !== 'app') || a.estado === 'ejecutada' || a.estado === 'cancelada') }));
      localStorage.setItem(LS_KEY, JSON.stringify(limpio));
    } catch {
      /* ignorar */
    }
  }, [mensajes]);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const enviar = useCallback(
    async (contenido) => {
      const t = (contenido ?? texto).trim();
      if (!t || pensando) return;
      const usuario = { id: `u${Date.now()}`, rol: 'user', texto: t, acciones: [] };
      const historial = [...mensajes, usuario];
      setMensajes(historial);
      setTexto('');
      setPensando(true);
      try {
        const payload = historial
          .filter((m) => m.id !== 'bienvenida' && !m.error)
          .map((m) => ({ rol: m.rol, texto: textoParaHistorial(m) }));
        const pantalla = `${window.location.pathname}${window.location.search}`;
        const { data } = await chatAsistente({ mensajes: payload, pantalla, motor });
        const acciones = (data.acciones || []).map((a) => (a.tipo === 'cambio' || a.tipo === 'app' ? { ...a, estado: 'pendiente' } : a));
        acciones.filter((a) => a.tipo === 'abrir').forEach((a) => abrirRuta(a.ruta));
        setMensajes((prev) => [...soltarReemplazadas(prev, acciones), { id: `m${Date.now()}`, rol: 'model', texto: data.texto, acciones }]);
      } catch (err) {
        setMensajes((prev) => [...prev, { id: `e${Date.now()}`, rol: 'model', texto: mensajeDeError(err), acciones: [], error: true }]);
      } finally {
        setPensando(false);
        actualizarResumen();
        inputRef.current?.focus();
      }
    },
    [texto, pensando, mensajes, abrirRuta, motor, actualizarResumen]
  );

  // Lo que se entendió del audio queda escrito como mensaje propio y se contesta; si había algo escrito, va adelante.
  const nota = useNotaDeVoz({ interpretar, alTexto: (t) => enviar([texto.trim(), t].filter(Boolean).join(' ')) });

  const actualizarAccion = (accionId, cambios) =>
    setMensajes((prev) => prev.map((m) => ({ ...m, acciones: (m.acciones || []).map((a) => (a.id === accionId ? { ...a, ...cambios } : a)) })));

  const resolver = async (accion, aceptar) => {
    actualizarAccion(accion.id, { estado: 'trabajando' });
    try {
      const { data } = await confirmarAccion({ accionId: accion.id, aceptar });
      if (data.ok) actualizarAccion(accion.id, { estado: aceptar ? 'ejecutada' : 'cancelada' });
      else actualizarAccion(accion.id, { estado: 'error', error: data.error });
    } catch (err) {
      actualizarAccion(accion.id, { estado: 'error', error: mensajeDeError(err) });
    }
  };

  const corregir = () => {
    setTexto((t) => t || 'Cambiá ');
    inputRef.current?.focus();
  };

  const limpiarChat = () => setMensajes([BIENVENIDA]);

  if (!conGoogle || sinPermiso) {
    return (
      <div className="as-chat">
        <IngresoGoogle cuenta={conGoogle ? user.email : null} />
      </div>
    );
  }

  return (
    <div className="as-chat">
      <BarraMotor motor={motor} onElegir={elegirMotor} resumen={resumen} />
      <div className="as-msgs" ref={msgsRef} onWheel={() => { siguiendo.current = false; }} onTouchMove={() => { siguiendo.current = false; }} onFocus={() => { siguiendo.current = false; }}>
        {mensajes.map((m) => (
          <div key={m.id} className={`as-msg ${m.rol === 'user' ? 'as-msg--user' : 'as-msg--bot'}`}>
            <div className={`as-burbuja ${m.rol === 'user' ? 'as-burbuja--user' : 'as-burbuja--bot'}${m.error ? ' as-burbuja--error' : ''}`}>
              {m.rol === 'user' ? m.texto : <TextoRico texto={m.texto} />}
            </div>
            {(m.acciones || []).map((a) =>
              a.tipo === 'app' ? (
                <TarjetaAccionApp key={a.id} accion={a} alCambiar={actualizarAccion} alPedir={enviar} alCorregir={corregir} />
              ) : a.tipo === 'mostrar' ? (
                <TarjetaMuestra key={a.id} accion={a} />
              ) : a.tipo === 'cambio' ? (
                <TarjetaCambio key={a.id} accion={a} onResolver={resolver} />
              ) : (
                <button key={a.ruta} type="button" className="as-abrir" onClick={() => abrirRuta(a.ruta)}>
                  Abrí: {a.titulo}
                </button>
              )
            )}
          </div>
        ))}
        {pensando && <div className="as-pensando">Pensando…</div>}
        {mensajes.length === 1 && !pensando && (
          <div className="as-sugerencias">
            {SUGERENCIAS.map((s) => (
              <button key={s} type="button" onClick={() => enviar(s)}>{s}</button>
            ))}
          </div>
        )}
        <div ref={finRef} />
      </div>

      {nota.fallo && nota.estado === 'nada' && <p className="voz-fallo" role="alert">{nota.fallo}</p>}
      {nota.ocupado && <div className="as-form"><NotaDeVoz nota={nota} /></div>}
      <form className="as-form" hidden={nota.ocupado} onSubmit={(e) => { e.preventDefault(); enviar(); }}>
        <textarea
          ref={inputRef}
          value={texto}
          rows={1}
          placeholder="Escribí lo que necesitás…"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              enviar();
            }
          }}
        />
        {nota.disponible && <button type="button" className="voz-boton" disabled={pensando} onClick={nota.empezar} aria-label="Grabar una nota de audio" title="Grabar una nota de audio"><IconMic /></button>}
        <button type="submit" className="as-enviar" disabled={pensando || !texto.trim()}>Enviar</button>
        <button type="button" className="as-nuevo" onClick={limpiarChat} title="Empezar una conversación nueva">Nuevo</button>
      </form>
    </div>
  );
};

export default ChatIA;
