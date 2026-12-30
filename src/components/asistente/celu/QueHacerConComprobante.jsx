import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { db } from '../../../firebase/config';
import logoBlanco from '../../../assets/facturacion/logo-trinidad-blanco.png';
import { datosComprobante, pesos } from '../../../utils/comprobanteNoFiscal';
import { fuentesComprobanteCss } from '../../../utils/impresion/fuentesComprobante';
import { htmlComprobanteMail, MEDIDAS } from '../../../utils/impresion/htmlComprobanteColor';
import { descargarPdf, nombreDeArchivo } from '../../../utils/impresion/descargarComprobante';
import { imprimirComprobante } from '../../facturacion/boletas/imprimirComprobante';
import { consultarChat, mandarAlChat } from './chatLaTrinidad';
import { destinoDelChat, enlaceMail, enlaceWhatsApp, errorDelChat, invitacion, mailDeFicha } from './comprobanteCelu';

const abs = (url) => new URL(url, window.location.href).href;
const cuantas = (html, clase) => Math.max(1, (html.match(new RegExp(`class="${clase}"`, 'g')) || []).length);

// Después de confirmar una boleta o una factura: qué se hace con el comprobante.
// Nada sale solo: imprimir y bajar el PDF son locales, y al chat de La Trinidad se manda recién después de confirmar.
// `boletaId`: la boleta propia (colección boletas_venta).
// `conFactura`: además se emitió una factura; se aclara que esto es el comprobante de la boleta y no la factura.
const Opciones = ({ boletaId, conFactura }) => {
  const [datos, setDatos] = useState(null); // { boleta, ficha }
  const [problema, setProblema] = useState('');
  const [modo, setModo] = useState(null); // null | 'chat'
  const [chat, setChat] = useState(null); // { cuentas, enviado }: quién lo recibiría. Se pregunta recién al tocar el botón.
  const [trabajando, setTrabajando] = useState('');
  const [resultado, setResultado] = useState(null); // { ok, texto, avisar? }: `avisar` es el link para avisarle por WhatsApp
  const raiz = useRef(null);
  const aparecio = useRef(0);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const sb = await getDoc(doc(db, 'boletas_venta', boletaId));
        if (!sb.exists()) { if (vivo) setProblema('No encuentro la boleta para armar el comprobante.'); return; }
        const boleta = { id: sb.id, ...sb.data() };
        const sf = boleta.clienteId ? await getDoc(doc(db, 'contactos', boleta.clienteId)) : null;
        if (vivo) setDatos({ boleta, ficha: sf?.exists() ? { id: sf.id, ...sf.data() } : null });
      } catch (e) {
        console.error(e);
        if (vivo) setProblema('No pude leer la boleta. Probá de nuevo.');
      }
    })();
    return () => { vivo = false; };
  }, [boletaId]);

  const { boleta, ficha } = datos || {};
  const mail = mailDeFicha(ficha);
  const comprobante = useMemo(
    () => (datos ? datosComprobante(boleta, { direccionCliente: ficha?.domicilioFiscal || ficha?.fiscal?.domicilioFiscal || '' }) : null),
    [datos, boleta, ficha],
  );

  // Al aparecer (y al abrirse la confirmación del chat) se trae a la vista: está debajo de la tarjeta recién confirmada.
  useEffect(() => { raiz.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); }, [datos, modo, resultado]);

  // Lo que recién aparece no se toca por error: se ignora el toque que ya venía en camino.
  useEffect(() => { aparecio.current = Date.now(); }, [datos, modo]);
  const recienAparece = (e) => { if (Date.now() - aparecio.current < 500) { e.preventDefault(); e.stopPropagation(); } };

  if (problema) return <p className="cq-aviso cq-aviso--rojo">{problema}</p>;
  if (!datos) return <p className="cq-aviso">Preparando el comprobante…</p>;

  const imprimir = async () => {
    setTrabajando('imprimir'); setResultado(null);
    try {
      await imprimirComprobante(boleta, { ficha });
    } catch (e) {
      console.error(e);
      setResultado({ ok: false, texto: 'No se pudo abrir la impresión. Probá de nuevo.' });
    } finally { setTrabajando(''); }
  };

  const abrirChat = async () => {
    setTrabajando('consulta'); setResultado(null); setModo(null);
    try {
      setChat(await consultarChat(boletaId));
      setModo('chat');
    } catch (e) {
      console.error(e);
      setResultado({ ok: false, texto: errorDelChat(e) });
    } finally { setTrabajando(''); }
  };
  const mandarChat = async () => {
    setTrabajando('chat'); setResultado(null);
    try {
      const { whatsapp } = await mandarAlChat(boletaId, { reenviar: !!chat.enviado });
      setResultado({ ok: true, texto: `Listo. Ya está en el chat de ${destinoDelChat(chat.cuentas)}.`, avisar: enlaceWhatsApp(whatsapp) });
      setModo(null);
    } catch (e) {
      console.error(e);
      setResultado({ ok: false, texto: errorDelChat(e) });
      // Pudo haber salido igual (por ejemplo, si se cortó la señal): para reintentar se vuelve a consultar.
      setModo(null);
    } finally { setTrabajando(''); }
  };
  const invitar = async () => {
    const texto = invitacion(comprobante.cliente);
    try {
      if (navigator.share) await navigator.share({ text: texto });
      else {
        await navigator.clipboard.writeText(texto);
        setResultado({ ok: true, texto: 'Invitación copiada. Pegala donde le escribas al cliente.' });
      }
    } catch (e) {
      if (e?.name !== 'AbortError') setResultado({ ok: false, texto: `No pude compartirla. Pasale este link: ${texto.split(' ').at(-1)}` });
    }
  };

  const mandarMail = async () => {
    setTrabajando('mail'); setResultado(null);
    try {
      const logo = abs(logoBlanco);
      const html = htmlComprobanteMail(comprobante, { logo, fuentesCss: fuentesComprobanteCss() });
      await descargarPdf({ html, ancho: MEDIDAS.mail.ancho, alto: cuantas(html, 'sheet') * MEDIDAS.mail.alto, selector: '.sheet', hoja: [210, 148.5], altoBloqueMm: 148.5, porPagina: 1 }, nombreDeArchivo(comprobante));
      if (mail) window.location.href = enlaceMail({ mail, cliente: comprobante.cliente, fecha: comprobante.fecha });
      setResultado({ ok: true, texto: mail ? 'Se bajó el PDF. En el mail, adjuntalo y mandalo.' : 'Se bajó el PDF. Este cliente no tiene mail en la ficha: adjuntalo a mano.' });
    } catch (e) {
      console.error(e);
      setResultado({ ok: false, texto: 'No se pudo armar el PDF. Probá de nuevo.' });
    } finally { setTrabajando(''); }
  };

  return (
    <section className="cq" ref={raiz} onClickCapture={recienAparece} aria-label="¿Qué hacemos con el comprobante?">
      {modo !== 'chat' && (
        <>
          <h3 className="cq__titulo">¿Qué hacemos con el comprobante?</h3>
          {conFactura && <p className="cq__nota">Es el comprobante de la boleta, sin el IVA. La factura se imprime desde la compu.</p>}
          <div className="cq__botones">
            <button type="button" className="cq__btn" disabled={!!trabajando} onClick={imprimir}>Imprimirlo</button>
            {/* Si no se puede mandar por el chat, no se muestra un botón apagado. */}
            {boleta.clienteId && !comprobante.anulada && (
              <button type="button" className="cq__btn" disabled={!!trabajando} onClick={abrirChat}>
                {trabajando === 'consulta' ? 'Un momento…' : 'Mandarlo al chat de La Trinidad'}
              </button>
            )}
            <button type="button" className="cq__btn" disabled={!!trabajando} onClick={mandarMail}>
              {trabajando === 'mail' ? 'Un momento…' : 'Mandarlo por mail'}
              {mail && <span>{mail}</span>}
            </button>
          </div>
        </>
      )}
      {modo === 'chat' && chat.cuentas.length > 0 && (
        <div className="cq__confirma" role="group" aria-label="Confirmar el envío al chat de La Trinidad">
          <h3 className="cq__titulo">{chat.enviado ? 'Ya se lo mandaste. ¿Lo mando otra vez?' : '¿Se lo mando?'}</h3>
          <p>Comprobante de <b>{comprobante.cliente}</b> por <b>{pesos(comprobante.total)}</b>.</p>
          <p>{chat.cuentas.length === 1 ? 'Le llega a:' : `Les llega a estas ${chat.cuentas.length} personas:`}</p>
          <ul className="cq__cuentas">
            {chat.cuentas.map((c, i) => <li key={i}><b>{c.nombre}</b>{c.local && <span>{c.local}</span>}</li>)}
          </ul>
          <div className="as-botones">
            <button type="button" className="as-btn as-btn--ok" disabled={!!trabajando} onClick={mandarChat}>
              {trabajando === 'chat' ? 'Mandando…' : 'Sí, mandar'}
            </button>
            <button type="button" className="as-btn as-btn--no" disabled={!!trabajando} onClick={() => setModo(null)}>No, volver</button>
          </div>
        </div>
      )}
      {modo === 'chat' && !chat.cuentas.length && (
        <div className="cq__confirma" role="status">
          <h3 className="cq__titulo">No se mandó</h3>
          <p><b>{comprobante.cliente}</b> todavía no tiene cuenta en la página de La Trinidad.</p>
          <p>Podés invitarlo a crearla, o volver e imprimir el comprobante.</p>
          <div className="as-botones">
            {enlaceWhatsApp(chat.whatsapp)
              ? <a className="as-btn as-btn--ok cq__link" href={enlaceWhatsApp(chat.whatsapp)} target="_blank" rel="noreferrer">Invitarlo por WhatsApp</a>
              : <button type="button" className="as-btn as-btn--ok" onClick={invitar}>Invitarlo</button>}
            <button type="button" className="as-btn as-btn--no" onClick={() => setModo(null)}>Volver</button>
          </div>
        </div>
      )}
      {resultado && <p className={`cq-aviso ${resultado.ok ? 'cq-aviso--ok' : 'cq-aviso--rojo'}`} role="status">{resultado.texto}</p>}
      {resultado?.avisar && <a className="as-abrir" href={resultado.avisar} target="_blank" rel="noreferrer">Avisarle por WhatsApp</a>}
    </section>
  );
};

// Recién confirmada se abre sola; en las de antes queda un botón, así no se leen de la base boletas que nadie pidió.
const QueHacerConComprobante = ({ abierto, ...props }) => {
  const [ver, setVer] = useState(abierto);
  return ver ? <Opciones {...props} /> : <button type="button" className="as-abrir" onClick={() => setVer(true)}>Ver opciones del comprobante</button>;
};

export default QueHacerConComprobante;
