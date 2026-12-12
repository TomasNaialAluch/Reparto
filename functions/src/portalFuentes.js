// Fuentes del portal de Noticias: titulares (RSS de diarios) y Boca (ESPN). Todas públicas y sin clave.
// No toca nada del bot. Si una fuente falla, el resto se devuelve igual.
export const DIARIOS = [
  { nombre: 'Ámbito', url: 'https://www.ambito.com/rss/pages/home.xml' },
  { nombre: 'La Nación', url: 'https://www.lanacion.com.ar/arc/outboundfeeds/rss/?outputType=xml' },
  { nombre: 'Clarín', url: 'https://www.clarin.com/rss/politica/' },
];

const ESPN = 'https://site.api.espn.com/apis';
const BOCA_ID = '5';
const RELLENO = /quiniela|hor[oó]scopo|loter[ií]a|quini 6|loto\b|sorteo/i;

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const limpiar = (s = '') =>
  s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (todo, e) => {
      if (e[0] !== '#') return ENTIDADES[e.toLowerCase()] ?? todo;
      const n = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
      return n <= 0x10ffff ? String.fromCodePoint(n) : todo;
    })
    .trim();

export const leerRss = (xml, diario) =>
  xml
    .split(/<item[\s>]/)
    .slice(1)
    .map((item) => {
      const campo = (t) => limpiar(item.match(new RegExp(`<${t}[^>]*>([\\s\\S]*?)</${t}>`))?.[1]);
      const fecha = Date.parse(campo('pubDate'));
      return { titulo: campo('title'), link: campo('link'), fecha: fecha || 0, diario };
    })
    .filter((n) => n.titulo && /^https?:\/\//.test(n.link) && !RELLENO.test(n.titulo));

/** Las `cuantas` más nuevas, primero una por diario para que no tape uno solo a los otros. */
export const elegirNoticias = (porDiario, cuantas = 3) => {
  const nuevas = (a, b) => b.fecha - a.fecha;
  const listas = porDiario.map((l) => [...l].sort(nuevas));
  const primeras = listas.map((l) => l[0]).filter(Boolean);
  const resto = listas.flatMap((l) => l.slice(1)).sort(nuevas);
  return [...primeras.sort(nuevas), ...resto].slice(0, cuantas);
};

const tanteador = (c) => (typeof c?.score === 'object' ? c.score?.displayValue : c?.score) ?? null;

export const leerPartido = (evento) => {
  const comp = evento?.competitions?.[0];
  if (!comp) return null;
  const lado = (cual) => {
    const c = comp.competitors?.find((x) => x.homeAway === cual);
    return { nombre: c?.team?.displayName ?? '—', goles: tanteador(c) };
  };
  return {
    local: lado('home'),
    visitante: lado('away'),
    estado: comp.status?.type?.state ?? 'pre',
    fecha: evento.date ?? null,
  };
};

export const leerTabla = (standings) => {
  const grupo = (standings?.children || []).find((g) =>
    g.standings?.entries?.some((e) => e.team?.id === BOCA_ID),
  );
  if (!grupo) return null;
  const dato = (e, n) => e.stats?.find((s) => s.name === n)?.displayValue ?? '—';
  const puesto = (e) => Number(dato(e, 'rank')) || 999;
  const equipos = [...grupo.standings.entries]
    .sort((a, b) => puesto(a) - puesto(b))
    .map((e, i) => ({
      puesto: i + 1,
      nombre: e.team?.displayName ?? '—',
      jugados: dato(e, 'gamesPlayed'),
      puntos: dato(e, 'points'),
      boca: e.team?.id === BOCA_ID,
    }));
  return { grupo: grupo.name, equipos };
};

const bajar = async (url, pedir) => {
  const res = await pedir(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (portal-noticias)' },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status} en ${url}`);
  return res.text();
};

/** `noticias` y `boca` vienen en null solo si no respondió ninguna de sus fuentes. */
export const armarPortal = async (pedir = fetch) => {
  const json = async (url) => JSON.parse(await bajar(url, pedir));
  const valor = (r) => (r.status === 'fulfilled' ? r.value : null);

  const [diarios, deportes] = await Promise.all([
    Promise.allSettled(DIARIOS.map(async (d) => leerRss(await bajar(d.url, pedir), d.nombre))),
    Promise.allSettled([
      json(`${ESPN}/site/v2/sports/soccer/arg.1/teams/${BOCA_ID}/schedule`),
      json(`${ESPN}/v2/sports/soccer/arg.1/standings`),
      json(`${ESPN}/site/v2/sports/soccer/arg.1/teams/${BOCA_ID}`),
    ]),
  ]);

  const listas = diarios.map(valor).filter((l) => l?.length);
  const [fixture, standings, equipo] = deportes.map(valor);

  let boca = null;
  if (fixture || standings || equipo) {
    const partidos = (fixture?.events || [])
      .map(leerPartido)
      .filter(Boolean)
      .sort((a, b) => Date.parse(a.fecha) - Date.parse(b.fecha));
    boca = {
      enVivo: partidos.find((p) => p.estado === 'in') ?? null,
      ultimo: partidos.filter((p) => p.estado === 'post').at(-1) ?? null,
      proximo:
        partidos.find((p) => p.estado === 'pre') ?? leerPartido(equipo?.team?.nextEvent?.[0]),
      tabla: leerTabla(standings),
    };
  }

  return { noticias: listas.length ? elegirNoticias(listas) : null, boca };
};
