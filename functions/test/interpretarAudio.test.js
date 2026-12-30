import test from 'node:test';
import assert from 'node:assert/strict';
import { AudioInvalido, interpretar, MAX_SEGUNDOS, nombresConocidos, revisarAudio } from '../src/interpretarAudio.js';
import { agregarConsulta, costoUsd, sumarUso, TOKENS_CERO } from '../src/motores.js';

const wav = (segundos) => {
  const b = Buffer.alloc(44 + 32000 * segundos);
  b.write('RIFF', 0); b.write('WAVE', 8); b.writeUInt32LE(32000, 28);
  return b.toString('base64');
};
const webm = (n = 5000) => { const b = Buffer.alloc(n); b.writeUInt32BE(0x1a45dfa3, 0); return b.toString('base64'); };
const db = (tablas) => ({ collection: (c) => ({ limit: () => ({ get: async () => { assert.ok(tablas[c], `no tenía que leer ${c}`); return { docs: tablas[c].map((d) => ({ data: () => d })) }; } }) }) });
const tablas = { contactos: [{ nombre: 'Carnicería Sol', alias: ['el sol'] }, { nombre: 'Viejo', activo: false }], cortes: [{ nombre: 'Peceto' }] };
const dice = (r) => async () => JSON.stringify(r);

test('acepta lo que graba cada aparato y frena lo demás antes de gastar', async () => {
  assert.equal(revisarAudio({ audio: webm(), mime: 'audio/webm;codecs=opus' }).mime, 'audio/webm');
  assert.equal(revisarAudio({ audio: wav(MAX_SEGUNDOS), mime: 'audio/wav' }).mime, 'audio/wav');
  const malos = [{ audio: wav(MAX_SEGUNDOS + 5), mime: 'audio/wav' }, { audio: webm(1_600_000), mime: 'audio/webm' }, { audio: webm(), mime: 'video/mp4' }, { audio: webm(), mime: 'audio/wav' }, { audio: '', mime: 'audio/webm' }, { audio: '<x>', mime: 'audio/webm' }, {}, { audio: webm(20), mime: 'audio/webm' }];
  for (const m of malos) await assert.rejects(interpretar({ db: db({}), permisos: ['gerente'], ...m, transcribir: () => assert.fail('no tenía que gastar') }), AudioInvalido);
});

test('le pasa a la IA los nombres reales y devuelve el texto', async () => {
  let pedido;
  const r = await interpretar({ db: db(tablas), permisos: ['gerente'], audio: webm(), mime: 'audio/webm', transcribir: async (p) => { pedido = p; return '{"hay_voz":true,"texto":" 12,5 kg de peceto para el sol "}'; } });
  assert.deepEqual(r, { texto: '12,5 kg de peceto para el sol' });
  assert.match(pedido.instrucciones, /Carnicería Sol.*el sol/);
  assert.match(pedido.instrucciones, /Peceto/);
  assert.ok(!pedido.instrucciones.includes('Viejo'));
});

test('sin permiso para ver un nombre, tampoco sale en el audio', async () => {
  assert.deepEqual(await nombresConocidos(db({}), []), { cortes: [], contactos: [] });
});

test('silencio: lo dice y no manda nada al chat, aunque la IA invente un texto', async () => {
  for (const r of [{ hay_voz: false, texto: 'Gracias por ver el video' }, { hay_voz: true, texto: ' ' }]) {
    await assert.rejects(interpretar({ db: db(tablas), permisos: ['gerente'], audio: webm(), mime: 'audio/webm', transcribir: dice(r) }), /No escuché/);
  }
});

test('gasto: el audio se cobra a su precio y no suma otra consulta', () => {
  const uso = { promptTokenCount: 4000, promptTokensDetails: [{ modality: 'AUDIO', tokenCount: 1000 }, { modality: 'TEXT', tokenCount: 3000 }], candidatesTokenCount: 100 };
  const tokens = sumarUso(TOKENS_CERO, uso);
  const usd = costoUsd('gemini-3.1-flash-lite', tokens, '2026-12-30');
  assert.ok(Math.abs(usd - (3000 * 0.25 + 1000 * 0.5 + 100 * 1.5) / 1e6) < 1e-12);
  const mes = agregarConsulta(undefined, { motor: 'rapido', modelo: 'gemini-3.1-flash-lite', tokens, fecha: '2026-12-30', cuenta: 0 });
  assert.equal(mes.consultas, 0);
  assert.equal(mes.usd, usd);
});
