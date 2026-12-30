import React, { useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from '../../../firebase/config';
import logoBlanco from '../../../assets/facturacion/logo-trinidad-blanco.png';
import { datosComprobante, pesos } from '../../../utils/comprobanteNoFiscal';
import { textoTelefono } from '../../../utils/whatsapp';
import { fuentesComprobanteCss } from '../../../utils/impresion/fuentesComprobante';
import { htmlComprobanteWhatsapp, htmlComprobanteMail, MEDIDAS } from '../../../utils/impresion/htmlComprobanteColor';
import { descargarPdf, imagenesEnBase64, nombreDeArchivo } from '../../../utils/impresion/descargarComprobante';
import { imprimirComprobante } from '../../facturacion/boletas/imprimirComprobante';
import { enlaceMail, opcionesDeEnvio } from './comprobanteCelu';

const enviarPorWhatsApp = httpsCallable(functions, 'enviarBoleta', { timeout: 60000 });
const abs = (url) => new URL(url, window.location.href).href;
const cuantas = (html, clase) => Math.max(1, (html.match(new RegExp(`class="${clase}"`, 'g')) || []).length);

// Después de confirmar una boleta o una factura: qué se hace con el comprobante.
// Nada sale solo: imprimir y bajar el PDF son locales, y el WhatsApp pide confirmar el número antes de mandar.
// `boletaId`: la boleta propia (colección boletas_venta).
// `conFactura`: además se emitió una factura; se aclara que esto es el comprobante de la boleta y no la factura.
const Opciones = ({ boletaId, conFactura }) => {
  const [datos, setDatos] = useState(null); // { boleta, ficha, telefonoPedido }
  const [problema, setProblema] = useState('');
  const [modo, setModo] = useState(null); // null | 'whatsapp'
  const [telefono, setTelefono] = useState('');
  const [trabajando, setTrabajando] = useState('');
  const [resultado, setResultado] = useState(null); // { ok, texto }
  const [enviado, setEnviado] = useState(false);
  const raiz = useRef(null);

  useEffect(() => {
    let vivo = true;
    (async () => {
      try {
        const sb = await getDoc(doc(db, 'boletas_venta', boletaId));
        if (!sb.exists()) { if (vivo) setProblema('No encuentro la boleta para armar el comprobante.'); return; }
        const boleta = { id: sb.id, ...sb.data() };
        const sf = boleta.clienteId ? await getDoc(doc(db, 'contactos', boleta.clienteId)) : null;
        const sp = boleta.pedidoId ? await getDoc(doc(db, 'pedidos', boleta.pedidoId)).catch(() => null) : null;
        if (vivo) setDatos({ boleta, ficha: sf?.exists() ? { id: sf.id, ...sf.data() } : null, telefonoPedido: String(sp?.data?.()?.telefono || '') });
      } catch (e) {
        console.error(e);
        if (vivo) setProblema('No pude leer la boleta. Probá de nuevo.');
      }
    })();
    return () => { vivo = false; };
  }, [boletaId]);

  const { boleta, ficha, telefonoPedido } = datos || {};
  const opciones = useMemo(() => (datos ? opcionesDeEnvio(ficha, telefonoPedido) : { telefonos: [], mail: '' }), [datos, ficha, telefonoPedido]);
  const comprobante = useMemo(
    () => (datos ? datosComprobante(boleta, { direccionCliente: ficha?.domicilioFiscal || ficha?.fiscal?.domicilioFiscal || '' }) : null),
    [datos, boleta, ficha],
  );

  // Al aparecer (y al abrirse la confirmación de WhatsApp) se trae a la vista: está debajo de la tarjeta recién confirmada.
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

  const abrirWhatsApp = () => {
    setResultado(null);
    // Con un solo número va elegido; con varios, lo elige la persona.
    setTelefono(opciones.telefonos.length === 1 ? opciones.telefonos[0].normal : '');
    setModo('whatsapp');
  };
  const mandarWhatsApp = async () => {
    setTrabajando('whatsapp'); setResultado(null);
    let mandadas = 0;
    let total = 0;
    try {
      const logo = abs(logoBlanco);
      const paginas = htmlComprobanteWhatsapp(comprobante, { logo, fuentesCss: fuentesComprobanteCss() }).map((html) => ({ html, ...MEDIDAS.whatsapp }));
      total = paginas.length;
      for (const imagen of await imagenesEnBase64(paginas)) {
        await enviarPorWhatsApp({ telefono, imagen, texto: `Comprobante de venta de ${comprobante.cliente}` });
        mandadas += 1;
      }
      const a = opciones.telefonos.find((t) => t.normal === telefono);
      setEnviado(true);
      setResultado({ ok: true, texto: `Listo, se mandó por WhatsApp al ${a ? textoTelefono(a) : telefono}.` });
      setModo(null);
    } catch (e) {
      console.error(e);
      const parte = mandadas ? `Salieron ${mandadas} de ${total} imágenes. ` : '';
      setResultado({ ok: false, texto: parte + (e?.code === 'functions/not-found' || e?.code === 'functions/unavailable'
        ? 'El envío por WhatsApp todavía no está activado en el servidor.'
        : (e?.message || 'No se pudo mandar. Probá de nuevo.')) });
    } finally { setTrabajando(''); }
  };

  const mandarMail = async () => {
    setTrabajando('mail'); setResultado(null);
    try {
      const logo = abs(logoBlanco);
      const html = htmlComprobanteMail(comprobante, { logo, fuentesCss: fuentesComprobanteCss() });
      await descargarPdf({ html, ancho: MEDIDAS.mail.ancho, alto: cuantas(html, 'sheet') * MEDIDAS.mail.alto, selector: '.sheet', hoja: [210, 148.5], altoBloqueMm: 148.5, porPagina: 1 }, nombreDeArchivo(comprobante));
      if (opciones.mail) window.location.href = enlaceMail({ mail: opciones.mail, cliente: comprobante.cliente, fecha: comprobante.fecha });
      setResultado({ ok: true, texto: opciones.mail ? 'Se bajó el PDF. En el mail, adjuntalo y mandalo.' : 'Se bajó el PDF. Este cliente no tiene mail en la ficha: adjuntalo a mano.' });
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
        <button type="button" className="cq__btn" disabled={!!trabajando || !opciones.telefonos.length} onClick={abrirWhatsApp}>
          <b>WhatsApp</b><span>{opciones.telefonos.length ? 'Imagen al celular del cliente' : 'Sin celular en la ficha'}</span>
        </button>
        <button type="button" className="cq__btn" disabled={!!trabajando} onClick={mandarMail}>
          <b>{trabajando === 'mail' ? 'Armando…' : 'Mail'}</b><span>{opciones.mail ? `PDF para ${opciones.mail}` : 'Baja el PDF'}</span>
        </button>
        <button type="button" className="cq__btn" disabled title="Se activa cuando esté lista la segunda pantalla del local">
          <b>Pantalla del local</b><span>Próximamente</span>
        </button>
      </div>
      {modo === 'whatsapp' && (
        <div className="cq__confirma" role="group" aria-label="Confirmar el envío por WhatsApp">
          <p>{enviado ? 'Ya lo mandaste. ¿Lo mando otra vez?' : '¿A qué número lo mando?'} <b>{comprobante.cliente}</b>, total <b>{pesos(comprobante.total)}</b>.</p>
          {opciones.telefonos.map((t) => (
            <label key={t.normal} className="cq__tel">
              <input type="radio" name={`tel-${boletaId}`} checked={telefono === t.normal} onChange={() => setTelefono(t.normal)} />
              <span>{textoTelefono(t)}</span>
            </label>
          ))}
          <div className="as-botones">
            <button type="button" className="as-btn as-btn--ok" disabled={!telefono || trabajando === 'whatsapp'} onClick={mandarWhatsApp}>
              {trabajando === 'whatsapp' ? 'Mandando…' : 'Mandar'}
            </button>
            <button type="button" className="as-btn as-btn--no" disabled={trabajando === 'whatsapp'} onClick={() => setModo(null)}>Cancelar</button>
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
