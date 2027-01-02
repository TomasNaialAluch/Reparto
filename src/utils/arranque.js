// La lista de saldos iniciales: qué dice hoy el sistema de cada uno, qué hay que mirar y qué se guarda al arrancar.
// Lógica pura: no toca la base. Signo de siempre: positivo = nos debe; negativo = le debemos.
import { normalizarNombre, sonParecidos } from './nombres';
import { idBoleta } from './boletas';
import { costoDeEntrada, calcularCuenta } from './cuentaContacto';
import { parseCurrencyValue } from './money';
import { diaDe } from './corteSaldos';

const redondo = (n) => Math.round((Number(n) || 0) * 100) / 100;
const esSuma = (m) => m.tipo === 'suma' || m.tipo === 'deuda';
const DIAS_VIEJO = 60;
// "Local 12" y "Local 14" son dos, no un error de tipeo.
const numeros = (t) => String(t).replace(/\D+/g, ' ').trim();
const seParecen = (a, b) => numeros(a) === numeros(b) && sonParecidos(a, b);

export const AVISOS = {
  sinContacto: 'Sin contacto',
  parecido: 'Nombre parecido',
  varios: 'En varios registros',
  cruzado: 'Saldos a cobrar y a pagar',
  viejo: 'Sin movimientos recientes',
  sinPrecio: 'Boletas sin precio',
  precio: 'Precio a verificar',
  sinMarcar: 'Boletas anteriores sin marcar',
  cambio: 'Cambió desde la revisión',
};

const restarDias = (dia, n) => new Date(Date.parse(`${dia}T12:00:00Z`) - n * 864e5).toISOString().slice(0, 10);

/** Las semanas que al arrancar pueden tener boletas de proveedores por pagar: la abierta y las cerradas en los últimos 7 días. */
export const semanasPorPagar = (semanas, desde) => semanas
  .filter((s) => diaDe(s.fechaInicio) < desde && (s.cerrada !== true || diaDe(s.fechaCierre) >= restarDias(desde, 7)));

/** Boletas viejas sin pagar que siguen en la semana abierta: hay que cerrarla antes de arrancar, o se pagarían dos veces. */
export const boletasEnSemanaAbierta = (semanas, desde) => semanas.filter((s) => s.cerrada !== true).reduce((n, s) => {
  const pagadas = s.pagosProveedoresEstado?.boletasPagadas || {};
  return n + (s.mercaderia || []).filter((e, i) => pagadas[idBoleta(e, i)] !== true && diaDe(e.timestamp || s.fechaInicio) < desde).length;
}, 0);

/**
 * Una fila por persona con lo que el sistema dice hoy (todo lo anterior a `desde`).
 * partes: deudas (Gestión de Deudas), saldo (último de Saldo Proveedores), reparto (sin cobrar) y compras (boletas sin pagar).
 */
export const armarLista = ({ contactos = [], semanas = [], vinculaciones = [], saldos = [], personas = [], movimientos = [], repartos = [] }, desde) => {
  const porClave = new Map();
  contactos.filter((c) => c.activo !== false).forEach((c) => [c.nombre, ...(c.alias || [])].map(normalizarNombre).filter(Boolean)
    .forEach((k) => { if (!porClave.has(k)) porClave.set(k, c); }));
  const porId = new Map(contactos.map((c) => [c.id, c]));
  // Una ficha unida a otra (fusionadoEn) se cuenta en la que quedó.
  const fichaDe = (id) => { let c = porId.get(id); for (let i = 0; c?.fusionadoEn && i < 5; i += 1) c = porId.get(c.fusionadoEn) || null; return c || null; };
  const filas = new Map();
  const fila = (nombre, contactoId) => {
    const limpio = String(nombre || '').trim();
    const contacto = (contactoId && fichaDe(contactoId)) || porClave.get(normalizarNombre(limpio)) || null;
    if (!contacto && !normalizarNombre(limpio)) return null;
    const clave = contacto ? `c:${contacto.id}` : `n:${normalizarNombre(limpio)}`;
    if (!filas.has(clave)) {
      filas.set(clave, {
        clave, nombre: contacto?.nombre || limpio, contactoId: contacto?.id || null, roles: contacto?.roles || null, personas: [],
        partes: { deudas: 0, saldo: 0, reparto: 0, compras: 0 }, repartos: 0, boletas: 0, sinPrecio: 0, ultima: '', saldoDoc: null,
      });
    }
    return filas.get(clave);
  };
  const ver = (f, dia) => { if (dia > f.ultima) f.ultima = dia; };

  const cuentas = new Map();
  movimientos.forEach((m) => {
    if (diaDe(m.fecha) >= desde) return;
    const c = cuentas.get(m.personaId) || { saldo: 0, ultima: '' };
    c.saldo += (esSuma(m) ? 1 : -1) * parseCurrencyValue(m.monto);
    if (diaDe(m.fecha) > c.ultima) c.ultima = diaDe(m.fecha);
    cuentas.set(m.personaId, c);
  });
  personas.forEach((p) => {
    const f = fila(p.nombre, p.contactoId);
    if (!f) return;
    const c = cuentas.get(p.id) || { saldo: 0, ultima: '' };
    f.personas.push({ id: p.id, saldo: redondo(c.saldo) });
    f.partes.deudas += c.saldo;
    if (Math.abs(c.saldo) > 0.005) ver(f, c.ultima);
  });

  // De Saldo Proveedores vale solo el último: el anterior ya quedó adentro.
  saldos.forEach((s) => {
    if (diaDe(s.date) >= desde) return;
    const f = fila(s.clientName, s.contactoId);
    if (f && (!f.saldoDoc || diaDe(s.date) >= diaDe(f.saldoDoc.date))) f.saldoDoc = s;
  });
  filas.forEach((f) => {
    if (!f.saldoDoc) return;
    f.partes.saldo = parseCurrencyValue(f.saldoDoc.finalBalance);
    if (Math.abs(f.partes.saldo) > 0.005) ver(f, diaDe(f.saldoDoc.date));
  });

  repartos.forEach((r) => {
    if (diaDe(r.date) >= desde) return;
    (r.clientes || []).forEach((c) => {
      const falta = parseCurrencyValue(c.billAmount) - parseCurrencyValue(c.paymentAmount);
      if (!(falta > 0.005)) return;
      const f = fila(c.clientName, c.clienteId || c.contactoId);
      if (!f) return;
      f.partes.reparto += falta; f.repartos += 1; ver(f, diaDe(r.date));
    });
  });

  const porPagar = semanasPorPagar(semanas, desde);
  const idsPorPagar = new Set(porPagar.map((s) => s.id));
  porPagar.forEach((semana) => (semana.mercaderia || []).forEach((e, i) => {
    const pagadas = semana.pagosProveedoresEstado?.boletasPagadas || {};
    if (pagadas[idBoleta(e, i)] === true || diaDe(e.timestamp || semana.fechaInicio) >= desde) return;
    const f = fila(e.proveedor, e.proveedorId);
    if (!f) return;
    // Si ya está adentro del último saldo de ese proveedor, no se cuenta de nuevo.
    if (e.id && (f.saldoDoc?.boletas || []).some((b) => b.mercaderiaEntradaId === e.id)) return;
    const costo = costoDeEntrada(e);
    f.partes.compras -= costo; f.boletas += 1; if (!costo) f.sinPrecio += 1;
    ver(f, diaDe(e.timestamp || semana.fechaInicio));
  }));

  const lista = [...filas.values()].map((f) => {
    Object.keys(f.partes).forEach((k) => { f.partes[k] = redondo(f.partes[k]); });
    return { ...f, sistema: redondo(Object.values(f.partes).reduce((a, b) => a + b, 0)) };
  }).filter((f) => f.sinPrecio > 0 || Object.values(f.partes).some((v) => Math.abs(v) > 0.005));

  const viejo = restarDias(desde, DIAS_VIEJO);
  const nombres = [...lista.map((f) => ({ clave: f.clave, nombre: f.nombre })),
    ...contactos.filter((c) => c.activo !== false && !lista.some((f) => f.contactoId === c.id)).map((c) => ({ clave: `c:${c.id}`, nombre: c.nombre }))];
  return lista.map(({ saldoDoc: _saldoDoc, ...f }) => {
    const avisos = [];
    const valores = Object.values(f.partes).filter((v) => Math.abs(v) > 0.005);
    const contacto = f.contactoId ? porId.get(f.contactoId) : null;
    const parecidos = nombres.filter((n) => n.clave !== f.clave && seParecen(n.nombre, f.nombre)).map((n) => n.nombre);
    if (!f.contactoId) avisos.push({ tipo: 'sinContacto', detalle: 'No tiene ficha: puede ser una cuenta nueva o la misma de otra fila con otro nombre.' });
    if (parecidos.length) avisos.push({ tipo: 'parecido', detalle: `Se parece a ${parecidos.slice(0, 4).join(', ')}. Si es la misma cuenta, unilas.` });
    if (valores.some((v) => v > 0) && valores.some((v) => v < 0)) avisos.push({ tipo: 'cruzado', detalle: 'Tiene un saldo a cobrar en un registro y uno a pagar en otro. El total es la diferencia.' });
    else if (valores.length > 1) avisos.push({ tipo: 'varios', detalle: 'Figura en más de un registro: verificá que no sea el mismo saldo dos veces.' });
    if (f.ultima && f.ultima < viejo) avisos.push({ tipo: 'viejo', detalle: 'No tiene movimientos en los últimos 60 días.' });
    if (f.sinPrecio) avisos.push({ tipo: 'sinPrecio', detalle: `${f.sinPrecio} ${f.sinPrecio === 1 ? 'boleta sin pagar no tiene' : 'boletas sin pagar no tienen'} precio: falta sumarla${f.sinPrecio === 1 ? '' : 's'}.` });
    if (contacto) {
      const t = calcularCuenta(contacto, semanas.filter((s) => diaDe(s.fechaInicio) < desde), vinculaciones);
      if (t.totales.atipicas) avisos.push({ tipo: 'precio', detalle: `${t.totales.atipicas} ${t.totales.atipicas === 1 ? 'boleta tiene' : 'boletas tienen'} un precio por kilo fuera de lo normal.` });
      const sueltas = t.compras.filter((c) => !c.pagada && !idsPorPagar.has(c.semanaId));
      if (sueltas.length) avisos.push({ tipo: 'sinMarcar', detalle: `${sueltas.length} de semanas anteriores figuran sin pagar. No se suman: suelen estar pagadas sin marcar.`, monto: redondo(sueltas.reduce((a, c) => a + c.costo, 0)) });
    }
    // La cuenta sigue donde ya se lleva: proveedores en Saldo Proveedores, el resto en Gestión de Deudas.
    const proveedor = Math.abs(f.partes.compras) > 0 || f.sinPrecio > 0 || Math.abs(f.partes.saldo) > 0.005 || !!(f.roles?.proveedor && !f.roles?.cliente);
    const comoCliente = f.partes.reparto > 0.005 || Math.abs(f.partes.deudas) > 0.005;
    return { ...f, avisos, destino: proveedor ? 'saldos' : 'deudas', grupo: !proveedor ? 'clientes' : comoCliente ? 'ambos' : 'proveedores' };
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
};

/** Junta lo que dice el sistema con lo que ya corrigió la persona (`correcciones`: clave → { monto, destino, listo, visto, nota }). */
export const conCorrecciones = (lista, correcciones = {}, agregados = []) => {
  const claves = new Set(lista.map((f) => f.clave));
  const extra = agregados.filter((a) => !claves.has(a.clave)).map((a) => ({
    personas: [], partes: { deudas: 0, saldo: 0, reparto: 0, compras: 0 }, repartos: 0, boletas: 0, sinPrecio: 0, ultima: '', sistema: 0, avisos: [], destino: 'deudas', contactoId: null, roles: null, grupo: a.destino === 'saldos' ? 'proveedores' : 'clientes', ...a, agregado: true,
  }));
  return [...lista, ...extra].map((f) => {
    const c = correcciones[f.clave] || {};
    // Si el sistema cambió después de que lo miró, hay que volver a mirarlo.
    const cambio = c.visto != null && Math.abs(c.visto - f.sistema) > 0.005;
    return {
      ...f, monto: c.monto ?? f.sistema, corregido: c.monto != null, destino: c.destino || f.destino, nota: c.nota || '',
      listo: !!c.listo && !cambio,
      avisos: cambio ? [{ tipo: 'cambio', detalle: 'Hubo movimientos nuevos después de la revisión.' }, ...f.avisos] : f.avisos,
    };
  }).sort((a, b) => a.nombre.localeCompare(b.nombre, 'es'));
};

/** Debe solo por repartos sin cobrar: lo típico cuando se cobró y se anotó en papel. */
export const soloRepartos = (f) => f.partes.reparto > 0.005 && ['deudas', 'saldo', 'compras'].every((k) => Math.abs(f.partes[k]) <= 0.005);

export const totales = (filas) => filas.reduce((t, f) => {
  if (f.monto > 0.005) { t.nosDeben += f.monto; t.deudores += 1; }
  else if (f.monto < -0.005) { t.debemos -= f.monto; t.acreedores += 1; }
  else t.enCero += 1;
  if (f.listo) t.listos += 1;
  if (f.avisos.length && !f.listo) t.paraMirar += 1;
  return t;
}, { nosDeben: 0, debemos: 0, deudores: 0, acreedores: 0, enCero: 0, listos: 0, paraMirar: 0 });

export const GRUPOS = { clientes: ['cliente', 'clientes'], proveedores: ['proveedor', 'proveedores'], ambos: ['que es cliente y proveedor', 'que son clientes y proveedores'] };

/** Cuántas cuentas de cada grupo y cuánta plata mueve un cambio en varias a la vez. */
export const resumenDe = (filas) => {
  const t = totales(filas);
  const partes = Object.entries(GRUPOS).map(([k, [uno, varios]]) => [filas.filter((f) => f.grupo === k).length, uno, varios]).filter(([n]) => n).map(([n, uno, varios]) => `${n} ${n === 1 ? uno : varios}`);
  return { texto: partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0] || '', nosDeben: t.nosDeben, debemos: t.debemos };
};

const limpia = (c = {}) => ({ monto: c.monto ?? null, destino: c.destino || null, visto: c.visto ?? null, listo: !!c.listo, nota: c.nota || '' });
const mismos = (a, b) => JSON.stringify(limpia(a)) === JSON.stringify(limpia(b));

/** Un cambio en varias filas: qué guardar y qué había antes, para poder deshacerlo. */
export const cambiarVarias = (filas, correcciones, cambioDe) => {
  const despues = Object.fromEntries(filas.map((f) => [f.clave, limpia({ ...correcciones[f.clave], visto: f.sistema, ...cambioDe(f) })]));
  return { despues, antes: Object.fromEntries(filas.map((f) => [f.clave, limpia(correcciones[f.clave])])) };
};
/** Lo que hay que volver a guardar. Lo que se tocó a mano después de ese cambio queda como está. */
export const deshacerVarias = ({ antes, despues }, correcciones) => Object.fromEntries(Object.entries(antes).filter(([k]) => mismos(correcciones[k], despues[k])));

const DESCRIPCION_CIERRE = 'Cierre del saldo anterior';
export const DESCRIPCION_INICIAL = 'Saldo inicial';

/**
 * Qué documentos NUEVOS hay que crear. No cambia ni borra ninguno de los que están:
 *  - lo anterior de Gestión de Deudas se cierra con un movimiento contrario, con fecha del día antes;
 *  - el saldo inicial entra como movimiento (deudas) o como saldo (Saldo Proveedores), con la fecha de arranque.
 */
export const planDeArranque = (filas, desde) => {
  const plan = [];
  const diaAntes = restarDias(desde, 1);
  const movimiento = (personaId, monto, fecha, descripcion) => ({ coleccion: 'deudaMovimientos', datos: { personaId, tipo: monto > 0 ? 'suma' : 'resta', monto: redondo(Math.abs(monto)), fecha, descripcion } });
  filas.forEach((f) => {
    f.personas.forEach((p) => { if (Math.abs(p.saldo) > 0.005) plan.push(movimiento(p.id, -p.saldo, diaAntes, DESCRIPCION_CIERRE)); });
    const monto = redondo(f.monto);
    if (Math.abs(monto) <= 0.005) return;
    const descripcion = f.nota ? `${DESCRIPCION_INICIAL}: ${f.nota}` : DESCRIPCION_INICIAL;
    if (f.destino === 'saldos') {
      const renglon = [{ date: desde, amount: String(Math.abs(monto)), descripcion }];
      const favor = monto > 0;
      plan.push({
        coleccion: 'clientBalances',
        datos: {
          clientName: f.nombre, contactoId: f.contactoId || null, date: desde, saldoInicial: true, nota: f.nota || '',
          boletas: [], ventas: [], efectivo: [], cheques: [], transferencias: [], plataFavor: favor ? renglon : [], deudas: favor ? [] : renglon,
          totalBoletas: 0, totalVentas: 0, totalEfectivo: 0, totalCheque: 0, totalTransferencia: 0,
          totalPlata: favor ? monto : 0, totalIngresos: favor ? monto : 0, totalDeuda: favor ? 0 : -monto, finalBalance: monto,
        },
      });
      return;
    }
    const persona = f.personas[0];
    if (persona) plan.push(movimiento(persona.id, monto, desde, descripcion));
    else plan.push({ coleccion: 'deudaPersonas', datos: { nombre: f.nombre, ...(f.contactoId ? { contactoId: f.contactoId } : {}) }, movimiento: movimiento('', monto, desde, descripcion).datos });
  });
  return plan;
};

/** El saldo inicial de un contacto que sigue abierto en Saldo Proveedores (todavía no se hizo otro saldo después). */
export const deudaInicialAbierta = (contacto, saldos = [], desde) => {
  if (!desde) return 0;
  const claves = new Set([contacto.nombreNormalizado, ...(contacto.alias || []).map(normalizarNombre)]);
  const propios = saldos.filter((s) => diaDe(s.date) >= desde && (s.contactoId ? s.contactoId === contacto.id : claves.has(normalizarNombre(s.clientName))));
  return propios.length === 1 && propios[0].saldoInicial && propios[0].finalBalance < 0 ? -propios[0].finalBalance : 0;
};
