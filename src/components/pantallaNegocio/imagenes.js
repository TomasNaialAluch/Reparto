// Capturas, fotos y cortes que usan las escenas, por nombre de archivo.
export const IMAGENES = Object.fromEntries(Object.entries(import.meta.glob('../../assets/pantalla/*.webp', { eager: true, query: '?url', import: 'default' }))
  .map(([ruta, url]) => [ruta.split('/').pop().replace('.webp', ''), url]));

/** Trae las imágenes de las escenas que se van a ver, para que no aparezcan a medio cargar. */
export const precargar = (escenas) => escenas
  .flatMap((e) => [...(e.pasos || []).map((p) => p.img), ...(e.fotos || []), ...(e.productos || []).map(([img]) => img)])
  .forEach((n) => { new Image().src = IMAGENES[n]; });
