// Vista previa de los comprobantes de una boleta, con sus datos reales: imprimir, WhatsApp, mail y link digital.
// Es solo para MIRAR cómo queda cada versión: acá no se envía ni se genera nada.
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import logoNegro from '../../../assets/facturacion/logo-trinidad-negro.png';
import logoDorado from '../../../assets/facturacion/logo-trinidad-dorado.png';
import { datosComprobante } from '../../../utils/comprobanteNoFiscal';
import { htmlComprobanteImpreso } from '../../../utils/impresion/htmlComprobante';
import { htmlComprobanteWhatsapp, htmlComprobanteMail, htmlComprobanteDigital, MEDIDAS } from '../../../utils/impresion/htmlComprobanteColor';
import { fuentesComprobanteCss } from '../../../utils/impresion/fuentesComprobante';
import { descargarImagenes, descargarPdf, nombreDeArchivo } from '../../../utils/impresion/descargarComprobante';

const abs = (url) => new URL(url, window.location.href).href;
const cuantas = (html, clase) => Math.max(1, (html.match(new RegExp(`class="${clase}"`, 'g')) || []).length);

const VERSIONES = [
  { id: 'imprimir', titulo: 'Imprimir', sub: 'Blanco y negro',
    texto: 'Media hoja A4, en blanco y negro, arriba de una hoja vertical. Se imprime con el botón "Imprimir comprobante" o se baja en PDF.' },
  { id: 'whatsapp', titulo: 'WhatsApp', sub: 'Imagen vertical, a color',
    texto: 'Imagen vertical a color con la tarjeta 3D. La podés bajar para adjuntarla a mano. Más adelante la va a mandar el bot al número de la ficha del cliente, siempre con una confirmación antes.' },
  { id: 'mail', titulo: 'Mail', sub: 'Media hoja horizontal, a color',
    texto: 'Media hoja A4 horizontal, a color, con la tarjeta 3D. La podés bajar en PDF para adjuntarla a un mail. Más adelante se va a poder mandar desde acá.' },
  { id: 'digital', titulo: 'Link digital', sub: 'Página animada, a color',
    texto: 'Página animada para abrir en el celular. Más adelante se va a generar un link único para cada boleta. Acá se anima siempre; para el cliente, solo la primera vez que la abre.' },
];

/** Arma, para una versión, la lista de páginas HTML y el tamaño de cada una. */
const armar = (version, datos, fuentesCss) => {
  const colorLogo = abs(logoDorado);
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
  const [bajando, setBajando] = useState(false);
  const [errorBajada, setErrorBajada] = useState('');
  const cajaRef = useRef(null);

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
  const textoBajar = version === 'whatsapp' ? (paginas.length > 1 ? `Descargar las ${paginas.length} imágenes` : 'Descargar imagen') : 'Descargar PDF';

  return createPortal(
    <div className="vc-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) onCerrar(); }}>
      <div className="vc" role="dialog" aria-modal="true" aria-labelledby="vc-titulo">
        <header className="vc-cab">
          <div>
            <h2 id="vc-titulo">Comprobante de {boleta.clienteNombre}</h2>
            <p>Así queda cada versión con los datos de esta boleta.</p>
          </div>
          <button type="button" className="fz-btn fz-btn--sec" onClick={onCerrar}>Cerrar</button>
        </header>
        <p className="vc-aviso">Podés <b>descargar</b> cada versión para adjuntarla a mano. Desde acá todavía <b>no se envía</b> nada.</p>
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
              {version !== 'digital' && (
                <button type="button" className="fz-btn" disabled={bajando} onClick={descargar}>{bajando ? 'Preparando el archivo…' : textoBajar}</button>
              )}
              {errorBajada && <span className="vc-error" role="alert">{errorBajada}</span>}
              {version === 'digital' && <button type="button" className="fz-btn fz-btn--sec" onClick={() => setRepeticion(repeticion + 1)}>Ver la animación de nuevo</button>}
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
