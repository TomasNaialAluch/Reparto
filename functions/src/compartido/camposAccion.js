// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Los datos que pide una acción del árbol: revisarlos, nombrarlos y reconocer si algo cambió. Lo usan el servidor (cuando el
// asistente prepara la acción) y la página (cuando la persona confirma: la tarjeta viaja por el navegador, así que se revisa de nuevo).

export const leerRuta = (obj, ruta) => (ruta === '' ? obj : String(ruta).split('.').reduce((o, p) => (o === null || o === undefined ? undefined : o[p]), obj));

/** Texto que identifica un renglón entero: si alguien lo cambió, la huella ya no coincide. No importa el orden de los campos. */
export const huella = (v) => {
  if (v === undefined || v === null) return 'null';
  if (Array.isArray(v)) return `[${v.map(huella).join(',')}]`;
  if (typeof v.toMillis === 'function') return `t${v.toMillis()}`;
  if (typeof v === 'object') return `{${Object.keys(v).filter((k) => v[k] !== undefined).sort().map((k) => `${k}:${huella(v[k])}`).join(',')}}`;
  return JSON.stringify(v);
};

/** Un aparato del equipo como se muestra para elegirlo. Sin la conexión ni la última vez, que cambia sola. */
export const aparatoParaElegir = (a) => ({ id: a.id, aparato: a.aparato || '', lugar: a.lugar || '', desde: new Date(a.desde || 0).toISOString().slice(0, 10) });

/** Una noticia de la publicidad como se muestra para elegirla. */
export const noticiaParaElegir = (n) => ({ id: n.id, titulo: n.titulo || '', fuente: n.fuente || '' });

/** Dónde está ahora el renglón que la persona vio: en su lugar, o corrido si se sacó otro. -1 si cambió o ya no está. */
export const ubicar = (lista = [], visto) => {
  if (lista[visto?.pos] !== undefined && huella(lista[visto.pos]) === visto.huella) return visto.pos;
  const iguales = lista.map((x, i) => (huella(x) === visto?.huella ? i : -1)).filter((i) => i >= 0);
  return iguales.length === 1 ? iguales[0] : -1;
};

const NUMEROS = { monto: 1e10, kg: 5000, numero: 1e9 };
const vacioDe = (v) => v === undefined || v === null || v === '';
const esFecha = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(new Date(`${v}T12:00:00Z`).getTime()) && new Date(`${v}T12:00:00Z`).toISOString().slice(0, 10) === v;
const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
const elegir = (opciones, v) => opciones.find((o) => o === v || sinTildes(o) === sinTildes(v));

/** Revisa un dato simple. Devuelve { valor } o { error }. Los que faltan y no son obligatorios devuelven { valor: undefined }. */
export const revisarCampo = (c, crudo, { hoy = '' } = {}) => {
  let v = crudo;
  if (vacioDe(v) && c.porDefecto !== undefined) v = c.porDefecto === 'hoy' ? hoy : c.porDefecto;
  if (v === '' && c.vacio && c.tipo === 'texto') return { valor: '' };
  if (vacioDe(v)) return c.opcional ? { valor: undefined } : { error: `Falta: ${c.nombre}.` };
  if (c.tipo === 'texto') {
    const t = String(v).trim();
    if (!t && !c.vacio) return { error: `Falta: ${c.nombre}.` };
    if (t.length < (c.minimo || 0)) return { error: `${c.nombre}: escribí al menos ${c.minimo} letras.` };
    return t.length > 1500 ? { error: `${c.nombre}: es demasiado largo.` } : { valor: t };
  }
  if (c.tipo in NUMEROS) {
    const n = typeof v === 'number' ? v : Number(v);
    const min = c.minimo ?? 0;
    if (typeof v === 'boolean' || !Number.isFinite(n)) return { error: `${c.nombre}: tiene que ser un número.` };
    if (n < min || (n === 0 && !c.cero && min === 0) || n > (c.maximo ?? NUMEROS[c.tipo])) return { error: `${c.nombre}: ${n} no es válido.` };
    return { valor: Math.round(n * 1000) / 1000 };
  }
  if (c.tipo === 'fecha') return esFecha(String(v)) ? { valor: String(v) } : { error: `${c.nombre}: la fecha no es válida (AAAA-MM-DD).` };
  if (c.tipo === 'hora') {
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(v));
    return m && +m[1] < 24 && +m[2] < 60 ? { valor: `${m[1].padStart(2, '0')}:${m[2]}` } : { error: `${c.nombre}: la hora tiene que ser como 08:00.` };
  }
  if (c.tipo === 'si_no') {
    if (v === true || v === 'true' || sinTildes(v) === 'si') return { valor: true };
    return v === false || v === 'false' || sinTildes(v) === 'no' ? { valor: false } : { error: `${c.nombre}: es sí o no.` };
  }
  if (c.tipo === 'opcion') {
    const o = elegir(c.opciones, typeof c.opciones[0] === 'number' ? Number(v) : v);
    return o === undefined ? { error: `${c.nombre}: tiene que ser una de estas: ${c.opciones.join(', ')}.` } : { valor: o };
  }
  if (c.tipo === 'varias') {
    const lista = (Array.isArray(v) ? v : String(v).split(',')).map((x) => elegir(c.opciones, x));
    if (lista.includes(undefined) || (!lista.length && !c.vacio && !c.opcional)) return { error: `${c.nombre}: elegí entre ${c.opciones.join(', ')}.` };
    return { valor: c.opciones.filter((o) => lista.includes(o)) };
  }
  return { error: `No sé leer "${c.nombre}".` };
};

const TIPOS_CON_ID = ['ref', 'item'];

/** Antes de guardar: que la tarjeta siga siendo válida. Tira con un mensaje entendible si algo no cierra. */
export const revisarDatos = (accion, datos, opciones) => {
  const revisar = (campos, d) => campos.forEach((c) => {
    const v = d?.[c.k];
    if (c.tipo === 'lista') {
      if (v !== undefined && !Array.isArray(v)) throw new Error(`${c.nombre}: no se entiende.`);
      if ((v || []).length < (c.opcional ? 0 : c.minimo || 0)) throw new Error(`Falta: ${c.nombre}.`);
      (v || []).forEach((fila) => revisar(c.campos, fila));
    } else if (TIPOS_CON_ID.includes(c.tipo)) {
      if (v === undefined && c.opcional) return;
      if (c.tipo === 'ref' ? !v?.id : !(v?.pos >= 0 && v?.huella)) throw new Error(`Falta: ${c.nombre}.`);
    } else {
      const { error } = revisarCampo(c, v, opciones);
      if (error) throw new Error(error);
    }
  });
  revisar(accion.campos, datos);
  if (accion.algunoDe && !accion.algunoDe.some((k) => datos?.[k] !== undefined)) throw new Error('No hay ningún cambio para guardar.');
};
