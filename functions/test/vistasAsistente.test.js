import test from 'node:test';
import assert from 'node:assert/strict';
import { ejecutarAgente } from '../agente.js';
import { crearVistas, renglonesQue } from '../src/vistasAsistente.js';

const HOY = '2026-12-30';
const base = () => {
  const t = {
    contactos: {
      c1: { nombre: 'Panadería Sosa', alias: ['el panero'], roles: { cliente: true } },
      c2: { nombre: 'Parrilla Beto', roles: { cliente: true } }, c3: { nombre: 'Parrilla Norte', roles: { cliente: true } },
      c4: { nombre: 'Frigorífico Ana', roles: { proveedor: true } },
    },
    pedidos: {
      p1: { fecha: HOY, cliente: 'Panadería Sosa', clienteId: 'c1', repartoId: 'g1', renglones: [{ id: 'a', texto: '20 kg de tapa de asado' }, { id: 'b', texto: '10 kg de asado' }, { id: 'c', texto: '5 kg de nalga' }, { id: 'd', texto: '5 kg de nalga', kg: '5,1' }] },
      p2: { fecha: HOY, cliente: 'Parrilla Beto', clienteId: 'c2', boletaId: 'b1', renglones: [{ id: 'e', texto: '3 kg de asado' }] },
    },
    pedidos_repartos: { g1: { fecha: HOY, numero: 1 }, g2: { fecha: HOY, numero: 2, descripcion: 'Centro' } },
    pantallas: { presencia: { vistaEn: new Date() } },
  };
  const db = { collection: (c) => {
    const q = (f = []) => ({ where: (k, _o, v) => q([...f, [k, v]]), limit: () => q(f), get: async () => ({ docs: Object.entries(t[c] || {}).filter(([, d]) => f.every(([k, v]) => d[k] === v)).map(([id, d]) => ({ id, data: () => d })) }) });
    return { ...q(), doc: (id) => ({ get: async () => ({ exists: !!t[c]?.[id], data: () => t[c][id] }), set: async (d) => { (t[c] ||= {})[id] = d; } }) };
  } };
  const acciones = []; let n = 0;
  return { t, db, acciones, v: crearVistas({ db, hoy: HOY, acciones, idAccion: () => `x${n += 1}` }) };
};

test('mostrar_pedidos: todos, un reparto, y un cliente por su otro nombre', async () => {
  const { v, acciones } = base();
  await v.mostrar_pedidos({}); await v.mostrar_pedidos({ reparto: 'reparto 1', forma: 'lista' }); await v.mostrar_pedidos({ clientes: ['panero'] });
  assert.deepEqual(acciones.map((a) => [a.repartoId, a.pedidosIds, a.forma]), [[null, [], 'grilla'], ['g1', [], 'lista'], [null, ['p1'], 'grilla']]);
  assert.ok((await v.mostrar_pedidos({ reparto: '9' })).error);
  assert.ok((await v.mostrar_pedidos({ fecha: 'ayer' })).error);
  assert.equal(acciones.length, 3);
});

test('anotar_kilos deja los kilos puestos en el renglón justo, sin guardar', async () => {
  const { v, t, acciones } = base();
  const antes = structuredClone(t.pedidos);
  assert.ok((await v.anotar_kilos({ cliente: 'el panero', kilos: [{ corte: 'asado', kg: 10.25 }, { corte: 'nalga', kg: 4.9 }] })).ok);
  assert.deepEqual(acciones[0].propuestos, { b: '10,25', c: '4,9' }); // asado no es tapa de asado, y la nalga sin pesar
  assert.deepEqual(t.pedidos, antes);
  for (const a of [{ cliente: 'panero', kilos: [{ corte: 'vacío', kg: 3 }] }, { cliente: 'panero', kilos: [{ corte: 'asado', kg: 0 }] }, { cliente: 'beto', kilos: [{ corte: 'asado', kg: 3 }] }, { kilos: [{ corte: 'asado', kg: 3 }] }]) {
    assert.ok((await v.anotar_kilos(a)).error, JSON.stringify(a));
  }
  assert.equal(acciones.length, 1);
  assert.deepEqual(renglonesQue([{ texto: '2 chorizos' }, { texto: '⚠ chorizo' }], 'chorizo').length, 1);
});

test('proponer_pedidos: fichas, dudas, repetidos y a qué reparto van', async () => {
  const { v, acciones } = base();
  const r = await v.proponer_pedidos({ reparto: 'centro', pedidos: [
    { cliente: 'panero', renglones: ['5 kg de nalga'] }, { cliente: 'parrilla', renglones: ['3 kg de asado'] }, { cliente: 'Kiosco Luz', renglones: ['1 kg de carre'] }, { cliente: 'Ana', renglones: ['2 kg de asado'] },
  ] });
  assert.match(r.mensaje, /parrilla/);
  const { datos } = acciones[0];
  assert.equal(datos.destino, 'g2');
  assert.deepEqual(datos.pedidos.map((p) => [p.clienteId, !!p.yaTiene, p.opciones?.length || 0, !!p.sinFicha]), [['c1', true, 0, false], [null, false, 2, false], [null, false, 0, true], [null, false, 0, true]]);
  await v.proponer_pedidos({ reparto: '3', pedidos: [{ cliente: 'Beto', renglones: ['1 kg'] }] });
  await v.proponer_pedidos({ reparto: 'Zona sur', pedidos: [{ cliente: 'Beto', renglones: ['1 kg'] }] });
  await v.proponer_pedidos({ pedidos: [{ cliente: 'Beto', renglones: ['1 kg'] }] });
  assert.deepEqual(acciones.slice(1).map((a) => [a.datos.destino, a.datos.descripcion]), [['nuevo', ''], ['nuevo', 'Zona sur'], ['', '']]);
  for (const pedidos of [[], [{ cliente: 'Beto', renglones: [] }], [{ cliente: '', renglones: ['1 kg'] }]]) assert.ok((await v.proponer_pedidos({ pedidos })).error);
});

const correr = async ({ permisos = ['gerente'], vistas, llamada }) => {
  const b = base(); let turno = 0; let ofrecidas; const avances = [];
  const crearModelo = (c) => { ofrecidas = c.functionDeclarations.map((d) => d.name); return { startChat: () => ({ sendMessage: async () => { turno += 1; return { response: { functionCalls: () => (turno === 1 ? [llamada] : []), text: () => 'ok' } }; } }) }; };
  const r = await ejecutarAgente({ db: b.db, crearModelo, permisos, uid: 'u', pantalla: '/celu', mensajes: [{ rol: 'user', texto: 'x' }], soloLectura: true, vistas, alAvanzar: (a) => avances.push({ turno, ...a }) });
  return { ...b, r, ofrecidas, avances };
};

test('la tarjeta sale antes de que la IA termine de redactar', async () => {
  const llamada = { name: 'proponer_pedidos', args: { pedidos: [{ cliente: 'Beto', renglones: ['1 kg de asado'] }] } };
  const { avances, r } = await correr({ vistas: true, llamada });
  assert.deepEqual(avances.map((a) => [a.turno, !!a.paso, a.acciones?.length || 0]), [[1, true, 0], [1, false, 1]]);
  assert.equal(avances[1].acciones[0].id, r.acciones[0].id);
});

test('en pantalla también lo deja en el celular; una página vieja sigue igual; y es solo para gerentes', async () => {
  const llamada = { name: 'cambiar_pantalla', args: { mostrar: 'pedidos', fecha: undefined, clientes: ['panero'] } };
  const conVistas = await correr({ vistas: true, llamada: { ...llamada, args: { mostrar: 'apagada' } } });
  assert.equal(conVistas.t.pantallas.monitor.modo, 'apagada');
  assert.ok(conVistas.ofrecidas.includes('proponer_pedidos') && !conVistas.ofrecidas.includes('proponer_pedido'));
  const vieja = await correr({ vistas: false, llamada: { ...llamada, args: { mostrar: 'apagada' } } });
  assert.ok(!vieja.ofrecidas.includes('proponer_pedidos') && vieja.ofrecidas.includes('proponer_pedido'));
  const otro = await correr({ permisos: ['kilos', 'reparto', 'facturar', 'chofer'], vistas: true, llamada: { name: 'mostrar_pedidos', args: {} } });
  assert.ok(!otro.ofrecidas.includes('mostrar_pedidos'));
  assert.equal(otro.r.acciones.length, 0);
});
