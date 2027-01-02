// Titulares para el widget de noticias del Inicio. Son para la gente del negocio, no para los clientes: por eso no se
// filtran malas noticias ni aumentos, como sí hace la segunda pantalla. Sin IA y sin claves: el titular sale tal cual del diario.
import { notasRss } from './publicidadDatos.js';

const HORA = 3600e3;
const LN = 'https://www.lanacion.com.ar/arc/outboundfeeds/rss/category';
const CARNE = /\bcarnes?\b|c[aá]rnic|carnicer|vacun|bovin|porcin|cerdo|bondiola|asado\b|novill|terner|\bvacas?\b|hacienda|ganader|frigor[ií]fic|faena|feedlot|matadero|\bpollos?\b|av[ií]col|mercado agroganadero/i;
const MERCADO = /d[oó]lar|inflaci|precio|\btasas?\b|\bbancos?\b|\bbonos?\b|acciones|exporta|importa|retenci|arancel|impuest|salari|paritari|mercado|riesgo pa[ií]s|econom|consumo|tarifa|combustible|nafta|gasoil|reservas|\bfmi\b|inversi|\bpymes?\b|ventas|\barca\b|deuda|cr[eé]dito|comercio|industria/i;
const RELLENO = /quiniela|hor[oó]scopo|loter[ií]a|quini 6|\bloto\b|sorteo|^clima |pron[oó]stico del tiempo/i;

// `horas`: hasta cuándo una nota sigue siendo actual. Del rubro salen pocas por día, por eso duran más.
export const TEMAS = {
  carne: {
    horas: 10 * 24, solo: CARNE,
    fuentes: [
      { nombre: 'Bichos de Campo', url: 'https://bichosdecampo.com/?s=carne&feed=rss2' },
      { nombre: 'Infocampo', url: 'https://www.infocampo.com.ar/?s=carne&feed=rss2' },
      { nombre: 'La Nación', url: `${LN}/economia/campo/?outputType=xml` },
    ],
  },
  mercado: {
    horas: 48, solo: MERCADO,
    fuentes: [
      { nombre: 'Ámbito', url: 'https://www.ambito.com/rss/pages/economia.xml' },
      { nombre: 'La Nación', url: `${LN}/economia/?outputType=xml` },
    ],
  },
  politica: {
    horas: 48, solo: null,
    fuentes: [
      { nombre: 'Ámbito', url: 'https://www.ambito.com/rss/pages/politica.xml' },
      { nombre: 'La Nación', url: `${LN}/politica/?outputType=xml` },
    ],
  },
};
const POR_TEMA = 6;
const AGENTE = 'inicio-negocio/1.0';
const nuevas = (a, b) => b.fecha - a.fecha;

/** Las más nuevas, alternando de medio para que uno solo no tape a los otros. */
export const elegir = (porMedio, cuantas = POR_TEMA) => {
  const listas = porMedio.map((l) => [...l].sort(nuevas));
  const elegidas = [];
  for (let i = 0; elegidas.length < cuantas && listas.some((l) => l[i]); i += 1) elegidas.push(...listas.map((l) => l[i]).filter(Boolean).sort(nuevas));
  return elegidas.slice(0, cuantas).sort(nuevas);
};

/** Devuelve { generado, temas: { carne: [...], … } } solo con los temas que se pudieron leer, o null si no anduvo ninguno. */
export const armarNoticiasInicio = async ({ ahora, buscar = fetch, avisar = () => {} }) => {
  const usados = new Set(); // una nota no se repite en dos temas
  const bajados = await Promise.all(Object.entries(TEMAS).map(async ([tema, { horas, solo, fuentes }]) => [tema, await Promise.all(fuentes.map(async (f) => {
    try {
      const r = await buscar(f.url, { headers: { 'User-Agent': AGENTE }, signal: AbortSignal.timeout(15000) });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return notasRss(await r.text(), f.nombre).filter((n) => ahora - n.fecha < horas * HORA && n.fecha <= ahora + HORA
        && !RELLENO.test(n.titulo) && (!solo || solo.test(n.titulo)));
    } catch (e) { avisar(f.nombre, e); return []; }
  }))]));
  const temas = {};
  for (const [tema, porMedio] of bajados) {
    const notas = elegir(porMedio.map((l) => l.filter((n) => !usados.has(n.id))));
    notas.forEach((n) => usados.add(n.id));
    if (notas.length) temas[tema] = notas.map(({ id, titulo, link, fuente, fecha }) => ({ id, titulo, link, fuente, fecha }));
  }
  return Object.keys(temas).length ? { generado: ahora, temas } : null;
};
