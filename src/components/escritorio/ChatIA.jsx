import React, { useCallback, useEffect, useRef, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../firebase/config';
import { useEscritorio } from './EscritorioContext';
import BarraMotor from '../asistente/BarraMotor';
import useMotor from '../asistente/useMotor';
import IngresoGoogle from '../asistente/IngresoGoogle';
import TarjetaAccionApp from '../asistente/TarjetaAccionApp';
import { useFirebase } from '../../contexts/FirebaseContext';

const LS_KEY = 'mireparto_chat_ia_v1';
const SUGERENCIAS = [
  '¿Quiénes me deben más plata?',
  'Anotá mercadería que entró',
  'Quiero facturarle a un cliente',
  '¿Qué tengo anotado en la agenda?',
  'Resumime la semana actual',
];

const chatAsistente = httpsCallable(functions, 'chatAsistente', { timeout: 120000 });
const confirmarAccion = httpsCallable(functions, 'confirmarAccion');

const BIENVENIDA = {
  id: 'bienvenida',
  rol: 'model',
  texto:
    '¡Hola! Soy tu asistente de Mi Reparto. Te explico cómo se hace cada cosa, busco clientes, proveedores, saldos y pedidos, y te abro la pantalla que necesites. También puedo anotar mercadería que entró y preparar facturas: siempre te muestro lo que entendí y recién guardo cuando tocás Confirmar.',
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
  const colores = { pendiente: '#BEE3DB', ejecutada: '#c8efc8', cancelada: '#e5e7eb', error: '#f8d7da' };
  return (
    <div style={{ marginTop: 8, border: '1px solid #6A8899', borderRadius: 12, background: colores[estado] || '#BEE3DB', padding: 12 }}>
      <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', color: '#35525f', textTransform: 'uppercase' }}>
        {accion.operacion === 'crear' ? 'Nuevo registro' : 'Cambio propuesto'} · {accion.coleccion}
      </div>
      <div style={{ fontSize: 15, fontWeight: 600, margin: '4px 0 8px', color: '#1d3442' }}>{accion.resumen}</div>
      <div style={{ fontSize: 13, color: '#1d3442' }}>
        {campos.map(([k, v]) => (
          <div key={k}>
            <b>{k}:</b>{' '}
            {accion.operacion === 'actualizar' && accion.antes ? (
              <>
                <span style={{ textDecoration: 'line-through', opacity: 0.6 }}>{fmt(accion.antes[k])}</span> → {fmt(v)}
              </>
            ) : (
              fmt(v)
            )}
          </div>
        ))}
      </div>
      {estado === 'pendiente' || estado === 'trabajando' ? (
        <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
          <button
            type="button"
            disabled={estado === 'trabajando'}
            onClick={() => onResolver(accion, true)}
            style={{ flex: 1, background: '#2f7d4f', color: 'white', border: 'none', borderRadius: 10, padding: '8px 0', fontWeight: 700, fontSize: 14, cursor: 'pointer' }}
          >
            Confirmar
          </button>
          <button
            type="button"
            disabled={estado === 'trabajando'}
            onClick={() => onResolver(accion, false)}
            style={{ flex: 1, background: 'white', color: '#444', border: '1px solid #aaa', borderRadius: 10, padding: '8px 0', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}
          >
            Cancelar
          </button>
        </div>
      ) : (
        <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: '#1d3442' }}>
          {estado === 'ejecutada' && '✔ Aplicado'}
          {estado === 'cancelada' && 'Cancelado'}
          {estado === 'error' && `No se pudo aplicar${accion.error ? `: ${accion.error}` : ''}`}
        </div>
      )}
    </div>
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
  const inputRef = useRef(null);

  useEffect(() => {
    finRef.current?.scrollIntoView({ behavior: 'smooth' });
    try {
      // Las acciones pendientes no se guardan: no tendrían sentido tras recargar
      const limpio = mensajes.slice(-40).map((m) => ({ ...m, acciones: (m.acciones || []).filter((a) => (a.tipo !== 'cambio' && a.tipo !== 'app') || a.estado === 'ejecutada' || a.estado === 'cancelada') }));
      localStorage.setItem(LS_KEY, JSON.stringify(limpio));
    } catch {
      /* ignorar */
    }
  }, [mensajes, pensando]);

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
          .map((m) => ({ rol: m.rol, texto: m.texto }));
        const pantalla = `${window.location.pathname}${window.location.search}`;
        const { data } = await chatAsistente({ mensajes: payload, pantalla, motor });
        const acciones = (data.acciones || []).map((a) => (a.tipo === 'cambio' || a.tipo === 'app' ? { ...a, estado: 'pendiente' } : a));
        acciones.filter((a) => a.tipo === 'abrir').forEach((a) => abrirRuta(a.ruta));
        // Una boleta nueva corregida reemplaza a la anterior que seguía pendiente
        const reemplaza = acciones.some((a) => a.kind === 'boleta_nueva');
        const soltar = (m) => (reemplaza ? { ...m, acciones: (m.acciones || []).map((a) => (a.kind === 'boleta_nueva' && a.estado === 'pendiente' ? { ...a, estado: 'cancelada' } : a)) } : m);
        setMensajes((prev) => [...prev.map(soltar), { id: `m${Date.now()}`, rol: 'model', texto: data.texto, acciones }]);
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

  const limpiarChat = () => setMensajes([BIENVENIDA]);

  if (!conGoogle || sinPermiso) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 360, fontFamily: "'Montserrat', sans-serif", background: '#F5F7F9' }}>
        <IngresoGoogle cuenta={conGoogle ? user.email : null} />
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', minHeight: 360, fontFamily: "'Montserrat', sans-serif", background: '#F5F7F9' }}>
      <BarraMotor motor={motor} onElegir={elegirMotor} resumen={resumen} />
      <div style={{ flex: 1, overflowY: 'auto', padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
        {mensajes.map((m) => (
          <div key={m.id} style={{ alignSelf: m.rol === 'user' ? 'flex-end' : 'flex-start', maxWidth: '88%' }}>
            <div
              style={{
                background: m.rol === 'user' ? '#6A8899' : m.error ? '#f8d7da' : 'white',
                color: m.rol === 'user' ? 'white' : '#222',
                border: m.rol === 'user' ? 'none' : '1px solid #d6dde2',
                borderRadius: m.rol === 'user' ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                padding: '10px 14px',
                fontSize: 15,
                lineHeight: 1.4,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {m.texto}
            </div>
            {(m.acciones || []).map((a) =>
              a.tipo === 'app' ? (
                <TarjetaAccionApp key={a.id} accion={a} alCambiar={actualizarAccion} />
              ) : a.tipo === 'cambio' ? (
                <TarjetaCambio key={a.id} accion={a} onResolver={resolver} />
              ) : (
                <button
                  key={a.ruta}
                  type="button"
                  onClick={() => abrirRuta(a.ruta)}
                  style={{ marginTop: 6, marginRight: 6, background: 'white', border: '1px solid #6A8899', color: '#35525f', borderRadius: 999, padding: '8px 14px', minHeight: 44, fontSize: 14, fontWeight: 600, cursor: 'pointer' }}
                >
                  Abrí: {a.titulo}
                </button>
              )
            )}
          </div>
        ))}
        {pensando && (
          <div style={{ alignSelf: 'flex-start', background: 'white', border: '1px solid #d6dde2', borderRadius: 16, padding: '10px 14px', fontSize: 14, color: '#6c757d' }}>
            Pensando…
          </div>
        )}
        {mensajes.length === 1 && !pensando && (
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 4 }}>
            {SUGERENCIAS.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => enviar(s)}
                style={{ background: 'white', border: '1px solid #A9D6E5', color: '#35525f', borderRadius: 999, padding: '10px 14px', minHeight: 44, fontSize: 15, textAlign: 'left', cursor: 'pointer' }}
              >
                {s}
              </button>
            ))}
          </div>
        )}
        <div ref={finRef} />
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          enviar();
        }}
        style={{ display: 'flex', gap: 8, padding: 10, borderTop: '1px solid #d6dde2', background: 'white', alignItems: 'flex-end' }}
      >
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
          style={{ flex: 1, resize: 'none', border: '1px solid #b8c4cc', borderRadius: 12, padding: '9px 12px', fontSize: 15, fontFamily: 'inherit', outline: 'none', maxHeight: 110 }}
        />
        <button
          type="submit"
          disabled={pensando || !texto.trim()}
          style={{ background: '#6A8899', color: 'white', border: 'none', borderRadius: 12, padding: '10px 16px', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: pensando || !texto.trim() ? 0.5 : 1 }}
        >
          Enviar
        </button>
        <button
          type="button"
          onClick={limpiarChat}
          title="Empezar una conversación nueva"
          style={{ background: 'transparent', border: '1px solid #b8c4cc', borderRadius: 12, padding: '10px 12px', fontSize: 14, color: '#4b5a63', cursor: 'pointer' }}
        >
          Nuevo
        </button>
      </form>
    </div>
  );
};

export default ChatIA;
