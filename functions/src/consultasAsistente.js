// Cuentas que el asistente no tiene que hacer de memoria: sumar, saldos, quién debe, balance de la semana y dólar.
// Usan las mismas funciones que las pantallas (src/utils → compartido/).
import { GANANCIA_KG, totalesSemana } from './compartido/balance.js';
import { costoDeEntrada } from './compartido/cuentaContacto.js';
import { calcularDeudores, ORIGENES } from './compartido/deudores.js';
import { normalizarNombre } from './compartido/nombres.js';

const MAX = 5000;
const redondo = (n) => Math.round(n * 100) / 100;

export const crearConsultas = ({ db, buscarDolar }) => {
  const todos = async (coleccion) => (await db.collection(coleccion).limit(MAX).get()).docs.map((d) => ({ id: d.id, ...d.data() }));

  return {
    async calcular({ renglones }) {
      if (!Array.isArray(renglones) || !renglones.length || renglones.length > 200) return { error: 'Mandá entre 1 y 200 renglones.' };
      const filas = renglones.map((r) => ({ detalle: String(r?.detalle || ''), cantidad: r?.cantidad === undefined ? 1 : Number(r.cantidad), valor: Number(r?.valor) }));
      if (filas.some((f) => !Number.isFinite(f.cantidad) || !Number.isFinite(f.valor))) return { error: 'Hay un número que no se entiende.' };
      const conSubtotal = filas.map((f) => ({ ...f, subtotal: redondo(f.cantidad * f.valor) }));
      return { renglones: conSubtotal, total: redondo(conSubtotal.reduce((s, f) => s + f.subtotal, 0)) };
    },

    async saldos_deudas({ persona } = {}) {
      const [personas, movimientos] = await Promise.all([todos('deudaPersonas'), todos('deudaMovimientos')]);
      const aguja = normalizarNombre(persona);
      const elegidas = personas.filter((p) => !aguja || normalizarNombre(p.nombre).includes(aguja));
      const saldos = elegidas.map((p) => {
        const propios = movimientos.filter((m) => m.personaId === p.id);
        const saldo = redondo(propios.reduce((s, m) => s + (['suma', 'deuda'].includes(m.tipo) ? 1 : -1) * (Number(m.monto) || 0), 0));
        const ultimos = propios.sort((a, b) => String(b.fecha).localeCompare(String(a.fecha))).slice(0, aguja ? 15 : 0).map(({ id, tipo, monto, fecha, descripcion }) => ({ id, tipo, monto, fecha, descripcion }));
        return { id: p.id, persona: p.nombre, saldo, ...(aguja ? { movimientos: propios.length, ultimos } : {}) };
      }).sort((a, b) => b.saldo - a.saldo);
      return { cantidad: saldos.length, saldos: saldos.slice(0, 50) };
    },

    async quien_debe({ nombre } = {}) {
      const [corte, personas, movimientos, repartos, saldos, contactos] = await Promise.all([db.collection('config').doc('arranque').get(), ...['deudaPersonas', 'deudaMovimientos', 'repartos', 'clientBalances', 'contactos'].map(todos)]);
      const desde = corte.data()?.desde || null; // se arrancó de cero ese día: lo anterior no cuenta
      const porClave = new Map();
      contactos.forEach((c) => [c.nombre, ...(c.alias || [])].map(normalizarNombre).filter(Boolean).forEach((k) => { if (!porClave.has(k)) porClave.set(k, c); }));
      const aguja = normalizarNombre(nombre);
      const lista = calcularDeudores({ personas, movimientos, repartos, saldos, desde }, (n) => porClave.get(normalizarNombre(n)) || null).filter((d) => !aguja || normalizarNombre(d.nombre).includes(aguja));
      return {
        cantidad: lista.length, total: redondo(lista.reduce((s, d) => s + d.total, 0)),
        deudores: lista.slice(0, 40).map((d) => ({ nombre: d.nombre, total: redondo(d.total), partes: d.partes.map((p) => ({ de: ORIGENES[p.origen], monto: redondo(p.monto), ...(aguja ? { fechas: p.detalles.slice(0, 20) } : {}) })) })),
      };
    },

    async balance_semana({ cerradas = 0 } = {}) {
      const semanas = (await todos('gestion_semanal')).sort((a, b) => String(b.fechaInicio).localeCompare(String(a.fechaInicio)));
      const cuantas = Math.min(8, Math.max(0, Number(cerradas) || 0));
      const elegidas = [semanas.find((s) => s.cerrada === false), ...semanas.filter((s) => s.cerrada).slice(0, cuantas)].filter(Boolean);
      if (!elegidas.length) return { sinSemana: true };
      return {
        semanas: elegidas.map((s) => {
          const t = totalesSemana(s);
          return {
            desde: s.fechaInicio, ...(s.cerrada ? { cerrada: s.fechaCierre || true } : { enCurso: true }),
            mercaderiaKg: redondo(t.inventarioMercaderia), mercaderiaCosto: redondo((s.mercaderia || []).reduce((x, e) => x + costoDeEntrada(e), 0)), embutidosKg: redondo(t.inventarioEmbutidos),
            gastos: redondo(t.gastos), sueldos: redondo(t.sueldos), adelantos: redondo(t.adelantos), sueldosPorPagar: redondo(t.saldoPendiente), cuentasDeClientes: redondo(t.deudasClientes),
            gananciaEstimada: redondo(t.inventarioMercaderia * GANANCIA_KG.mercaderia + t.inventarioEmbutidos * GANANCIA_KG.embutidos - t.sueldos - t.gastos),
          };
        }),
        nota: `La ganancia es una estimación con $ ${GANANCIA_KG.mercaderia} por kg de carne y $ ${GANANCIA_KG.embutidos} de embutidos, menos sueldos y gastos. En Balance cada uno puede poner otros valores.`,
      };
    },

    async dolar_hoy() {
      if (!buscarDolar) return { error: 'No puedo consultar el dólar ahora.' };
      try {
        const lista = await buscarDolar();
        return { cotizaciones: lista.map(({ nombre, compra, venta, fechaActualizacion }) => ({ nombre, compra, venta, actualizado: fechaActualizacion })) };
      } catch (e) {
        console.error('dolar_hoy', e);
        return { error: 'No pude consultar la cotización. No la inventes: decile que pruebe en un rato.' };
      }
    },
  };
};

export const DECLARACIONES_CONSULTAS = [
  {
    name: 'calcular', description: 'Suma y multiplica sin errores: cada renglón es cantidad × valor, y da el total. Sirve para contar billetes, kilos por precio o cualquier cuenta. Para restar, mandá el valor en negativo.',
    parameters: { type: 'OBJECT', properties: { renglones: { type: 'ARRAY', items: { type: 'OBJECT', properties: { detalle: { type: 'STRING' }, cantidad: { type: 'NUMBER', description: 'Si no va, es 1.' }, valor: { type: 'NUMBER' } }, required: ['valor'] } } }, required: ['renglones'] },
  },
  {
    name: 'saldos_deudas', description: 'Cuánto queda en la cuenta de cada persona de la pantalla Deudas. Con un nombre trae también sus últimos movimientos, con sus ids.',
    parameters: { type: 'OBJECT', properties: { persona: { type: 'STRING' } } },
  },
  {
    name: 'quien_debe', description: 'Quién le debe plata al negocio, juntando Deudas, lo que quedó sin cobrar en Mi Reparto y los saldos, de mayor a menor. Igual que en Hoy.',
    parameters: { type: 'OBJECT', properties: { nombre: { type: 'STRING', description: 'Para ver a uno solo.' } } },
  },
  {
    name: 'balance_semana', description: 'El balance de la semana en curso: kilos, costo de la mercadería, gastos, sueldos, adelantos y ganancia estimada. Se puede comparar con semanas cerradas.',
    parameters: { type: 'OBJECT', properties: { cerradas: { type: 'NUMBER', description: 'Cuántas semanas cerradas traer además (hasta 8).' } } },
  },
  { name: 'dolar_hoy', description: 'La cotización del dólar de hoy (oficial, blue, MEP y demás).' },
];
