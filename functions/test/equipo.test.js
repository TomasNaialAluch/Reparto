import test from 'node:test';
import assert from 'node:assert/strict';
import { enHorario, exigirPermiso, mailDeUsuario, armarHorario, validarPermisos, exigirGerente } from '../src/equipo.js';

test('usuario sin @ pasa a mail del equipo; con @ se respeta', () => {
  assert.equal(mailDeUsuario(' Juan.P '), 'juan.p@equipo.latrinidad.invalid');
  assert.equal(mailDeUsuario('Ana@Mail.com'), 'ana@mail.com');
  assert.throws(() => mailDeUsuario('a b'));
  assert.throws(() => mailDeUsuario(''));
});
test('horario: minutos desde medianoche, y se rechaza lo raro', () => {
  assert.deepEqual(armarHorario({ desde: '08:00', hasta: '20:30', dias: [1, 2, 2, 9] }), { desdeMin: 480, hastaMin: 1230, dias: [1, 2] });
  assert.equal(armarHorario(null), null);
  assert.throws(() => armarHorario({ desde: '20:00', hasta: '08:00', dias: [1] }));
  assert.throws(() => armarHorario({ desde: '08:00', hasta: '20:00', dias: [] }));
});
test('permisos: solo los conocidos', () => {
  assert.deepEqual(validarPermisos(['kilos', 'kilos']), ['kilos']);
  assert.throws(() => validarPermisos(['dios']));
  assert.throws(() => validarPermisos([]));
});
test('solo un gerente puede: de la lista con Google, o ficha activa con permiso gerente', async () => {
  const req = (email, provider = 'google.com', verif = true) => ({ auth: { token: { email, email_verified: verif, firebase: { sign_in_provider: provider } } } });
  const lista = ['jefe@x.com'];
  assert.equal(await exigirGerente(req('Jefe@x.com'), { lista }), 'jefe@x.com');
  await assert.rejects(exigirGerente({}, { lista }));
  await assert.rejects(exigirGerente(req('otro@x.com'), { lista, leerFicha: async () => null }));
  await assert.rejects(exigirGerente(req('jefe@x.com', 'password'), { lista, leerFicha: async () => null }));
  await assert.rejects(exigirGerente(req('p@x.com', 'password'), { lista, leerFicha: async () => ({ activo: true, permisos: ['kilos'] }) }));
  await assert.rejects(exigirGerente(req('p@x.com', 'password'), { lista, leerFicha: async () => ({ activo: false, permisos: ['gerente'] }) }));
  assert.equal(await exigirGerente(req('p@x.com', 'password'), { lista, leerFicha: async () => ({ activo: true, permisos: ['gerente'] }) }), 'p@x.com');
});
test('horario: también frena en las funciones, con la hora de Argentina', async () => {
  const h = { desdeMin: 480, hastaMin: 1200, dias: [1, 2, 3, 4, 5] }; // 8 a 20, lunes a viernes
  const a = (iso) => Date.parse(iso);
  assert.equal(enHorario(null), true);
  assert.equal(enHorario(h, a('2026-12-30T08:00:00-03:00')), true); // miércoles
  assert.equal(enHorario(h, a('2026-12-30T07:59:00-03:00')), false);
  assert.equal(enHorario(h, a('2026-12-30T20:00:00-03:00')), false);
  assert.equal(enHorario(h, a('2026-12-27T10:00:00-03:00')), false); // domingo
  assert.equal(enHorario({ desdeMin: 1260, hastaMin: 1440, dias: [3] }, a('2026-12-30T22:00:00-03:00')), true); // en UTC ya es jueves
  const req = { auth: { token: { email: 'p@x.com', email_verified: true, firebase: { sign_in_provider: 'password' } } } };
  const con = (permisos, iso) => ({ lista: [], leerFicha: async () => ({ activo: true, permisos, horario: h }), ahora: a(iso) });
  assert.equal(await exigirPermiso(req, 'facturar', con(['facturar'], '2026-12-30T10:00:00-03:00')), 'p@x.com');
  await assert.rejects(exigirPermiso(req, 'facturar', con(['facturar'], '2026-12-30T22:00:00-03:00')), /horario/);
  await assert.rejects(exigirGerente(req, con(['gerente'], '2026-12-27T10:00:00-03:00')), /horario/);
});
