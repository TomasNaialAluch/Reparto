import test from 'node:test';
import assert from 'node:assert/strict';
import { agregarConsulta, costoUsd, motorValido, resumirMes, sumarUso, TOKENS_CERO } from '../src/motores.js';

const millon = { entrada: 1_000_000, cache: 0, salida: 1_000_000 };

test('el costo usa el precio vigente en la fecha', () => {
  assert.equal(costoUsd('gemini-3.8-flash', millon, '2026-12-31'), 4.5);
  assert.equal(costoUsd('gemini-3.8-flash', millon, '2027-01-01'), 9);
  assert.equal(costoUsd('gemini-3.1-flash-lite', millon, '2026-12-12'), 1.75);
});

test('los tokens en caché se cobran más barato y el razonamiento cuenta como salida', () => {
  const t = sumarUso(TOKENS_CERO, { promptTokenCount: 1000, cachedContentTokenCount: 400, candidatesTokenCount: 50, thoughtsTokenCount: 70 });
  assert.deepEqual(t, { entrada: 1000, cache: 400, salida: 120 });
  assert.equal(costoUsd('gemini-3.1-flash-lite', t, '2026-12-12'), (600 * 0.25 + 400 * 0.025 + 120 * 1.5) / 1_000_000);
});

test('el mes acumula por motor y proyecta al ritmo desde el primer día de uso', () => {
  let mes = agregarConsulta(undefined, { motor: 'rapido', modelo: 'gemini-3.1-flash-lite', tokens: millon, fecha: '2026-12-12' });
  mes = agregarConsulta(mes, { motor: 'capaz', modelo: 'gemini-3.8-flash', tokens: millon, fecha: '2026-12-13' });
  assert.equal(mes.consultas, 2);
  assert.equal(mes.motores.capaz.usd, 4.5);
  const r = resumirMes(mes, '2026-12-13');
  assert.equal(r.usd, 6.25);
  assert.equal(r.usdFinDeMes, 6.25 + (6.25 / 2) * 18);
});

test('sin uso da cero y un motor desconocido cae en el rápido', () => {
  assert.equal(resumirMes(undefined, '2026-12-12').usdFinDeMes, 0);
  assert.equal(motorValido('otro'), 'rapido');
  assert.equal(motorValido('toString'), 'rapido');
});
