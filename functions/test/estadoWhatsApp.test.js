import test from 'node:test';
import assert from 'node:assert/strict';
import { consultarMeta, resumirEstado } from '../src/estadoWhatsApp.js';

const AHORA = new Date('2026-12-21T12:00:00Z');

test('conectado con mensajes recientes: ok', () => {
  const e = resumirEstado({ meta: { status: 'CONNECTED', quality_rating: 'GREEN' }, ultimoMensaje: '2026-12-21T11:00:00Z', ahora: AHORA });
  assert.equal(e.nivel, 'ok');
  assert.equal(e.titulo, 'Conectado');
  assert.equal(e.calidad, 'alta');
});

test('conectado pero sin mensajes en más de un día: aviso', () => {
  const e = resumirEstado({ meta: { status: 'CONNECTED' }, ultimoMensaje: '2026-12-16T11:00:00Z', ahora: AHORA });
  assert.equal(e.nivel, 'aviso');
  assert.match(e.titulo, /sin mensajes/);
});

test('calidad baja avisa aunque esté conectado', () => {
  assert.equal(resumirEstado({ meta: { status: 'CONNECTED', quality_rating: 'RED' }, ahora: AHORA }).nivel, 'aviso');
});

test('cualquier otro estado de Meta es un problema, con el motivo', () => {
  const e = resumirEstado({ meta: { status: 'RESTRICTED' }, ahora: AHORA });
  assert.equal(e.nivel, 'error');
  assert.match(e.detalle, /restringió/);
  assert.match(resumirEstado({ meta: { status: 'RARO' }, ahora: AHORA }).detalle, /RARO/);
});

test('si Meta no contesta o no hay número, no se muestra verde', () => {
  assert.equal(resumirEstado({ error: 'meta', ahora: AHORA }).nivel, 'desconocido');
  assert.match(resumirEstado({ error: 'sinNumero', ahora: AHORA }).detalle, /ningún mensaje/);
});

test('la consulta a Meta pide los campos del número y un rechazo no muestra el token', async () => {
  let url;
  const meta = await consultarMeta({ token: 'secreto', numeroId: '123', pedir: async (u) => { url = u; return { ok: true, json: async () => ({ status: 'CONNECTED' }) }; } });
  assert.equal(meta.status, 'CONNECTED');
  assert.match(url, /\/123\?fields=status,quality_rating/);
  await assert.rejects(
    consultarMeta({ token: 'secreto', numeroId: '123', pedir: async () => ({ ok: false, status: 401, json: async () => ({ error: { code: 190 } }) }) }),
    (e) => /401/.test(e.message) && !e.message.includes('secreto') && e.codigoMeta === 190
  );
});
