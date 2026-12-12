import { test } from 'node:test';
import assert from 'node:assert/strict';
import { armarPortal, elegirNoticias, leerRss } from '../src/portalFuentes.js';

const rss = (titulo, fecha, link = 'https://ejemplo.com/a') =>
  `<rss><item><title><![CDATA[${titulo}]]></title><link>${link}</link><pubDate>${fecha}</pubDate></item></rss>`;

test('lee CDATA y entidades, y descarta links raros y relleno', () => {
  assert.equal(leerRss(rss('Suba &quot;fuerte&quot;', 'Sat, 12 Dec 2026 10:00:00 -0300'), 'x')[0].titulo, 'Suba "fuerte"');
  assert.equal(leerRss(rss('Hola', '', 'javascript:alert(1)'), 'x').length, 0);
  assert.equal(leerRss(rss('Quiniela de hoy', ''), 'x').length, 0);
});

test('elige una por diario antes de repetir', () => {
  const n = (diario, fecha) => ({ diario, fecha });
  const tres = elegirNoticias([[n('a', 9), n('a', 8)], [n('b', 1)], [n('c', 2)]]);
  assert.deepEqual(tres.map((x) => x.diario), ['a', 'c', 'b']);
});

test('si cae un diario y ESPN, igual devuelve noticias', async () => {
  const pedir = async (url) => {
    if (url.includes('espn') || url.includes('clarin')) throw new Error('caído');
    return { ok: true, text: async () => rss('Título', 'Sat, 12 Dec 2026 10:00:00 -0300') };
  };
  const datos = await armarPortal(pedir);
  assert.equal(datos.noticias.length, 2);
  assert.equal(datos.boca, null);
});

test('si no responde nada, devuelve null sin romper', async () => {
  const datos = await armarPortal(async () => ({ ok: false, status: 500 }));
  assert.deepEqual(datos, { noticias: null, boca: null });
});
