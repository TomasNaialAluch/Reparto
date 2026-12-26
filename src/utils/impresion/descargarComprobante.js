// Baja los comprobantes de una boleta como archivos para adjuntar a mano: imagen (WhatsApp) o PDF (mail e imprimir).
// Arma cada página en un marco fuera de pantalla, la "fotografía" con html-to-image y la guarda. Todo pasa en este equipo.

const limpiar = (t) => String(t || '').replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ').trim();
export const nombreDeArchivo = (datos, extra = '') => `Comprobante ${limpiar(datos.cliente)} ${limpiar(datos.fecha).replace(/\//g, '-')}${extra}`.trim();

const guardar = (blob, nombre) => {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url; a.download = nombre;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 4000);
};

/** Arma `html` en un marco invisible, espera fuentes e imágenes y llama a `trabajo(documento)`. */
const conMarco = async (html, ancho, alto, trabajo) => {
  const marco = document.createElement('iframe');
  marco.setAttribute('aria-hidden', 'true');
  Object.assign(marco.style, { position: 'fixed', left: '-10000px', top: '0', width: `${ancho}px`, height: `${alto}px`, border: '0' });
  document.body.appendChild(marco);
  try {
    const doc = marco.contentDocument;
    doc.open(); doc.write(html); doc.close();
    await new Promise((r) => { if (doc.readyState === 'complete') r(); else marco.onload = r; });
    try { await doc.fonts?.ready; } catch { /* sin fuentes que esperar */ }
    await Promise.all([...doc.images].map((i) => (i.complete ? null : new Promise((r) => { i.onload = r; i.onerror = r; }))));
    return await trabajo(doc);
  } finally {
    marco.remove();
  }
};

const fotografiar = async (elemento, escala) => {
  const { toCanvas } = await import('html-to-image');
  const fondo = elemento.ownerDocument.defaultView.getComputedStyle(elemento).backgroundColor;
  const backgroundColor = !fondo || fondo === 'rgba(0, 0, 0, 0)' || fondo === 'transparent' ? '#ffffff' : fondo;
  // Dos pasadas: la primera deja que el navegador cargue e incruste las fuentes e imágenes; la segunda es la buena.
  await toCanvas(elemento, { pixelRatio: 1, backgroundColor, cacheBust: false });
  return toCanvas(elemento, { pixelRatio: escala, backgroundColor, cacheBust: false, width: elemento.offsetWidth, height: elemento.offsetHeight });
};

/** WhatsApp: una imagen PNG por página (casi siempre una sola). */
export const descargarImagenes = async (paginas, nombreBase) => {
  for (let i = 0; i < paginas.length; i += 1) {
    const { html, ancho, alto } = paginas[i];
    const canvas = await conMarco(html, ancho, alto, (doc) => fotografiar(doc.body, 1));
    const blob = await new Promise((r) => canvas.toBlob(r, 'image/png'));
    guardar(blob, `${nombreBase}${paginas.length > 1 ? ` (${i + 1} de ${paginas.length})` : ''}.png`);
    if (i < paginas.length - 1) await new Promise((r) => setTimeout(r, 400)); // que el navegador no junte las bajadas
  }
};

/**
 * PDF a partir de los bloques `selector` de la página. `hoja`: tamaño de la página en mm.
 * `porPagina`: cuántos bloques entran por página (la impresión lleva dos medias hojas por A4 vertical).
 */
export const descargarPdf = async ({ html, ancho, alto, selector, hoja, altoBloqueMm, porPagina = 1 }, nombreBase) => {
  const { jsPDF } = await import('jspdf');
  const imagenes = await conMarco(html, ancho, alto, async (doc) => {
    const salida = [];
    for (const el of doc.querySelectorAll(selector)) salida.push((await fotografiar(el, 2)).toDataURL('image/jpeg', 0.95));
    return salida;
  });
  const pdf = new jsPDF({ orientation: hoja[0] > hoja[1] ? 'landscape' : 'portrait', unit: 'mm', format: hoja });
  imagenes.forEach((img, i) => {
    const posicion = i % porPagina;
    if (i > 0 && posicion === 0) pdf.addPage(hoja, hoja[0] > hoja[1] ? 'landscape' : 'portrait');
    pdf.addImage(img, 'JPEG', 0, posicion * altoBloqueMm, hoja[0], altoBloqueMm);
  });
  guardar(pdf.output('blob'), `${nombreBase}.pdf`);
};

/** Imprimir y mail: una imagen PNG por cada bloque `selector` (cada media hoja), con el mismo diseño que el PDF. */
export const descargarImagenesDeBloques = async ({ html, ancho, alto, selector }, nombreBase) => {
  const bloques = await conMarco(html, ancho, alto, async (doc) => {
    const salida = [];
    for (const el of doc.querySelectorAll(selector)) {
      const canvas = await fotografiar(el, 2);
      salida.push(await new Promise((r) => canvas.toBlob(r, 'image/png')));
    }
    return salida;
  });
  for (let i = 0; i < bloques.length; i += 1) {
    guardar(bloques[i], `${nombreBase}${bloques.length > 1 ? ` (${i + 1} de ${bloques.length})` : ''}.png`);
    if (i < bloques.length - 1) await new Promise((r) => setTimeout(r, 400));
  }
};

/** WhatsApp: las mismas imágenes PNG, pero en base64, para mandarlas al servidor. */
export const imagenesEnBase64 = async (paginas) => {
  const salida = [];
  for (const { html, ancho, alto } of paginas) {
    const canvas = await conMarco(html, ancho, alto, (doc) => fotografiar(doc.body, 1));
    salida.push(canvas.toDataURL('image/png'));
  }
  return salida;
};
