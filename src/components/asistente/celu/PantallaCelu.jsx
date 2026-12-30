import React, { useCallback, useEffect, useRef, useState } from 'react';
import TarjetaAccionApp from '../TarjetaAccionApp';
import { TextoRico } from '../cajas';
import QueHacerConComprobante from './QueHacerConComprobante';
import useDictado from './useDictado';
import { boletaIdDeAccion, sumarDictado } from './comprobanteCelu';
import { CLAVE_CHARLA } from './charlaGuardada';
import '../asistente.css';
import './celu.css';

// Atajos para la mano ocupada: tocar uno deja la frase lista para completar o mandar.
const ATAJOS = [
  { rotulo: 'Facturar', texto: 'Facturale a ' },
  { rotulo: 'Boleta', texto: 'Armame una boleta para ' },
  { rotulo: 'Mercadería', texto: 'Anotá mercadería que entró de ' },
  { rotulo: 'Pedido', texto: 'Cargá un pedido para ' },
  { rotulo: 'Gasto', texto: 'Anotá un gasto de ' },
  { rotulo: 'Cheque', texto: 'Cargá un cheque de ' },
  { rotulo: 'Quién me debe', texto: '¿Quiénes me deben más plata?', enviar: true },
];

const BIENVENIDA = {
  id: 'bienvenida', rol: 'model', acciones: [],
  texto: 'Decime o escribime qué hacemos: una factura, una boleta, mercadería, un pedido, un gasto. Te muestro lo que entendí y recién guardo cuando tocás Confirmar. Las facturas las elegís vos: no emito nada sin que lo confirmes.',
};

const cargar = () => {
  try {
    const g = JSON.parse(localStorage.getItem(CLAVE_CHARLA));
    if (Array.isArray(g) && g.length) return g;
  } catch { /* sin historial */ }
  return [BIENVENIDA];
};

const IconMic = () => (
  <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true" focusable="false"><path fill="currentColor" d="M12 15a3.5 3.5 0 0 0 3.5-3.5v-6a3.5 3.5 0 0 0-7 0v6A3.5 3.5 0 0 0 12 15Zm6-3.5a1 1 0 1 0-2 0 4 4 0 0 1-8 0 1 1 0 1 0-2 0 6 6 0 0 0 5 5.91V20H9.5a1 1 0 1 0 0 2h5a1 1 0 1 0 0-2H13v-2.59A6 6 0 0 0 18 11.5Z" /></svg>
);
const IconEnviar = () => (
  <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" focusable="false"><path fill="currentColor" d="M3.4 20.4 21 12 3.4 3.6 3.3 10l12 2-12 2 .1 6.4Z" /></svg>
);

/**
 * Asistente para el celular: pantalla completa, sin menús, con dictado y atajos.
 * Es la misma lógica y las mismas tarjetas que el asistente de la compu; cambia solo cómo se maneja.
 * `chat({ mensajes, pantalla })` devuelve { texto, acciones }. `aviso`: texto fijo arriba (ej. falta entrar con Google).
 */
const PantallaCelu = ({ chat, aviso = '', alSalir }) => {
  const [mensajes, setMensajes] = useState(cargar);
  const [texto, setTexto] = useState('');
  const [pensando, setPensando] = useState(false);
  const finRef = useRef(null);
  const ultimoRef = useRef(null);
  const guardando = mensajes.some((m) => (m.acciones || []).some((a) => a.estado === 'trabajando'));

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
    const subir = () => tarjeta.scrollIntoView({ behavior: 'smooth', block: 'start' });
    const ro = new ResizeObserver(subir);
    const soltar = () => ro.disconnect();
    ro.observe(tarjeta);
    window.addEventListener('pointerdown', soltar, { once: true });
    return () => { soltar(); window.removeEventListener('pointerdown', soltar); };
  }, [mensajes.length, pensando]);

  const enviar = useCallback(async (contenido) => {
    const t = String(contenido ?? texto).trim();
    if (!t || pensando) return;
    const historial = [...mensajes, { id: `u${Date.now()}`, rol: 'user', texto: t, acciones: [] }];
    setMensajes(historial);
    setTexto('');
    setPensando(true);
    try {
      const payload = historial.filter((m) => m.id !== 'bienvenida' && !m.error).map((m) => ({ rol: m.rol, texto: m.texto }));
      const data = await chat({ mensajes: payload, pantalla: '/celu' });
      const acciones = (data.acciones || []).map((a) => (a.tipo === 'app' ? { ...a, estado: 'pendiente' } : a));
      // Una boleta nueva corregida reemplaza a la anterior que seguía pendiente.
      const reemplaza = acciones.some((a) => a.kind === 'boleta_nueva');
      const soltar = (m) => (reemplaza ? { ...m, acciones: (m.acciones || []).map((a) => (a.kind === 'boleta_nueva' && (a.estado === 'pendiente' || a.estado === 'error') ? { ...a, estado: 'cancelada' } : a)) } : m);
      setMensajes((prev) => [...prev.map(soltar), { id: `m${Date.now()}`, rol: 'model', texto: data.texto, acciones }]);
    } catch (err) {
      const code = err?.code || '';
      const msg = code.includes('not-found') || code.includes('unavailable') ? 'El asistente todavía no está disponible. Falta publicarlo.'
        : code.includes('unauthenticated') ? 'Tu sesión venció. Volvé a iniciar sesión.'
        : code.includes('deadline-exceeded') ? 'Tardé demasiado en responder. Probá de nuevo.'
        : (err?.message || 'Algo salió mal. Probá de nuevo.');
      setMensajes((prev) => [...prev, { id: `e${Date.now()}`, rol: 'model', texto: msg, acciones: [], error: true }]);
    } finally {
      setPensando(false);
    }
  }, [texto, pensando, mensajes, chat]);

  // Lo dictado queda escrito en la caja: la persona lo lee, lo corrige si hace falta y lo manda.
  const dictado = useDictado({ alTerminar: (t) => setTexto((antes) => sumarDictado(antes, t)) });

  const actualizarAccion = (id, cambios) =>
    setMensajes((prev) => prev.map((m) => ({ ...m, acciones: (m.acciones || []).map((a) => (a.id === id ? { ...a, ...cambios, ...(cambios.estado === 'ejecutada' ? { reciente: true } : {}) } : a)) })));

  const usarAtajo = (a) => (a.enviar ? enviar(a.texto) : setTexto(a.texto));

  return (
    <div className="celu">
      <header className="celu__cab">
        <div>
          <span className="celu__marca">La Trinidad</span>
          <strong className="celu__titulo">Asistente</strong>
        </div>
        <div className="celu__cab-botones">
          <button type="button" className="celu__chico" disabled={pensando || guardando} onClick={() => setMensajes([BIENVENIDA])}>Nuevo</button>
          {alSalir && <button type="button" className="celu__chico" disabled={guardando} onClick={alSalir}>Salir</button>}
        </div>
      </header>
      {aviso && <p className="celu__aviso" role="status">{aviso}</p>}

      <div className="as-chat celu__chat">
        <div className="as-msgs">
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
          {pensando && <div className="as-pensando">Pensando…</div>}
          <div ref={finRef} />
        </div>
      </div>

      <footer className="celu__pie">
        <div className="celu__atajos" role="group" aria-label="Atajos">
          {ATAJOS.map((a) => <button key={a.rotulo} type="button" onClick={() => usarAtajo(a)}>{a.rotulo}</button>)}
        </div>
        {dictado.escuchando && <p className="celu__escucho" role="status">Escuchando… {dictado.parcial || 'hablá ahora'}</p>}
        {!dictado.disponible && <p className="celu__escucho">Este navegador no trae dictado. Podés usar el micrófono del teclado.</p>}
        {dictado.fallo && <p className="celu__escucho celu__escucho--rojo" role="alert">{dictado.fallo}</p>}
        <form className="celu__form" onSubmit={(e) => { e.preventDefault(); enviar(); }}>
          <textarea
            value={texto} rows={Math.min(4, Math.max(1, Math.ceil(texto.length / 24)))} placeholder="Escribí o tocá el micrófono…" aria-label="Mensaje para el asistente"
            onChange={(e) => setTexto(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); if (!dictado.escuchando) enviar(); } }}
          />
          {/* El micrófono está siempre: también para completar un atajo o agregar algo a lo escrito. */}
          <button
            type="button" className={`celu__redondo celu__redondo--mic${dictado.escuchando ? ' celu__redondo--on' : ''}`}
            disabled={!dictado.disponible || pensando} aria-pressed={dictado.escuchando}
            aria-label={dictado.escuchando ? 'Terminar de dictar' : 'Dictar por voz'}
            onClick={dictado.escuchando ? dictado.parar : dictado.empezar}
          ><IconMic /></button>
          {texto.trim() && !dictado.escuchando && (
            <button type="submit" className="celu__redondo celu__redondo--enviar" disabled={pensando} aria-label="Enviar"><IconEnviar /></button>
          )}
        </form>
      </footer>
    </div>
  );
};

export default PantallaCelu;
