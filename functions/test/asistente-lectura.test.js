import test from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarAgente } from '../agente.js';

test('en solo lectura no se ofrece proponer cambios y la guía y la pantalla llegan al modelo', async () => {
  let recibido;
  const crearModelo = (cfg) => {
    recibido = cfg;
    return { startChat: () => ({ sendMessage: async () => ({ response: { functionCalls: () => [], text: () => 'ok' } }) }) };
  };
  const r = await ejecutarAgente({ db: {}, crearModelo, permisos: ['gerente'], uid: 'u', mensajes: [{ rol: 'user', texto: 'hola' }], guia: 'GUIA-X', pantalla: '/hoy', soloLectura: true });
  assert.equal(r.texto, 'ok');
  assert.ok(!recibido.functionDeclarations.some((d) => d.name === 'proponer_cambio'));
  assert.ok(recibido.functionDeclarations.some((d) => d.name === 'semana_actual'));
  assert.ok(recibido.systemInstruction.includes('GUIA-X'));
  assert.ok(recibido.systemInstruction.includes('/hoy'));
});
