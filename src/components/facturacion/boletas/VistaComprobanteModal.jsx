// Vista previa de los comprobantes de una boleta, con sus datos reales: imprimir, WhatsApp, mail y link digital.
// Es solo para MIRAR cómo queda cada versión: acá no se envía ni se genera nada.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { httpsCallable } from 'firebase/functions';
import { doc, getDoc } from 'firebase/firestore';
import { db, functions } from '../../../firebase/config';
import { telefonosConNombre, textoTelefono, normalizarTelefonoAR } from '../../../utils/whatsapp';
import logoNegro from '../../../assets/facturacion/logo-trinidad-negro.png';
import logoBlanco from '../../../assets/facturacion/logo-trinidad-blanco.png';
import { datosComprobante } from '../../../utils/comprobanteNoFiscal';
import { boletaParaPantalla } from '../../../utils/pantallaNegocio';
import { mostrarBoletaEnPantalla } from '../../../hooks/usePantallaNegocio';
import { htmlComprobanteImpreso } from '../../../utils/impresion/htmlComprobante';
import { htmlComprobanteWhatsapp, htmlComprobanteMail, htmlComprobanteDigital, MEDIDAS } from '../../../utils/impresion/htmlComprobanteColor';
import { fuentesComprobanteCss } from '../../../utils/impresion/fuentesComprobante';
import { descargarImagenes, descargarImagenesDeBloques, descargarPdf, imagenesEnBase64, nombreDeArchivo } from '../../../utils/impresion/descargarComprobante';

const enviarPorWhatsApp = httpsCallable(functions, 'enviarBoleta', { timeout: 60000 });

const abs = (url) => new URL(url, window.location.href).href;
const cuantas = (html, clase) => Math.max(1, (html.match(new RegExp(`class="${clase}"`, 'g')) || []).length);

const VERSIONES = [
  { id: 'imprimir', titulo: 'Imprimir', sub: 'Blanco y negro',
    texto: 'Media hoja A4, en blanco y negro, arriba de una hoja vertical. Se imprime con el botón "Imprimir comprobante" o se baja en PDF.' },
  { id: 'whatsapp', titulo: 'WhatsApp', sub: 'Imagen vertical, a color',
    texto: 'Imagen vertical a color con la tarjeta 3D. La podés bajar para adjuntarla a mano. También se la podés mandar al cliente por WhatsApp desde el número del bot, con una confirmación antes.' },
  { id: 'mail', titulo: 'Mail', sub: 'Media hoja horizontal, a color',
    texto: 'Media hoja A4 horizontal, a color, con la tarjeta 3D. La podés bajar en PDF para adjuntarla a un mail. Más adelante se va a poder mandar desde acá.' },
  { id: 'digital', titulo: 'Link digital', sub: 'Página animada, a color',
    texto: 'Página animada para abrir en el celular. Más adelante se va a generar un link único para cada boleta. Acá se anima siempre; para el cliente, solo la primera vez que la abre.' },
];

/** Arma, para una versión, la lista de páginas HTML y el tamaño de cada una. */
const armar = (version, datos, fuentesCss) => {
  const colorLogo = abs(logoBlanco);
  if (version === 'imprimir') {
    const html = htmlComprobanteImpreso(datos, { logo: abs(logoNegro), fuentesCss });
    return [{ html, ancho: 794, alto: cuantas(html, 'hoja') * 561, pdf: { selector: '.hoja', hoja: [210, 297], altoBloqueMm: 148.5, porPagina: 2 } }];
  }
  if (version === 'whatsapp') return htmlComprobanteWhatsapp(datos, { logo: colorLogo, fuentesCss }).map((html) => ({ html, ...MEDIDAS.whatsapp }));
  if (version === 'mail') {
    const html = htmlComprobanteMail(datos, { logo: colorLogo, fuentesCss });
    return [{ html, ancho: MEDIDAS.mail.ancho, alto: cuantas(html, 'sheet') * MEDIDAS.mail.alto, pdf: { selector: '.sheet', hoja: [210, 148.5], altoBloqueMm: 148.5, porPagina: 1 } }];
  }
  return [{ html: htmlComprobanteDigital(datos, { logo: colorLogo, fuentesCss, siempre: true }), ...MEDIDAS.digital }];
};

export default function VistaComprobanteModal({ boleta, ficha, onCerrar }) {
  const [version, setVersion] = useState('imprimir');
  const [pagina, setPagina] = useState(0);
  const [repeticion, setRepeticion] = useState(0);
  const [caja, setCaja] = useState({ w: 0, h: 0 });
  const [enPantalla, setEnPantalla] = useState(''); // '' | 'si' | 'no' (la pantalla del cliente no está abierta)
  const [bajando, setBajando] = useState(false);
  const [errorBajada, setErrorBajada] = useState('');
  const cajaRef = useRef(null);
  const [confirmando, setConfirmando] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [resultadoEnvio, setResultadoEnvio] = useState(null); // { ok, texto }
  const [telefonoElegido, setTelefonoElegido] = useState('');
  // El celular del pedido de donde salió la boleta (entró por WhatsApp), aunque se haya facturado a Consumidor final.
  // Solo se lee: no se guarda en ninguna ficha.
  const [telefonoPedido, setTelefonoPedido] = useState('');
  useEffect(() => {
    let vigente = true;
    setTelefonoPedido('');
    if (boleta?.pedidoId) {
      getDoc(doc(db, 'pedidos', boleta.pedidoId))
        .then((s) => { if (vigente) setTelefonoPedido(String(s.data()?.telefono || '')); })
        .catch(() => {});
    }
    return () => { vigente = false; };
  }, [boleta?.pedidoId]);
  const telefonos = useMemo(() => {
    const lista = [
      ...(telefonoPedido ? [{ numero: telefonoPedido, nombre: 'del pedido' }] : []),
      ...telefonosConNombre(ficha),
    ].map((t) => ({ ...t, normal: normalizarTelefonoAR(t.numero) })).filter((t) => t.normal);
    const vistos = new Set();
    return lista.filter((t) => !vistos.has(t.normal) && vistos.add(t.normal));
  }, [ficha, telefonoPedido]);

  const datos = useMemo(
    () => datosComprobante(boleta, { direccionCliente: ficha?.domicilioFiscal || ficha?.fiscal?.domicilioFiscal || '' }),
    [boleta, ficha],
  );
  const fuentesCss = useMemo(() => fuentesComprobanteCss(), []);
  const paginas = useMemo(() => armar(version, datos, fuentesCss), [version, datos, fuentesCss]);
  const actual = paginas[Math.min(pagina, paginas.length - 1)];

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [onCerrar]);

  useEffect(() => {
    const el = cajaRef.current;
    if (!el) return undefined;
    const medir = () => setCaja({ w: el.clientWidth, h: el.clientHeight });
    medir();
    const ro = new ResizeObserver(medir);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const escala = caja.w && caja.h ? Math.min(caja.w / actual.ancho, caja.h / actual.alto, 1) : 0;
  const info = VERSIONES.find((v) => v.id === version);

  const descargar = async () => {
    setBajando(true); setErrorBajada('');
    try {
      const nombre = nombreDeArchivo(datos);
      if (version === 'whatsapp') await descargarImagenes(paginas, nombre);
      else await descargarPdf({ ...paginas[0], ...paginas[0].pdf }, nombre);
    } catch (e) {
      console.error(e);
      setErrorBajada('No se pudo armar el archivo. Probá de nuevo.');
    } finally { setBajando(false); }
  };
  const descargarComoImagen = async () => {
    setBajando(true); setErrorBajada('');
    try {
      await descargarImagenesDeBloques({ ...paginas[0], ...paginas[0].pdf }, nombreDeArchivo(datos));
    } catch (e) {
      console.error(e);
      setErrorBajada('No se pudo armar la imagen. Probá de nuevo.');
    } finally { setBajando(false); }
  };
  const abrirConfirmacion = () => {
    setResultadoEnvio(null);
    setTelefonoElegido((actual) => (telefonos.some((t) => t.normal === actual) ? actual : telefonos[0]?.normal || ''));
    setConfirmando(true);
  };
  const enviar = async () => {
    setEnviando(true); setResultadoEnvio(null);
    try {
      const imagenes = await imagenesEnBase64(paginas);
      for (const imagen of imagenes) {
        await enviarPorWhatsApp({ telefono: telefonoElegido, imagen, texto: `Comprobante de venta de ${datos.cliente}` });
      }
      setResultadoEnvio({ ok: true, texto: 'Listo, se envió por WhatsApp.' });
      setConfirmando(false);
    } catch (e) {
      console.error(e);
      setResultadoEnvio({ ok: false, texto: e?.code === 'functions/not-found' || e?.code === 'functions/unavailable'
        ? 'El envío todavía no está activado en el servidor. Descargá la imagen y mandala a mano.'
        : (e?.message || 'No se pudo enviar. Probá de nuevo.') });
    } finally { setEnviando(false); }
  };
  const textoBajar = version === 'whatsapp' ? (paginas.length > 1 ? `Descargar las ${paginas.length} imágenes` : 'Descargar imagen') : 'Descargar PDF';

  return createPortal(
    <div className="vc-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="vc" role="dialog" aria-modal="true" aria-labelledby="vc-titulo">
        <header className="vc-cab">
          <div>
            <h2 id="vc-titulo">Comprobante de {boleta.clienteNombre}</h2>
            <p>Así queda cada versión con los datos de esta boleta.</p>
          </div>
          <div className="vc-acciones">
            {version !== 'digital' && (
              <button type="button" className="vc-bajar" disabled={bajando} onClick={descargar}>
                <svg className="vc-bajar-ico" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 16h12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>{bajando ? 'Preparando el archivo…' : textoBajar}</span>
              </button>
            )}
            {(version === 'imprimir' || version === 'mail') && (
              <button type="button" className="vc-bajar vc-bajar--sec" disabled={bajando} onClick={descargarComoImagen}>
                <svg className="vc-bajar-ico" viewBox="0 0 20 20" width="18" height="18" aria-hidden="true" focusable="false"><path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 16h12" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
                <span>Descargar imagen</span>
              </button>
            )}
            {!datos.anulada && (
              <button type="button" className="vc-bajar vc-bajar--sec" onClick={async () => setEnPantalla((await mostrarBoletaEnPantalla(boletaParaPantalla(boleta))) ? 'si' : 'no')}
                title="Si la pantalla del cliente está abierta, muestra esta boleta y dice el total">
                <span>Mostrar en la pantalla</span>
              </button>
            )}
            <button type="button" className="fz-btn fz-btn--sec" onClick={onCerrar}>Cerrar</button>
          </div>
        </header>
        {enPantalla && (
          <p className="vc-aviso" role="status">{enPantalla === 'si'
            ? 'La boleta se está viendo en la pantalla del cliente.'
            : 'La pantalla del cliente no está abierta. Abrila desde Herramientas > Pantalla del negocio y volvé a tocar el botón.'}</p>
        )}
        <p className="vc-aviso">Podés <b>descargar</b> cada versión para adjuntarla a mano. Solo la imagen de <b>WhatsApp</b> se puede enviar desde acá, y siempre te pregunto antes.</p>
        <div className="vc-cuerpo">
          <nav className="vc-tabs" aria-label="Versiones del comprobante">
            {VERSIONES.map((v) => (
              <button key={v.id} type="button" className={`vc-tab${v.id === version ? ' vc-tab--on' : ''}`} aria-pressed={v.id === version}
                onClick={() => { setVersion(v.id); setPagina(0); }}>
                <b>{v.titulo}</b><span>{v.sub}</span>
              </button>
            ))}
          </nav>
          <section className="vc-vista">
            <p className="vc-texto">{info.texto}</p>
            <div className="vc-caja" ref={cajaRef}>
              {escala > 0 && (
                <div className="vc-marco" style={{ width: actual.ancho * escala, height: actual.alto * escala }}>
                  <iframe key={`${version}:${pagina}:${repeticion}`} title={`Comprobante, versión ${info.titulo}`} sandbox="allow-scripts allow-same-origin"
                    srcDoc={actual.html} width={actual.ancho} height={actual.alto}
                    style={{ width: actual.ancho, height: actual.alto, transform: `scale(${escala})` }} />
                </div>
              )}
            </div>
            <div className="vc-pie">
              {paginas.length > 1 && (
                <span className="vc-pag">
                  <button type="button" className="fz-btn fz-btn--sec" disabled={pagina === 0} onClick={() => setPagina(pagina - 1)}>←</button>
                  Imagen {pagina + 1} de {paginas.length}
                  <button type="button" className="fz-btn fz-btn--sec" disabled={pagina >= paginas.length - 1} onClick={() => setPagina(pagina + 1)}>→</button>
                </span>
              )}
              {version === 'whatsapp' && (
                <button type="button" className="fz-btn" disabled={enviando || !telefonos.length} onClick={abrirConfirmacion}
                  title={telefonos.length ? '' : 'La ficha del cliente no tiene un celular válido'}>Enviar por WhatsApp</button>
              )}
              {errorBajada && <span className="vc-error" role="alert">{errorBajada}</span>}
              {version === 'whatsapp' && !telefonos.length && <span className="vc-error">La ficha no tiene un celular válido para WhatsApp.</span>}
              {version === 'whatsapp' && resultadoEnvio && (
                <span className={resultadoEnvio.ok ? 'vc-ok' : 'vc-error'} role="status">{resultadoEnvio.texto}</span>
              )}
              {version === 'digital' && <button type="button" className="fz-btn fz-btn--sec" onClick={() => setRepeticion(repeticion + 1)}>Ver la animación de nuevo</button>}
            </div>
          </section>
        </div>
      </div>
      {confirmando && (
        <div className="vc-confirma" role="alertdialog" aria-modal="true" aria-labelledby="vc-conf-titulo">
          <div className="vc-confirma-caja">
            <h3 id="vc-conf-titulo">¿Mandar el comprobante por WhatsApp?</h3>
            <p>Esto envía un <b>mensaje real</b> a <b>{datos.cliente}</b> con la imagen del comprobante, desde el número del bot.</p>
            {telefonos.length > 1 ? (
              <fieldset className="vc-tels">
                <legend>¿A qué número?</legend>
                {telefonos.map((t) => (
                  <label key={t.normal}><input type="radio" name="vc-tel" checked={telefonoElegido === t.normal} onChange={() => setTelefonoElegido(t.normal)} /> {textoTelefono(t)}</label>
                ))}
              </fieldset>
            ) : <p>Número: <b>{textoTelefono(telefonos[0])}</b></p>}
            <p className="vc-nota">Solo llega si el cliente te escribió en las últimas 24 horas.</p>
            <div className="cb-pie">
              <button type="button" className="fz-btn fz-btn--sec" disabled={enviando} onClick={() => setConfirmando(false)}>Cancelar</button>
              <button type="button" className="fz-btn" disabled={enviando || !telefonoElegido} onClick={enviar}>{enviando ? 'Enviando…' : 'Sí, enviar'}</button>
            </div>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
