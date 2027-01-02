// De punta a punta: el servidor prepara la tarjeta, la tarjeta viaja, la persona confirma y la página guarda.
// Todo con una base de mentira (demo/firebase-demo.js). Si una acción del árbol no tiene su caso acá, la prueba avisa.
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/auth', async () => { const m = await import('../../demo/firebase-demo.js'); const auth = { currentUser: { uid: 'u1', displayName: 'Prueba' } }; return { ...m, getAuth: () => auth }; });
vi.mock('firebase/firestore', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/functions', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/storage', () => import('../../demo/firebase-demo.js'));
vi.mock('../utils/cargarGoogleMaps', () => ({ CLAVE_MAPS: 'prueba', ubicarDireccion: async (d) => ({ lat: -34.65, lng: -58.6, texto: d }), calcularRecorrido: async () => { throw new Error('sin calles'); } }));
vi.hoisted(() => { globalThis.window ||= { location: { hostname: 'prueba' } }; });

const { ACCIONES } = await import('../utils/arbolApp');
const { ejecutarAccion } = await import('./ejecutores');
const { getLocalDateString } = await import('../utils/date');
const { crearAccionesArbol } = await import('../../functions/src/accionesArbol.js');
const base = globalThis.window.__demoDatos;
const hoy = getLocalDateString();

const contacto = (id, nombre, mas = {}) => ({ id, nombre, nombreNormalizado: nombre.toLowerCase(), activo: true, roles: { cliente: true }, ...mas });
const corte = (id, nombre, mas = {}) => ({ id, nombre, nombreNormalizado: nombre.toLowerCase(), activo: true, ...mas });
const parada = (id) => ({ id, tipo: 'cliente', nombre: `Parada ${id}`, detalle: '', lat: -34.6, lng: -58.5 });
const boleta = (id, mas = {}) => ({ id, origen: 'facturacion', clienteId: 'c1', clienteNombre: 'Carnicería Sol', fecha: hoy, renglones: [{ producto: 'Nalga', productoId: 'n', kg: 10, precioKg: 100, total: 1000 }], ajustes: [], total: 1000, factura: null, createdAt: 'x', ...mas });
const pesada = (id, mas = {}) => ({ id, fecha: hoy, proveedor: 'Frigorífico Uno', proveedorId: 'v1', estado: 'abierta', pesadas: [{ id: 'i1', texto: 'nalga', corte: 'Nalga', corteId: 'n', kg: 30 }, { id: 'i2', texto: 'nalga', corte: 'Nalga', corteId: 'n', kg: 20 }], ...mas });

const SEMILLA = () => ({
  contactos: [
    contacto('c1', 'Carnicería Sol', { alias: ['el sol'], etiquetas: ['Fijo'], fiscal: { tipoDoc: 'CUIT', nroDoc: '20-12345678-6', condicionIVA: 'MONOTRIBUTO', domicilioFiscal: 'Calle 1' }, precios: { n: { precioKg: 100, producto: 'Nalga' } }, contacto: { direccion: 'Calle 1', ubicacion: { lat: -34.6, lng: -58.4 } }, fijo: { dias: [2], activo: true } }),
    contacto('c2', 'Restaurante Luna'), contacto('c3', 'Restorán Luna viejo'), contacto('c9', 'Almacén Cerrado', { activo: false }),
    contacto('v1', 'Frigorífico Uno', { roles: { proveedor: true }, preciosPorCorte: [{ corte: 'Nalga', corteNormalizado: 'nalga', precioKg: 80 }] }),
  ],
  cortes: [corte('n', 'Nalga', { codigoFacturacion: 1 }), corte('a', 'Asado', { codigoFacturacion: 2 }), corte('a2', 'Asado cortado'), corte('z', 'Mondongo', { activo: false })],
  agenda: [{ id: 't1', texto: 'Llamar', fecha: hoy, hora: '10:00', hecha: false, alarma: false }],
  pesadas: [pesada('w1'), pesada('w2', { estado: 'ingresada', mercaderiaId: 'no-esta', semanaId: 's1' }), pesada('w3', { pesadas: [] }), pesada('w4', { pesadas: [{ id: 'i9', texto: 'nalguita', corte: null, corteId: null, kg: 5 }] })],
  pedidos: [
    { id: 'p1', fecha: hoy, cliente: 'Carnicería Sol', clienteId: 'c1', estado: 'armado', confirmado: false, renglones: [{ id: 'r1', texto: '10 kg nalga', kg: '10', hecha: false }, { id: 'r2', texto: '5 kg asado', kg: '', hecha: false }] },
    { id: 'p2', fecha: hoy, cliente: 'Restaurante Luna', clienteId: 'c2', repartoId: 'g1', boletaId: 'b1', boletaTotal: 1000, cobros: [{ id: 'cb1', monto: 400, medio: 'efectivo', hora: `${hoy}T10:00:00Z`, por: 'chofer@x.test' }], renglones: [{ id: 'r3', texto: 'asado', kg: '3', hecha: true }] },
  ],
  pedidos_repartos: [{ id: 'g1', fecha: hoy, numero: 1, descripcion: 'Zona norte' }],
  pedidos_mensajes: [{ id: 'm1', cliente: 'Carnicería Sol', clienteId: 'c1', texto: 'mandame nalga', estado: 'pendiente' }, { id: 'm2', cliente: 'Restaurante Luna', texto: 'hola' }],
  pagos_recibidos: [{ id: 'pg1', cliente: 'Carnicería Sol', monto: 500, estado: 'por_confirmar' }],
  pedidos_zonas: [{ id: 'z1', nombre: 'Oeste', dias: [2], activa: true }],
  pedidos_config: [{ id: 'zonas_reparto', dias: { 1: 'Morón' } }],
  pedidos_recorridos: [{ id: 'semana-1', dia: 1, paradas: [parada('k1'), parada('k2')] }, { id: 'semana-3', dia: 3, paradas: [parada('k3')] }, { id: 'uniones', dias: { 5: '5', 6: '5' } }, { id: 'semana-5', dia: 5, paradas: [parada('k5')] }],
  pedidos_precios: [{ id: 'n', corte: 'Nalga', precioKg: 90, disponible: true }],
  pedidos_promociones: [{ id: 'q1', titulo: 'Promo asado', descripcion: 'x', activa: true }],
  clientes_cuentas: [{ id: 'cu1', local: 'Lo de Sol', nombre: 'Sol', estado: 'pendiente', clienteId: null }], stock_real: [], stock_conteos: [],
  pedidos_faq: [{ id: 'f1', tema: 'Horarios', respuesta: 'De 8 a 12', activa: true }],
  pedidos_grupos: [{ id: 'gr1', nombre: 'Centro', tipo: 'zona', miembros: ['c2'] }],
  repartos: [{ id: 'l1', date: hoy, clientes: [{ id: 'x1', clientName: 'Carnicería Sol', billAmount: 1000, paymentStatus: 'pending' }, { id: 'x2', clientName: 'Restaurante Luna', billAmount: 2000, paymentStatus: 'pending' }] }],
  boletas_venta: [boleta('b1'), boleta('b2', { factura: { id: 'fa1', numero: 7, tipo: 'Factura C' } })],
  facturacion_facturas: [{ id: 'fa1', numero: 7, tipo: 'Factura C', clienteNombre: 'Carnicería Sol', total: 1000, fecha: hoy, boletaIds: ['b2'] }],
  pantalla_publicidad: [{ id: 'hoy', noticias: { items: [{ id: 'nt1', titulo: 'Sube el novillo', fuente: 'Infocampo' }, { id: 'nt2', titulo: 'Récord de exportación', fuente: 'Ámbito' }] } }],
  facturacion_notas_credito: [], facturacion_config: [], facturacion_actividad: [],
  tablas_precios: [{ id: 'tb', nombre: 'Lista 1', columnas: ['Corte', 'Precio'], filas: [{ valores: ['Nalga', '100'] }, { valores: ['Asado', '90'] }] }],
  equipo: [{ id: 'ana@x.test', nombre: 'Ana', permisos: ['kilos'], activo: true, horario: { desde: '08:00', hasta: '12:00', dias: [1] } }],
  equipo_aparatos: [{ id: 'ap1', mail: 'ana@x.test', aparato: 'Chrome en Windows', lugar: 'Morón', desde: 1767000000000, ultima: 5, estado: 'abierto' }, { id: 'ap2', mail: 'ana@x.test', aparato: 'iPhone', lugar: 'Merlo', desde: 1767100000000, ultima: 9, estado: 'abierto' }, { id: 'ap3', mail: 'ana@x.test', aparato: 'iPad', lugar: '', desde: 1, ultima: 1, estado: 'cerrado' }],
  gestion_semanal: [{
    id: 's1', fechaInicio: hoy, cerrada: false,
    mercaderia: [{ id: 'e1', dia: 'Lunes', proveedor: 'Frigorífico Uno', proveedorId: 'v1', cortes: [{ corte: 'Nalga', kg: 10, precioKg: 80 }, { corte: 'Asado', kg: 5, precioKg: 60 }] }, { id: 'e2', dia: 'Martes', proveedor: 'Otro', cortes: [{ corte: 'Asado', kg: 1, precioKg: 50 }] }],
    embutidos: [{ dia: 'Lunes', embutidos: [{ tipo: 'Chorizo', kg: 4, precioKg: 40 }] }],
    empleados: [{ nombre: 'Beto', sueldoSemanal: 600, diasTrabajados: ['Lunes', 'Martes'] }], adelantos: [{ empleado: 'Beto', dia: 'Lunes', monto: 100 }], gastos: [{ descripcion: 'Nafta', monto: 50, dia: 'Lunes' }],
    clientesCuenta: [{ nombre: 'Doña Rosa', boletas: [{ dia: 'Lunes', monto: 300 }, { dia: 'Martes', monto: 200 }] }],
    pagosProveedores: [{ proveedor: 'Otro', dia: 'Martes', metodoPago: 'Efectivo', monto: 20 }], pagosProveedoresEstado: { dineroDisponible: { efectivo: 5000, transferencia: 0, cheques: 0 }, boletasPagadas: {} },
  }],
  clientBalances: [{ id: 'sa', clientName: 'Frigorífico Uno', contactoId: 'v1', date: hoy, finalBalance: 0, ...Object.fromEntries(['boletas', 'ventas', 'plataFavor', 'efectivo', 'transferencias', 'deudas'].map((k) => [k, [{ date: hoy, amount: '1.500,00' }]])), cheques: [{ id: '123', amount: '700,00' }] }],
  TransferenciasClientes: [{ id: 'tc', nombreCliente: 'Restaurante Luna', transferencias: [{ descripcion: 'uno', monto: '100,00' }], boletas: [{ fecha: hoy, descripcion: 'dos', monto: '200,00' }] }],
  deudaPersonas: [{ id: 'dp', nombre: 'Carlos' }], deudaMovimientos: [{ id: 'dm', personaId: 'dp', tipo: 'deuda', monto: 900, fecha: hoy, descripcion: 'préstamo' }],
  libroCheques: [{ id: 'ch', numero: 1, nroCheque: '555', librador: 'Pérez', banco: 'Nación', importe: 1000, fechaEntrada: hoy, fechaCheque: hoy }],
  proveedores: [{ id: 'pr', nombre: 'Mayorista', contacto: '11' }], pronelis: [{ id: 'pq', nombre: 'Básico', productos: [{ nombre: 'Sal' }] }],
  listasPrecios: [{ id: 'lp', proveedorId: 'pr', proveedorNombre: 'Mayorista', nombrePrónelis: 'Básico', fecha: hoy, productos: [{ nombre: 'Sal', precio: 10 }] }],
  pantallas: [{ id: 'presencia', vistaEn: new Date().toISOString() }],
  config: [{ id: 'homeLayout', diseno: [] }], user_configs: [],
});

// ── La base, vista como la ve el servidor ──
const uno = (c, id) => { const d = base[c]?.get(id); return d && { id, ...d }; };
const todos = (c) => [...(base[c] || [])].map(([id, d]) => ({ id, ...d }));
const comoServidor = () => {
  const consulta = (c, filtros = []) => ({
    where: (campo, op, valor) => consulta(c, [...filtros, [campo, valor]]), limit: () => consulta(c, filtros),
    get: async () => ({ docs: todos(c).filter((d) => filtros.every(([k, v]) => d[k] === v)).map(({ id, ...d }) => ({ id, data: () => structuredClone(d) })) }),
  });
  return { collection: (c) => ({ ...consulta(c), doc: (id) => ({ get: async () => { const d = base[c]?.get(id); return { id, exists: !!d, data: () => structuredClone(d) }; } }) }) };
};
let n = 0;
const preparar = async (accion, datos, permisos = ['gerente']) => {
  const acciones = [];
  const { preparar_accion: fn } = crearAccionesArbol({ db: comoServidor(), permisos, hoy, acciones, idAccion: () => `id${n += 1}` });
  const r = await fn({ accion, datos_json: JSON.stringify(datos) });
  return { r, tarjeta: acciones[0] && JSON.parse(JSON.stringify(acciones[0])) };
};
const confirmar = async (accion, datos) => {
  const { r, tarjeta } = await preparar(accion, datos);
  if (!tarjeta) throw new Error(r.error);
  return ejecutarAccion(tarjeta.accion, tarjeta.datos);
};

const NO_TOCAN_LA_BASE = ['cuenta_pedir_mail', 'boleta_al_chat'];
const pedidas = [];
beforeEach(() => {
  Object.keys(base).forEach((c) => base[c].clear());
  Object.entries(SEMILLA()).forEach(([c, filas]) => { base[c] = new Map(filas.map(({ id, ...d }) => [id, structuredClone(d)])); });
  pedidas.length = 0;
  globalThis.__demoFunciones = {
    equipoCrear: ({ usuario, ...d }) => { base.equipo.set(`${usuario}@x.test`, { ...d, activo: true }); return { ok: true }; },
    equipoAparatos: ({ mail, estado }) => ({ items: todos('equipo_aparatos').filter((a) => a.mail === mail && a.estado === estado).sort((a, b) => b.ultima - a.ultima), siguiente: null }),
    equipoCerrarAparato: ({ id }) => { base.equipo_aparatos.get(id).estado = 'cerrado'; return { ok: true }; },
    equipoActualizar: ({ mail, ...c }) => { base.equipo.set(mail, { ...base.equipo.get(mail), ...c }); return { ok: true }; },
    clienteCuentaActualizar: ({ uid, accion, clienteId = null }) => { base.clientes_cuentas.set(uid, { ...base.clientes_cuentas.get(uid), clienteId, estado: { vincular: 'vinculada', bloquear: 'bloqueada' }[accion] || 'pendiente' }); return { ok: true }; },
    clienteCuentasAjustes: (d) => { pedidas.push(d); return d; },
    comprobanteAlChat: (d) => { pedidas.push(d); return d.enviar ? { ok: true } : { cuentas: [{ nombre: 'Sol' }], enviado: null }; },
  };
});

const S = () => uno('gestion_semanal', 's1');
const no = (c, id) => () => !base[c].has(id);
const hay = (c, prueba) => () => todos(c).some(prueba);
const P = (id = 'p1') => uno('pedidos', id);
const rec = (d) => uno('pedidos_recorridos', `semana-${d}`)?.paradas.map((x) => x.id).join();
const L = () => uno('repartos', 'l1').clientes;
const C = (id = 'c1') => uno('contactos', id);
const K = (id) => uno('cortes', id);
const T = () => uno('tablas_precios', 'tb');
const nalga = [{ producto: 'nalga', kg: 12, precioKg: 110 }];
const SECC = ['boletas', 'ventas', 'plataFavor', 'efectivo', 'cheques', 'transferencias', 'deudas'];

const conVendedor = () => { (base.pedidos_config ||= new Map()).set('vendedores', { lista: [{ id: 'vt', nombre: 'Tommy' }] }); };
/** acción → [lo que manda el asistente, cómo tiene que quedar]. */
const CASOS = {
  inicio_restaurar: [{}, no('config', 'homeLayout')],
  pantalla_voz: [{ volumen: 30, hablar: false }, () => { const a = uno('pantalla_publicidad', 'ajustes'); return a.volumen.valor === 0.3 && a.volumen.en > 0 && a.vozPublicidad.valor === false; }],
  pantalla_precios: [{ precios: [{ nombre: 'Nalga', precio: 9000 }] }, () => { const a = uno('pantalla_publicidad', 'ajustes'); return a.precios.valor[0].precio === 9000 && a.parte_precios.valor === true; }],
  pantalla_parte: [{ parte: 'clima', mostrar: false }, () => uno('pantalla_publicidad', 'ajustes').parte_clima.valor === false],
  pantalla_noticia: [{ noticia: 'exportación', mostrar: false }, () => uno('pantalla_publicidad', 'ocultas').ids.join() === 'nt2'],
  pantalla_boleta: [{ boleta: 'b1' }, () => { const o = uno('pantallas', 'monitor'); return o.modo === 'boleta' && o.leer && o.factura.cliente === 'Carnicería Sol' && !JSON.stringify(o).includes('costo'); }],
  entrega_informar: [{ pedido: 'p2', estado: 'entregado' }, () => P('p2').entrega.estado === 'entregado'],
  cobro_anotar: [{ pedido: 'p2', monto: 600, medio: 'transferencia' }, () => P('p2').cobros.length === 2 && P('p2').cobros[1].monto === 600],
  cobro_anular: [{ pedido: 'p2', cobro: 1 }, () => P('p2').cobros.length === 2 && P('p2').cobros[1].anula === 'cb1'],
  cobros_a_lista: [{ reparto: 'g1' }, () => { const [a, b] = uno('repartos', 'l1').clientes; return b.paymentAmount === 400 && b.paymentStatus === 'partial' && !a.paymentAmount; },
    () => { const l = base.repartos.get('l1'); l.repartoPedidosId = 'g1'; l.clientes[1].pedidoId = 'p2'; }],
  stock_contar: [{ corte: 'Nalga', kg: 0 }, () => uno('stock_real', 'nalga').kg === 0 && todos('stock_conteos').length === 1],
  vendedor_crear: [{ nombre: 'Tommy', ganancia: 'Es suya, aparte' }, () => { const [v] = uno('pedidos_config', 'vendedores').lista; return v.nombre === 'Tommy' && v.mercaderia === 'trinidad' && v.ganancia === 'suya'; }],
  vendedor_cambiar: [{ vendedor: 'tommy', nombre: 'Tomás', mercaderia: 'La compra afuera' }, () => { const [v] = uno('pedidos_config', 'vendedores').lista; return v.nombre === 'Tomás' && v.mercaderia === 'afuera' && !v.ganancia; }, () => conVendedor()],
  vendedor_quitar: [{ vendedor: 'Tommy' }, () => uno('pedidos_config', 'vendedores').lista[0].quitado === true, () => conVendedor()],
  cliente_vendedor: [{ cliente: 'Carnicería Sol', vendedor: 'Tommy' }, () => C().vendedorId === 'vt', () => conVendedor()],
  cliente_canal: [{ cliente: 'Carnicería Sol', canal: 'Local' }, () => C().canal === 'local'],
  costo_corte: [{ corte: 'Nalga', precioKg: 75 }, () => { const [p] = uno('costos_cortes', 'n').precios; return p.precioKg === 75 && p.desde === hoy; }],
  boleta_venta: [{ boleta: 'b1', vendedor: 'La Trinidad', canal: 'Local' }, () => { const b = uno('boletas_venta', 'b1'); return b.vendedorId === 'trinidad' && b.canal === 'local' && b.ventaAMano; }],
  cuenta_vincular: [{ cuenta: 'Lo de Sol', cliente: 'Carnicería Sol' }, () => uno('clientes_cuentas', 'cu1').clienteId === 'c1'],
  cuenta_desvincular: [{ cuenta: 'cu1' }, () => uno('clientes_cuentas', 'cu1').estado === 'pendiente' && !uno('clientes_cuentas', 'cu1').clienteId, () => { Object.assign(base.clientes_cuentas.get('cu1'), { estado: 'vinculada', clienteId: 'c1' }); }],
  cuenta_bloquear: [{ cuenta: 'cu1', bloqueada: true }, () => uno('clientes_cuentas', 'cu1').estado === 'bloqueada'],
  cuenta_pedir_mail: [{ pedir: true }, () => pedidas.at(-1)?.validarMail === true],
  pesada_quitar_kg: [{ pesada: 'w1', renglon: 2 }, () => uno('pesadas', 'w1').pesadas.length === 1],
  pesada_decir_corte: [{ pesada: 'w4', renglon: 1, corte: 'Nalga' }, () => uno('pesadas', 'w4').pesadas[0].corte === 'Nalga' && K('n').alias.includes('nalguita')],
  pesada_remito: [{ pesada: 'w1', numero: 'R-9', totalKg: 50 }, () => JSON.stringify(uno('pesadas', 'w1')).includes('R-9')],
  pesada_estado: [{ pesada: 'w1', estado: 'cerrada' }, () => uno('pesadas', 'w1').estado === 'cerrada'],
  pesada_ingresar: [{ pesada: 'w1', precios: [{ corte: 'Nalga', precioKg: 85 }] }, () => S().mercaderia.length === 3 && S().mercaderia[2].cortes[0].kg === 50 && uno('pesadas', 'w1').estado === 'ingresada'],
  pesada_reingreso: [{ pesada: 'w2' }, () => uno('pesadas', 'w2').estado !== 'ingresada'],
  pesada_borrar: [{ pesada: 'w3' }, no('pesadas', 'w3')],
  tarea_crear: [{ texto: 'Pagar luz', hora: '9:30' }, hay('agenda', (t) => t.texto === 'Pagar luz' && t.hora === '09:30' && t.fecha === hoy)],
  tarea_hecha: [{ tarea: 't1', hecha: true }, () => uno('agenda', 't1').hecha === true],
  tarea_alarma: [{ tarea: 't1', alarma: true }, () => uno('agenda', 't1').alarma === true],
  tarea_posponer: [{ tarea: 't1' }, () => true],
  tarea_mover: [{ tarea: 't1', fecha: '2027-01-05' }, () => uno('agenda', 't1').fecha === '2027-01-05'],
  tarea_borrar: [{ tarea: 't1' }, no('agenda', 't1')],
  pedido_agregar_renglon: [{ pedido: 'p1', texto: '2 kg vacío' }, () => P().renglones.length === 3],
  pedido_corregir_renglon: [{ pedido: 'p1', renglon: 'nalga', texto: '11 kg nalga' }, () => P().renglones[0].texto === '11 kg nalga'],
  pedido_quitar_renglon: [{ pedido: 'p1', renglon: 1 }, () => P().renglones.length === 1 && P().renglones[0].id === 'r2'],
  pedido_tildar: [{ pedido: 'p1', renglon: 1, hecha: true }, () => P().renglones[0].hecha === true],
  pedido_tildar_todo: [{ pedido: 'p1', hecha: true }, () => P().renglones.every((r) => r.hecha)],
  pedido_pesar: [{ pedido: 'p1', renglon: 'asado', kg: 4.5 }, () => Number(String(P().renglones[1].kg).replace(',', '.')) === 4.5],
  pedido_completar_kilos: [{ pedido: 'p1', kilos: [{ renglon: 'nalga', kg: 9.8 }, { renglon: 'asado', kg: 5 }] }, () => P().renglones.map((r) => r.kg).join() === '9,8,5' && P().renglones.every((r) => r.hecha) && P().estado === 'armado'],
  pedido_entregado: [{ pedido: 'p1', entregado: true }, () => JSON.stringify(P()).includes('entregado')],
  pedido_confirmar: [{ pedido: 'p1' }, () => !!P().confirmadoEn],
  pedido_visto: [{ pedido: 'p1' }, () => true],
  pedido_renombrar: [{ pedido: 'p1', cliente: 'Sol SRL' }, () => P().cliente === 'Sol SRL'],
  pedido_borrar: [{ pedido: 'p1' }, no('pedidos', 'p1')],
  pedido_a_reparto: [{ pedidos: ['p1'], reparto: 'g1' }, () => P().repartoId === 'g1'],
  pedido_sacar_reparto: [{ pedidos: [{ pedido: 'p2' }] }, () => !P('p2').repartoId],
  pedido_a_boleta: [{ pedido: 'p1', cliente: 'el sol', renglones: [{ producto: 'Nalga', kg: 10 }] }, () => uno('boletas_venta', P().boletaId).total === 1000 && !uno('boletas_venta', P().boletaId).factura],
  reparto_dia_descripcion: [{ reparto: 'g1', descripcion: 'Sur' }, () => uno('pedidos_repartos', 'g1').descripcion === 'Sur'],
  reparto_dia_borrar: [{ reparto: 'g1' }, () => !uno('pedidos_repartos', 'g1') && !P('p2').repartoId && !!P('p2')],
  reparto_dia_a_lista: [{ reparto: 'g1' }, () => todos('repartos').length === 2 && !!uno('pedidos_repartos', 'g1').listaMiRepartoId],
  mensaje_a_pedido: [{ mensaje: 'm1', renglones: ['5 kg nalga'] }, () => todos('pedidos').length === 3 && !!uno('pedidos_mensajes', 'm1').pedidoId],
  mensaje_descartar: [{ mensajes: ['m1', 'm2'] }, () => JSON.stringify(todos('pedidos_mensajes')) !== JSON.stringify(SEMILLA().pedidos_mensajes)],
  pago_recibido: [{ pago: 'pg1', estado: 'confirmado' }, () => uno('pagos_recibidos', 'pg1').estado === 'confirmado'],
  zona_crear: [{ nombre: 'Centro', barrios: ['almagro', 'Balvanera'], dias: ['Lunes'] }, hay('pedidos_zonas', (z) => z.nombre === 'Centro' && z.dias.join() === '1' && z.barrios.length === 2 && JSON.parse(z.poligono).type === 'MultiPolygon')],
  recorrido_mejor_orden: [{ dia: 'Lunes' }, () => rec(1) === 'k2,k1', () => { const r = uno('pedidos_recorridos', 'semana-1'); r.paradas[0].lat = -35; r.paradas[1].lat = -34.61; base.pedidos_recorridos.set('semana-1', r); base.pedidos_config.set('mapa_reparto', { deposito: { lat: -34.6, lng: -58.5 } }); }],
  contacto_ubicar: [{ contacto: 'Carnicería Sol', direccion: 'Calle 2, Morón' }, () => { const c = uno('contactos', 'c1').contacto; return c.direccion === 'Calle 2, Morón' && c.ubicacion.lat === -34.65 && c.ubicacion.verificada === false; }],
  zona_cambiar: [{ zona: 'oeste', dias: ['lunes', 'miercoles'] }, () => uno('pedidos_zonas', 'z1').dias.join() === '1,3'],
  zona_borrar: [{ zona: 'Oeste' }, no('pedidos_zonas', 'z1')],
  dias_localidades: [{ dia: 'Martes', localidades: 'Castelar' }, () => { const d = uno('pedidos_config', 'zonas_reparto').dias; return d[1] === 'Morón' && d[2] === 'Castelar'; }],
  recorrido_agregar: [{ dia: 'Lunes', cliente: 'Carnicería Sol' }, () => rec(1) === 'k1,k2,c1'],
  recorrido_quitar: [{ dia: 'Lunes', parada: 'Parada k1' }, () => rec(1) === 'k2'],
  recorrido_ordenar: [{ dia: 'Lunes', orden: [2, 1] }, () => rec(1) === 'k2,k1'],
  recorrido_vaciar: [{ dia: 'Lunes' }, () => rec(1) === ''],
  recorrido_unir: [{ dia: 'Martes', con: 'Lunes' }, () => String(uno('pedidos_recorridos', 'uniones').dias[2]) === '1'],
  recorrido_separar: [{ dia: 'Sábado' }, () => !uno('pedidos_recorridos', 'uniones').dias[6] && rec(6) === 'k5' && rec(5) === 'k5'],
  recorrido_copiar: [{ origen: 'Lunes', destino: 'Miércoles' }, () => rec(3) === 'k1,k2'],
  mapa_ajustes: [{ horaSalida: '7:00' }, () => uno('pedidos_config', 'mapa_reparto').horaSalida === '07:00'],
  bot_precio: [{ corte: 'Asado', precioKg: 70 }, () => uno('pedidos_precios', 'a').precioKg === 70 && uno('pedidos_precios', 'a').disponible === true],
  bot_quitar_precio: [{ corte: 'Nalga' }, no('pedidos_precios', 'n')],
  bot_ocultar: [{ corte: 'Nalga', oculto: true }, () => uno('pedidos_precios', 'n').oculto === true && uno('pedidos_precios', 'n').precioKg === 90],
  promo_crear: [{ titulo: '2x1' }, hay('pedidos_promociones', (x) => x.titulo === '2x1')],
  promo_cambiar: [{ promocion: 'asado', descripcion: 'nueva' }, () => { const p = uno('pedidos_promociones', 'q1'); return p.descripcion === 'nueva' && p.titulo === 'Promo asado'; }],
  promo_activar: [{ promocion: 'q1', activa: false }, () => uno('pedidos_promociones', 'q1').activa === false],
  promo_borrar: [{ promocion: 'q1' }, no('pedidos_promociones', 'q1')],
  faq_crear: [{ tema: 'Pagos', respuesta: 'Efectivo' }, hay('pedidos_faq', (x) => x.tema === 'Pagos')],
  faq_cambiar: [{ pregunta: 'horarios', respuesta: 'De 7 a 13' }, () => { const f = uno('pedidos_faq', 'f1'); return f.respuesta === 'De 7 a 13' && f.tema === 'Horarios'; }],
  faq_activar: [{ pregunta: 'f1', activa: false }, () => uno('pedidos_faq', 'f1').activa === false],
  faq_borrar: [{ pregunta: 'f1' }, no('pedidos_faq', 'f1')],
  bot_pagina: [{ recomendarCuenta: true, minimoPresupuestoKg: 80 }, () => uno('pedidos_config', 'bot').recomendarCuenta === true && uno('pedidos_config', 'bot').minimoPresupuestoKg === 80],
  fijos_envio: [{ activo: true }, () => uno('pedidos_config', 'clientes_fijos').activo === true],
  fijo_guardar: [{ cliente: 'Restaurante Luna', dias: ['Martes', 'Viernes'] }, () => C('c2').fijo.dias.join() === '2,5' && C('c2').fijo.activo],
  fijo_quitar: [{ cliente: 'Carnicería Sol' }, () => !C().fijo],
  lista_crear: [{ clientes: [{ nombre: 'Pepe', monto: 10 }, { nombre: 'Ana', monto: 5 }] }, hay('repartos', (r) => r.total === 15 && r.clientes?.length === 2)],
  lista_agregar_cliente: [{ lista: 'l1', nombre: 'Pepe', monto: 50 }, () => L().length === 3 && L()[2].billAmount === 50],
  lista_corregir_cliente: [{ lista: 'l1', fila: 'sol', monto: 1500 }, () => L()[0].billAmount === 1500 && L()[1].billAmount === 2000],
  lista_cobrar: [{ lista: 'l1', fila: 'luna', cobrado: 500 }, () => JSON.stringify(L()[1]).includes('500') && JSON.stringify(L()[0]) === JSON.stringify(SEMILLA().repartos[0].clientes[0])],
  lista_quitar_cliente: [{ lista: 'l1', fila: 1 }, () => L().length === 1 && L()[0].id === 'x2'],
  lista_fecha: [{ lista: 'l1', fecha: '2030-01-15' }, () => uno('repartos', 'l1').date === '2030-01-15' && L().length === 2],
  lista_borrar: [{ lista: 'l1' }, no('repartos', 'l1')],
  boleta_corregir: [{ boleta: 'b1', renglones: nalga }, () => uno('boletas_venta', 'b1').total === 1320],
  boleta_kilos: [{ boleta: 'reparto_l1_x1', cliente: 'Carnicería Sol', renglones: nalga }, () => { const b = uno('boletas_venta', 'reparto_l1_x1'); return b.total === 1320 && b.origen === 'reparto' && b.repartoId === 'l1'; }],
  boleta_anular: [{ boleta: 'b1', motivo: 'error de carga' }, () => uno('boletas_venta', 'b1').anulada === true],
  boleta_borrar: [{ boleta: 'b1' }, no('boletas_venta', 'b1')],
  boleta_al_chat: [{ boleta: 'b1' }, () => pedidas.some((x) => x.boletaId === 'b1' && x.enviar)],
  factura_manual: [{ cliente: 'Carnicería Sol', ivaPct: 0, renglones: nalga }, hay('facturacion_facturas', (f) => f.numero === 8 && f.total === 1320)],
  factura_anular: [{ factura: 'fa1', motivo: 'error de carga' }, () => !!uno('facturacion_facturas', 'fa1').anulada && uno('boletas_venta', 'b2').factura === null],
  precio_cliente: [{ cliente: 'Carnicería Sol', producto: 'Asado', precioKg: 77 }, () => C().precios.a.precioKg === 77 && C().precios.n.precioKg === 100],
  precio_cliente_quitar: [{ cliente: 'Carnicería Sol', producto: 'Nalga' }, () => !C().precios.n],
  producto_crear: [{ nombre: 'Vacío' }, hay('cortes', (x) => x.nombre === 'Vacío')],
  producto_codigo: [{ producto: 'Asado cortado', codigo: 9 }, () => K('a2').codigoFacturacion === 9],
  producto_unir: [{ repetido: 'Asado cortado', queda: 'Asado' }, () => K('a').alias?.some((x) => /asado cortado/i.test(x)) && K('a2')?.activo !== true],
  tabla_crear: [{ nombre: 'Lista 2' }, hay('tablas_precios', (t) => t.nombre === 'Lista 2')],
  tabla_renombrar: [{ tabla: 'Lista 1', nombre: 'Mayo' }, () => T().nombre === 'Mayo'],
  tabla_columna_agregar: [{ tabla: 'tb', columna: 'Oferta' }, () => T().columnas.length === 3 && T().filas[0].valores.length === 3],
  tabla_columna_renombrar: [{ tabla: 'tb', columna: 'precio', nombre: '$/kg' }, () => T().columnas.join() === 'Corte,$/kg'],
  tabla_columna_borrar: [{ tabla: 'tb', columna: 'Corte' }, () => T().columnas.join() === 'Precio' && T().filas[0].valores.join() === '100'],
  tabla_fila_agregar: [{ tabla: 'tb', valores: ['Vacío', '120'] }, () => T().filas[2].valores.join() === 'Vacío,120'],
  tabla_fila_borrar: [{ tabla: 'tb', fila: 1 }, () => T().filas.length === 1 && T().filas[0].valores[0] === 'Asado'],
  tabla_mover_fila: [{ tabla: 'tb', fila: 'asado', posicion: 1 }, () => T().filas[0].valores[0] === 'Asado'],
  tabla_mover_columna: [{ tabla: 'tb', columna: 'Precio', posicion: 1 }, () => T().columnas.join() === 'Precio,Corte' && T().filas[0].valores.join() === '100,Nalga'],
  tabla_celda: [{ tabla: 'tb', fila: 'asado', columna: 'Precio', valor: '95' }, () => T().filas[1].valores.join() === 'Asado,95'],
  tabla_borrar: [{ tabla: 'tb' }, no('tablas_precios', 'tb')],
  contacto_corregir: [{ contacto: 'Restaurante Luna', nombre: 'Luna Bar', telefono: '1155550000' }, () => C('c2').nombre === 'Luna Bar' && JSON.stringify(C('c2')).includes('1155550000')],
  contacto_fiscal: [{ cliente: 'Carnicería Sol', condicionIVA: 'EXENTO' }, () => C().fiscal.condicionIVA === 'EXENTO' && C().fiscal.nroDoc === '20-12345678-6'],
  contacto_roles: [{ contacto: 'Restaurante Luna', cliente: true, proveedor: true }, () => C('c2').roles.proveedor === true],
  contacto_alias: [{ contacto: 'Carnicería Sol', alias: 'Solcito' }, () => C().alias.length === 2],
  contacto_etiqueta: [{ contacto: 'Carnicería Sol', etiqueta: 'Mayorista' }, () => C().etiquetas.length === 2],
  etiqueta_crear: [{ nombre: 'Moroso' }, () => JSON.stringify(todos('pedidos_config')).includes('Moroso')],
  contacto_archivar: [{ contacto: 'Restaurante Luna' }, () => C('c2').activo === false],
  contacto_reactivar: [{ contacto: 'Almacén Cerrado' }, () => C('c9').activo === true],
  contacto_fusionar: [{ repetido: 'Restorán Luna viejo', queda: 'Restaurante Luna' }, () => C('c3')?.activo !== true && JSON.stringify(C('c2').alias || []).toLowerCase().includes('viejo')],
  grupo_crear: [{ nombre: 'Norte' }, hay('pedidos_grupos', (g) => g.nombre === 'Norte' && g.tipo === 'otro')],
  grupo_cambiar: [{ grupo: 'Centro', nombre: 'Microcentro' }, () => uno('pedidos_grupos', 'gr1').nombre === 'Microcentro'],
  grupo_cliente: [{ grupo: 'Centro', cliente: 'Carnicería Sol' }, () => uno('pedidos_grupos', 'gr1').miembros.join() === 'c2,c1'],
  grupo_borrar: [{ grupo: 'Centro' }, no('pedidos_grupos', 'gr1')],
  equipo_crear: [{ nombre: 'Juan', usuario: 'juan', permisos: ['chofer'], desde: '7:00', hasta: '15:00', dias: ['Lunes'] }, () => { const j = uno('equipo', 'juan@x.test'); return j.clave === 'clave-de-prueba' && j.permisos.join() === 'chofer' && j.horario.dias.join() === '1'; }],
  equipo_clave: [{ persona: 'Ana' }, () => uno('equipo', 'ana@x.test').clave === 'clave-de-prueba'],
  equipo_cerrar_aparato: [{ persona: 'Ana', aparato: 'iphone' }, () => uno('equipo_aparatos', 'ap2').estado === 'cerrado' && uno('equipo_aparatos', 'ap1').estado === 'abierto'],
  equipo_permisos: [{ persona: 'Ana', permisos: ['kilos', 'reparto'] }, () => uno('equipo', 'ana@x.test').permisos.length === 2],
  equipo_horario: [{ persona: 'Ana', desde: '7:00', hasta: '15:00', dias: ['Lunes', 'Domingo'] }, () => { const h = uno('equipo', 'ana@x.test').horario; return h.desde === '07:00' && h.dias.join() === '0,1'; }],
  equipo_sin_horario: [{ persona: 'Ana' }, () => uno('equipo', 'ana@x.test').horario === null],
  equipo_bloquear: [{ persona: 'Ana', activo: false }, () => uno('equipo', 'ana@x.test').activo === false],
  equipo_nombre: [{ persona: 'Ana', nombre: 'Ana P.' }, () => uno('equipo', 'ana@x.test').nombre === 'Ana P.'],
  mercaderia_agregar: [{ proveedor: 'Frigorífico Uno', dia: 'Miércoles', cortes: [{ corte: 'Nalga', kg: 20 }] }, () => S().mercaderia[2].cortes[0].precioKg === 80],
  mercaderia_corregir_corte: [{ entrada: 1, corte: 'Asado', kg: 6 }, () => { const c = S().mercaderia[0].cortes; return c[1].kg === 6 && c[1].precioKg === 60 && c[0].kg === 10; }],
  mercaderia_dia: [{ entrada: 1, dia: 'Jueves' }, () => S().mercaderia[0].dia === 'Jueves'],
  mercaderia_borrar_corte: [{ entrada: 1, corte: 'Nalga' }, () => S().mercaderia[0].cortes.length === 1 && S().mercaderia[0].cortes[0].corte === 'Asado'],
  mercaderia_borrar: [{ entrada: 1 }, () => S().mercaderia.length === 1 && S().mercaderia[0].id === 'e2'],
  embutidos_agregar: [{ dia: 'Martes', embutidos: [{ tipo: 'Morcilla', kg: 3, precioKg: 30 }] }, () => S().embutidos.length === 2],
  embutidos_corregir: [{ entrada: 1, embutido: 'Chorizo', kg: 5 }, () => S().embutidos[0].embutidos[0].kg === 5 && S().embutidos[0].embutidos[0].precioKg === 40],
  embutidos_borrar: [{ entrada: 1 }, () => S().embutidos.length === 0],
  corte_crear: [{ nombre: 'Vacío' }, hay('cortes', (x) => x.nombre === 'Vacío')],
  corte_renombrar: [{ corte: 'Asado cortado', nombre: 'Asado en tiras' }, () => K('a2').nombre === 'Asado en tiras'],
  corte_categoria: [{ corte: 'Nalga', categoria: 'Vacuno' }, () => K('n').categoria === 'Vacuno'],
  corte_alias: [{ corte: 'Nalga', alias: 'nalga feteada' }, () => K('n').alias.length === 1],
  corte_archivar: [{ corte: 'Nalga' }, () => K('n').activo === false],
  corte_reactivar: [{ corte: 'Mondongo' }, () => K('z').activo === true],
  empleado_sueldo: [{ nombre: 'beto', sueldo: 700 }, () => S().empleados.length === 1 && S().empleados[0].sueldoSemanal === 700 && S().empleados[0].diasTrabajados.length === 2],
  empleado_dias: [{ empleado: 'Beto', dias: ['Lunes'] }, () => S().empleados[0].diasTrabajados.join() === 'Lunes'],
  adelanto_agregar: [{ empleado: 'Beto', monto: 50, dia: 'Martes' }, () => S().adelantos.length === 2],
  adelanto_borrar: [{ adelanto: 1 }, () => S().adelantos.length === 0],
  gasto_borrar: [{ gasto: 'nafta' }, () => S().gastos.length === 0],
  cuenta_agregar: [{ cliente: 'doña rosa', dia: 'Jueves', monto: 40 }, () => S().clientesCuenta.length === 1 && S().clientesCuenta[0].boletas.length === 3],
  cuenta_corregir: [{ cliente: 'Doña Rosa', boleta: 2, monto: 250 }, () => S().clientesCuenta[0].boletas.map((b) => b.monto).join() === '300,250'],
  cuenta_renombrar: [{ cliente: 'Doña Rosa', nombre: 'Rosa G.' }, () => S().clientesCuenta[0].nombre === 'Rosa G.'],
  cuenta_borrar_boleta: [{ cliente: 'Doña Rosa', boleta: 1 }, () => S().clientesCuenta[0].boletas.length === 1 && S().clientesCuenta[0].boletas[0].monto === 200],
  cuenta_borrar: [{ cliente: 'Doña Rosa' }, () => S().clientesCuenta.length === 0],
  dinero_disponible: [{ transferencia: 900 }, () => { const d = S().pagosProveedoresEstado.dineroDisponible; return d.transferencia === 900 && d.efectivo === 5000; }],
  proveedor_pagar: [{ entrada: 1, efectivo: 1100 }, () => S().pagosProveedoresEstado.dineroDisponible.efectivo === 3900 && S().pagosProveedoresEstado.boletasPagadas['boleta-e1'] === true && S().pagosProveedores.length === 2],
  proveedor_marcar_pagada: [{ entrada: 2, pagada: true }, () => S().pagosProveedoresEstado.boletasPagadas['boleta-e2'] === true],
  proveedor_pago_borrar: [{ pago: 1 }, () => S().pagosProveedores.length === 0],
  semana_cerrar: [{}, () => S().cerrada === true && todos('gestion_semanal').filter((s) => !s.cerrada).length === 1],
  semana_nueva: [{}, () => todos('gestion_semanal').length === 1, () => base.gestion_semanal.clear()],
  balance_ganancia: [{ mercaderia: 3000 }, () => JSON.stringify(todos('user_configs')).includes('3000')],
  saldo_crear: [{ proveedor: 'Frigorífico Uno', movimientos: [{ seccion: 'boletas', monto: 1500.5 }] }, hay('clientBalances', (s) => s.boletas?.[0]?.amount === '1.500,50')],
  saldo_agregar: [{ saldo: 'sa', seccion: 'efectivo', monto: 10 }, () => uno('clientBalances', 'sa').efectivo.length === 2],
  ...Object.fromEntries(SECC.map((k) => [`saldo_quitar_${k.toLowerCase()}`, [{ saldo: 'sa', movimiento: 1 }, () => { const s = uno('clientBalances', 'sa'); return s[k].length === 0 && SECC.filter((x) => x !== k).every((x) => s[x].length === 1); }]])),
  saldo_borrar: [{ saldo: 'sa' }, no('clientBalances', 'sa')],
  transferencia_crear: [{ cliente: 'Pepe', transferencias: [{ monto: 20 }], boletas: [{ monto: 30 }] }, hay('TransferenciasClientes', (t) => t.nombreCliente === 'Pepe' && t.boletas.length === 1)],
  transferencia_agregar: [{ cuenta: 'tc', que: 'boleta', monto: 30 }, () => uno('TransferenciasClientes', 'tc').boletas.length === 2],
  transferencia_quitar: [{ cuenta: 'tc', transferencia: 1 }, () => uno('TransferenciasClientes', 'tc').transferencias.length === 0],
  transferencia_quitar_boleta: [{ cuenta: 'tc', boleta: 1 }, () => uno('TransferenciasClientes', 'tc').boletas.length === 0],
  transferencia_borrar: [{ cuenta: 'tc' }, no('TransferenciasClientes', 'tc')],
  deuda_persona_crear: [{ nombre: 'Marta' }, hay('deudaPersonas', (p) => p.nombre === 'Marta')],
  deuda_movimiento_borrar: [{ movimiento: 'dm' }, no('deudaMovimientos', 'dm')],
  deuda_persona_borrar: [{ persona: 'Carlos' }, no('deudaPersonas', 'dp')],
  cheque_varios: [{ primero: '100', cantidad: 3, importe: 50, librador: 'Gómez' }, () => todos('libroCheques').length === 4],
  cheque_corregir: [{ cheque: 'ch', banco: 'Galicia' }, () => uno('libroCheques', 'ch').banco === 'Galicia' && uno('libroCheques', 'ch').importe === 1000],
  cheque_entregar: [{ cheque: 'ch', endosadoA: 'Frigorífico' }, () => uno('libroCheques', 'ch').fechaSalida === hoy],
  cheque_borrar: [{ cheque: 'ch' }, no('libroCheques', 'ch')],
  cotizacion_crear: [{ proveedor: 'Mayorista', paquete: 'Básico', productos: [{ nombre: 'Sal', precio: 12 }] }, () => todos('listasPrecios').length === 2],
  cotizacion_precio: [{ lista: 'lp', producto: 'Sal', precio: 15 }, () => uno('listasPrecios', 'lp').productos[0].precio === 15],
  cotizacion_borrar: [{ lista: 'lp' }, no('listasPrecios', 'lp')],
  paquete_crear: [{ nombre: 'Grande', productos: ['Sal', 'Azúcar'] }, hay('pronelis', (p) => p.nombre === 'Grande' && p.productos.length === 2)],
  paquete_cambiar: [{ paquete: 'Básico', nombre: 'Chico' }, () => uno('pronelis', 'pq').nombre === 'Chico' && uno('pronelis', 'pq').productos.length === 1],
  paquete_borrar: [{ paquete: 'Básico' }, no('pronelis', 'pq')],
  proveedor_lista_crear: [{ nombre: 'Otro' }, () => todos('proveedores').length === 2],
  proveedor_lista_cambiar: [{ proveedor: 'Mayorista', contacto: '22' }, () => uno('proveedores', 'pr').contacto === '22' && uno('proveedores', 'pr').nombre === 'Mayorista'],
  proveedor_lista_borrar: [{ proveedor: 'Mayorista' }, no('proveedores', 'pr')],
};

describe('cada acción del árbol, del chat a la base', () => {
  it('ninguna acción quedó sin probar', () => {
    expect(ACCIONES.filter((a) => !a.herramienta && !a.muestra && !CASOS[a.id]).map((a) => a.id)).toEqual([]);
  });
  it.each(Object.keys(CASOS))('%s', async (id) => {
    const [datos, quedo, antes] = CASOS[id];
    antes?.();
    const foto = JSON.stringify(Object.keys(base).map(todos));
    const { r, tarjeta } = await preparar(id, datos);
    expect(r.error).toBeUndefined();
    expect(JSON.stringify(Object.keys(base).map(todos))).toBe(foto); // preparar no guarda nada
    expect(tarjeta).toMatchObject({ tipo: 'app', kind: 'arbol', accion: id });
    await ejecutarAccion(tarjeta.accion, tarjeta.datos, { clave: 'clave-de-prueba' });
    expect(quedo()).toBeTruthy();
    if (!NO_TOCAN_LA_BASE.includes(id)) expect(JSON.stringify(Object.keys(base).map(todos))).not.toBe(foto);
  });
});

const PIDEN = {
  pedidos_imprimir: { que: 'comprobantes' }, pago_foto: { pago: 'pg1' }, mi_reparto_imprimir: { lista: 'l1' }, boleta_ver: { boleta: 'b1' }, factura_imprimir: { factura: 'fa1' }, tabla_imprimir: { tabla: 'tb' },
  semana_imprimir: {}, balance_imprimir: {}, saldo_imprimir: { saldo: 'sa' }, transferencia_imprimir: { cuenta: 'tc' }, cotizacion_imprimir: { lista: 'lp' },
};

describe('ver o imprimir', () => {
  it('queda un botón, sin nada para confirmar', async () => {
    expect(ACCIONES.filter((a) => a.muestra).map((a) => a.id).sort()).toEqual(Object.keys(PIDEN).sort());
    for (const [id, datos] of Object.entries(PIDEN)) {
      const { r, tarjeta } = await preparar(id, datos);
      expect(r, id).toMatchObject({ ok: true });
      expect(tarjeta, id).toMatchObject({ tipo: 'mostrar', accion: id });
      await expect(ejecutarAccion(id, tarjeta.datos)).rejects.toThrow();
    }
  });
});

describe('la clave de una persona', () => {
  it('no viaja en la tarjeta ni se le pide a la IA', async () => {
    for (const [id, datos] of [['equipo_crear', { nombre: 'Juan', permisos: ['chofer'] }], ['equipo_clave', { persona: 'Ana' }]]) {
      const { r, tarjeta } = await preparar(id, datos);
      expect(r.mensaje).toMatch(/no se la pidas/);
      expect(tarjeta.datos).not.toHaveProperty('clave');
      expect((await preparar(id, { ...datos, clave: 'secreta123' })).r.error).toMatch(/no son de esta acción/);
      await expect(ejecutarAccion(id, tarjeta.datos)).rejects.toThrow(/clave/);
    }
  });
  it('sin decir qué aparato, los muestra para elegir', async () => {
    expect((await preparar('equipo_cerrar_aparato', { persona: 'Ana' })).r.opciones).toEqual([expect.stringMatching(/iPhone · Merlo/), expect.stringMatching(/Chrome en Windows · Morón/)]);
  });
});

describe('lo que no deja hacer', () => {
  const PERMISOS = ['facturar', 'kilos', 'reparto', 'chofer'];
  it('sin el permiso no arma ninguna tarjeta', async () => {
    for (const a of ACCIONES.filter((x) => !x.herramienta)) {
      for (const p of [[], ...PERMISOS.filter((x) => !a.permiso.includes(x)).map((x) => [x])]) {
        const { r, tarjeta } = await preparar(a.id, PIDEN[a.id] || CASOS[a.id][0], p);
        expect([a.id, p, !!r.error, tarjeta]).toEqual([a.id, p, true, undefined]);
      }
    }
  });
  it('la boleta no se manda a un monitor cerrado, y un renglón repetido no se guarda', async () => {
    base.pantallas.set('presencia', { vistaEn: '2020-01-01T00:00:00Z' });
    await expect(confirmar('pantalla_boleta', { boleta: 'b1' })).rejects.toThrow(/no está abierta/);
    expect(uno('pantallas', 'monitor')).toBeUndefined();
    await expect(confirmar('pedido_completar_kilos', { pedido: 'p1', kilos: [{ renglon: 1, kg: 2 }, { renglon: 1, kg: 3 }] })).rejects.toThrow(/repetido/);
  });
  it('la boleta avisa de quién es, cuánto, y que el saldo no va', async () => {
    Object.assign(base.boletas_venta.get('b1'), { ajustes: [{ tipo: 'saldoAnterior', motivo: 'debe', monto: 555 }], aPagar: base.boletas_venta.get('b1').total + 555 });
    const sin = (await preparar('pantalla_boleta', { boleta: 'b1' })).tarjeta;
    expect(sin.avisos.join(' ')).toMatch(/Carnicería Sol, total .*no se muestra ni se lee/s);
    expect(sin.avisos.join(' ')).not.toMatch(/555/);
    await ejecutarAccion(sin.accion, sin.datos);
    expect(JSON.stringify(uno('pantallas', 'monitor'))).not.toMatch(/555/);
    expect((await preparar('pantalla_boleta', { boleta: 'b1', conSaldo: true })).tarjeta.avisos.join(' ')).toMatch(/con su saldo anterior/);
  });
  it('si algo cambió después de mostrar la tarjeta, no lo pisa', async () => {
    const { tarjeta } = await preparar('mercaderia_borrar', { entrada: 1 });
    base.gestion_semanal.get('s1').mercaderia[0].dia = 'Sábado';
    await expect(ejecutarAccion(tarjeta.accion, tarjeta.datos)).rejects.toThrow(/cambi/);
    expect(S().mercaderia.length).toBe(2);
  });
  it('si se corrió de lugar pero es la misma, la encuentra', async () => {
    const { tarjeta } = await preparar('mercaderia_borrar', { entrada: 2 });
    base.gestion_semanal.get('s1').mercaderia.shift();
    await ejecutarAccion(tarjeta.accion, tarjeta.datos);
    expect(S().mercaderia.length).toBe(0);
  });
  it('una boleta facturada no se corrige, no se anula y no se borra', async () => {
    await expect(confirmar('boleta_corregir', { boleta: 'b2', renglones: nalga })).rejects.toThrow(/facturada/);
    await expect(confirmar('boleta_anular', { boleta: 'b2', motivo: 'error de carga' })).rejects.toThrow(/facturada/);
    await expect(confirmar('boleta_borrar', { boleta: 'b2' })).rejects.toThrow(/facturada/);
  });
  it('pide lo que falta y pregunta cuál cuando hay varios', async () => {
    expect((await preparar('contacto_archivar', { contacto: 'luna' })).r.opciones).toEqual(['Restaurante Luna', 'Restorán Luna viejo']);
    expect((await preparar('pedido_a_boleta', { pedido: 'p1', cliente: 'Carnicería Sol', renglones: [{ producto: 'Asado', kg: 5 }] })).r.error).toMatch(/precio/i);
    expect((await preparar('boleta_borrar', {})).r.error).toMatch(/Falta/);
    expect((await preparar('boleta_borrar', { boleta: 'b1', otra: 1 })).r.error).toMatch(/no son de esta acción/);
    expect((await preparar('tarea_mover', { tarea: 't1', fecha: '2026-02-31' })).r.error).toMatch(/fecha/);
  });
});
