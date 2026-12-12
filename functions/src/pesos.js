// Cuánto pesa, aproximadamente, una pieza (o un gancho) de cada producto.
// Los datos salen de la página del negocio (repo Latrinidadcortes, src/data/products.json):
// si cambian allá, hay que cambiarlos acá.
const PESOS = [
  [/bondiola/, 2.5],
  [/carre/, 5],
  [/churrasquito/, 0.5],
  [/jamon/, 10],
  [/matambrito/, 2],
  [/paleta/, 5],
  [/pechito|manta/, 5],
  [/puro cerdo/, 10],
  [/ribs/, 0.7],
  [/solomillo/, 0.6],
  [/chorizo.*bombon/, 6],
  [/chorizo/, 10],
  [/viena/, 4], // se vende por paquete (dicho por el frigorífico)
  [/salchicha/, 2.5],
  [/morcilla/, 5],
  [/panceta|ahumada/, 1],
  [/huesito/, 1],
  [/patita|manito/, 0.5],
  [/\bochi\b/, 7],
];

/** Kilos de una pieza del producto, o null si no lo sabemos. */
export const pesoDePieza = (nombre) => {
  const n = String(nombre ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  return PESOS.find(([patron]) => patron.test(n))?.[1] ?? null;
};

/** Productos cuya pieza es un paquete. */
export const porPaquete = (nombre) => /viena/i.test(String(nombre ?? ''));

/** Peso aproximado de todo el pedido, o null si hay algo que no se puede calcular (cajas, productos sin dato). */
export const pesoEstimado = (items) => {
  let total = 0;
  for (const r of items) {
    const porPieza = r.unidad === 'caja' || r.unidad === 'cajon' ? null : pesoDePieza(r.corte || r.texto);
    const kg = r.unidad === 'kg' ? r.cantidad : porPieza === null ? null : r.cantidad * porPieza;
    if (kg === null) return null;
    total += kg;
  }
  return Math.round(total * 100) / 100;
};

/** Renglones pedidos en kilos que no llegan a una pieza entera: [{ nombre, kg (de una pieza) }]. */
export const menosDeUnaPieza = (items) => items
  .filter((r) => r.unidad === 'kg')
  .map((r) => ({ nombre: r.corte || r.texto, kg: pesoDePieza(r.corte || r.texto), pedido: r.cantidad }))
  .filter((r) => r.kg !== null && r.pedido < r.kg)
  .map(({ nombre, kg }) => ({ nombre, kg }));
