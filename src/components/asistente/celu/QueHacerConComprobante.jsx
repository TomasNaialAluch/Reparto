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
import { destinoDelChat, enlaceMail, errorDelChat, invitacion, mailDeFicha } from './comprobanteCelu';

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
  const [resultado, setResultado] = useState(null); // { ok, texto }
  const raiz = useRef(null);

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
      await mandarAlChat(boletaId, { reenviar: !!chat.enviado });
      setResultado({ ok: true, texto: `Listo, quedó en el chat de ${destinoDelChat(chat.cuentas)}.` });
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
    <section className="cq" ref={raiz} aria-label="¿Qué hacemos con el comprobante?">
      <h3 className="cq__titulo">¿Qué hacemos con el comprobante de {comprobante.cliente}?</h3>
      {conFactura && <p className="cq__nota">Es el comprobante de la boleta, sin el IVA de la factura. La factura se imprime desde Facturación.</p>}
      <div className="cq__botones">
        <button type="button" className="cq__btn" disabled={!!trabajando} onClick={imprimir}>
          <b>Imprimir</b><span>Media hoja, blanco y negro</span>
        </button>
        <button type="button" className="cq__btn" disabled={!!trabajando || !boleta.clienteId || comprobante.anulada} onClick={abrirChat}>
          <b>Chat de La Trinidad</b>
          <span>{trabajando === 'consulta' ? 'Buscando su cuenta…' : comprobante.anulada ? 'La boleta está anulada' : boleta.clienteId ? 'A la cuenta del cliente' : 'La boleta no tiene ficha de cliente'}</span>
        </button>
        <button type="button" className="cq__btn" disabled={!!trabajando} onClick={mandarMail}>
          <b>{trabajando === 'mail' ? 'Armando…' : 'Mail'}</b><span>{mail ? `PDF para ${mail}` : 'Baja el PDF'}</span>
        </button>
        <button type="button" className="cq__btn" disabled title="Se activa cuando esté lista la segunda pantalla del local">
          <b>Pantalla del local</b><span>Próximamente</span>
        </button>
      </div>
      {modo === 'chat' && chat.cuentas.length > 0 && (
        <div className="cq__confirma" role="group" aria-label="Confirmar el envío al chat de La Trinidad">
          <p>{chat.enviado ? 'Ya se lo mandaste. ¿Se lo mando otra vez?' : '¿Se lo mando?'} Comprobante de <b>{comprobante.cliente}</b>, total <b>{pesos(comprobante.total)}</b>.</p>
          <p>{chat.cuentas.length === 1 ? 'Lo recibe:' : `Lo reciben las ${chat.cuentas.length} cuentas de este cliente:`}</p>
          <ul className="cq__cuentas">
            {chat.cuentas.map((c, i) => <li key={i}><b>{c.nombre}</b>{c.local ? ` · ${c.local}` : ''}</li>)}
          </ul>
          <div className="as-botones">
            <button type="button" className="as-btn as-btn--ok" disabled={!!trabajando} onClick={mandarChat}>
              {trabajando === 'chat' ? 'Mandando…' : chat.enviado ? 'Mandar otra vez' : 'Mandar'}
            </button>
            <button type="button" className="as-btn as-btn--no" disabled={!!trabajando} onClick={() => setModo(null)}>Cancelar</button>
          </div>
        </div>
      )}
      {modo === 'chat' && !chat.cuentas.length && (
        <div className="cq__confirma" role="status">
          <p><b>{comprobante.cliente} todavía no tiene una cuenta confirmada</b> en la página, así que no se mandó nada.</p>
          <p>Invitalo a crearla y, cuando se registre, confirmalo en Cuentas de clientes. Mientras tanto, usá Imprimir o Mail.</p>
          <div className="as-botones">
            <button type="button" className="as-btn as-btn--ok" onClick={invitar}>Compartir invitación</button>
            <button type="button" className="as-btn as-btn--no" onClick={() => setModo(null)}>Cerrar</button>
          </div>
        </div>
      )}
      {resultado && <p className={`cq-aviso${resultado.ok ? '' : ' cq-aviso--rojo'}`}>{resultado.texto}</p>}
    </section>
  );
};

// Recién confirmada se abre sola; en las de antes queda un botón, así no se leen de la base boletas que nadie pidió.
const QueHacerConComprobante = ({ abierto, ...props }) => {
  const [ver, setVer] = useState(abierto);
  return ver ? <Opciones {...props} /> : <button type="button" className="as-abrir" onClick={() => setVer(true)}>Imprimir o mandar el comprobante</button>;
};

export default QueHacerConComprobante;
