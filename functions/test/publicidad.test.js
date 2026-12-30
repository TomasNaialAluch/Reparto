import { test } from 'node:test';
import assert from 'node:assert/strict';
import { interpretarNoticias, leerRss, resumirClima } from '../src/publicidadDatos.js';
import { prepararPublicidad } from '../src/publicidad.js';

const AHORA = Date.parse('2026-12-30T06:30:00Z');
const item = (t, d = 'Bajada', f = 'Tue, 29 Dec 2026 20:00:00 +0000', l = `https://e.com/${encodeURIComponent(t)}`) => `<item><title><![CDATA[${t}]]></title><description><![CDATA[<p>${d}</p>]]></description><link>${l}</link><pubDate>${f}</pubDate></item>`;
const rss = (...i) => `<rss><channel><title>x</title>${i.join('')}</channel></rss>`;
const punto = (time, temp, symbol, mm = 0) => ({ time, data: { instant: { details: { air_temperature: temp } }, next_1_hours: { summary: { symbol_code: symbol }, details: { precipitation_amount: mm } } } });
const pronostico = { properties: { timeseries: [
  punto('2026-12-30T12:00:00Z', 20, 'clearsky_day'), punto('2026-12-30T18:00:00Z', 31, 'fair_day'),
  punto('2026-12-31T12:00:00Z', 21, 'clearsky_day'), punto('2026-12-31T18:00:00Z', 27, 'rain', 4),
  punto('2027-01-01T12:00:00Z', 19, 'cloudy'), punto('2027-01-01T18:00:00Z', 24, 'cloudy'),
] } };

test('clima: por día de Argentina, con sol, lluvia o nublado', () => {
  const c = resumirClima(pronostico, AHORA);
  assert.deepEqual(c.dias.map((d) => d.estado), ['sol', 'lluvia', 'nublado']);
  assert.deepEqual([c.dias[0].min, c.dias[0].max], [20, 31]);
  assert.equal(resumirClima({}, AHORA), null);
});

test('rss: saca lo viejo, lo vetado y los enlaces raros', () => {
  const l = leerRss(rss(item('Récord de exportación'), item('Brote de triquinosis'), item('Aumentó el asado'), item('Vieja', 'x', 'Fri, 25 Dec 2026 10:00:00 +0000'), item('Mala', 'x', undefined, 'javascript:alert(1)')), 'M', AHORA);
  assert.deepEqual(l.map((n) => [n.titulo, n.bajada]), [['Récord de exportación', 'Bajada']]);
});

test('IA: el medio y el enlace salen de la nota; se vuelve a filtrar y hay topes', () => {
  const notas = leerRss(rss(item('A'), item('B'), item('C')), 'La Nación', AHORA);
  const r = interpretarNoticias(JSON.stringify({ noticias: [
    { n: 1, tema: 'gobierno', titulo: 'Uno', resumen: 'Pasó algo', fuente: 'Inventada' }, { n: 2, tema: 'gobierno', titulo: 'Dos', resumen: 'Otra' },
    { n: 3, tema: 'carne', titulo: 'Tres', resumen: 'La carne aumentó' }, { n: 9, tema: 'carne', titulo: 'x', resumen: 'y' }] }), notas);
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].fuente, r[0].link, r[0].resumen], ['La Nación', 'https://e.com/A', 'Pasó algo.']);
  assert.deepEqual(interpretarNoticias('no es json', notas), []);
});

test('si una fuente falla sigue el resto; las noticias se resumen una vez por día', async () => {
  let consultas = 0;
  const buscar = async (url) => {
    if (/met\.no/.test(url)) return { ok: true, json: async () => pronostico };
    if (/infocampo/.test(url)) return { ok: true, text: async () => rss(item('Feria de carne')) };
    return { ok: false, status: 500 };
  };
  const resumir = async () => { consultas += 1; return '{"noticias":[{"n":1,"tema":"carne","titulo":"Feria","resumen":"Hubo una feria."}]}'; };
  const uno = await prepararPublicidad({ ahora: AHORA, anterior: undefined, buscar, resumir });
  assert.equal(uno.noticias.items[0].fuente, 'Infocampo');
  assert.equal(uno.clima.dias.length, 3);
  const dos = await prepararPublicidad({ ahora: AHORA + 6 * 3600e3, anterior: uno, buscar, resumir });
  assert.equal(dos.noticias, undefined);
  assert.equal(consultas, 1);
  assert.deepEqual(await prepararPublicidad({ ahora: AHORA, buscar: async () => { throw new Error('sin red'); }, resumir }), {});
});
