import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TEMAS, armarNoticiasInicio } from '../src/noticiasInicioDatos.js';

const AHORA = Date.parse('2027-01-02T12:00:00Z');
const item = (t, horas = 1, l = `https://e.com/${encodeURIComponent(t)}`) => `<item><title><![CDATA[${t}]]></title><link>${l}</link><pubDate>${new Date(AHORA - horas * 3600e3).toUTCString()}</pubDate></item>`;
const red = (xmls) => async (url) => {
  const clave = Object.keys(xmls).find((k) => url.includes(k));
  return clave ? { ok: true, text: async () => `<rss>${xmls[clave]}</rss>` } : { ok: false, status: 500 };
};
const titulos = (r, tema) => r.temas[tema]?.map((n) => n.titulo);

test('separa por tema, filtra lo que no es del rubro y el relleno, y deja pasar los aumentos', async () => {
  const r = await armarNoticiasInicio({ ahora: AHORA, buscar: red({
    'bichosdecampo.com': item('Aumentó la carne', 30) + item('La cosecha de soja') + item('Faena récord', 24 * 9) + item('Novillos viejos', 24 * 11),
    'ambito.com/rss/pages/economia': item('El dólar cerró en alza') + item('Quiniela: precio del billete') + item('Un actor se casó'),
    'ambito.com/rss/pages/politica': item('Sesión en el Senado') + item('Vieja', 72) + item('Trampa', 1, 'javascript:alert(1)'),
  }) });
  assert.deepEqual(titulos(r, 'carne'), ['Aumentó la carne', 'Faena récord']);
  assert.deepEqual(titulos(r, 'mercado'), ['El dólar cerró en alza']);
  assert.deepEqual(titulos(r, 'politica'), ['Sesión en el Senado']);
  assert.deepEqual(Object.keys(r.temas.carne[0]).sort(), ['fecha', 'fuente', 'id', 'link', 'titulo']);
});

test('alterna medios, corta en 6 y no repite una nota en dos temas', async () => {
  const r = await armarNoticiasInicio({ ahora: AHORA, buscar: red({
    'economia/campo': item('Exportación de carne'),
    'category/economia/?': item('Exportación de carne') + item('La inflación bajó', 20),
    'ambito.com/rss/pages/economia': Array.from({ length: 9 }, (_, i) => item(`Precios ${i}`, i + 1)).join(''),
  }) });
  assert.deepEqual(titulos(r, 'carne'), ['Exportación de carne']);
  assert.equal(r.temas.mercado.length, 6);
  assert.ok(titulos(r, 'mercado').includes('La inflación bajó'));
  assert.ok(!titulos(r, 'mercado').includes('Exportación de carne'));
});

test('un tema que falla no aparece (queda lo anterior) y sin red devuelve null', async () => {
  const avisos = [];
  const r = await armarNoticiasInicio({ ahora: AHORA, buscar: red({ politica: item('Algo') }), avisar: (q) => avisos.push(q) });
  assert.deepEqual(Object.keys(r.temas), ['politica']);
  assert.equal(avisos.length, TEMAS.carne.fuentes.length + TEMAS.mercado.fuentes.length);
  assert.equal(await armarNoticiasInicio({ ahora: AHORA, buscar: async () => { throw new Error('sin red'); } }), null);
});
