// Decisiones que el sistema (el bot) le pide a una persona: un dato, una confirmación o una elección.
// Lógica pura: qué tipos hay, cómo se explican y cómo se valida la respuesta. La ventana y la cola
// viven en components/decisiones y contexts/DecisionesProvider.

export const TIPOS_DECISION = {
  precio_faltante: 'precio_faltante',
};

const miles = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** Lee un precio escrito a mano ("12.500", "12500,50", "$ 9800"). Devuelve número > 0 o null. */
export const leerPrecio = (texto) => {
  let s = String(texto ?? '').replace(/[$\s]/g, '');
  if (!s) return null;
  // "12.500" o "1.250.000" son miles; "12.500,5" lleva coma decimal; "9800.5" es decimal.
  if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
  const n = Number(s);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 100) / 100 : null;
};

/**
 * Cómo se explica una decisión en la ventana: título, la explicación (qué, de quién, para qué y por qué)
 * y los datos sueltos para mostrar en filas.
 */
export const explicarDecision = (d) => {
  if (d?.tipo === TIPOS_DECISION.precio_faltante) {
    const { cliente = 'el cliente', producto = 'el producto', para, kg, ultimoPrecio } = d.datos || {};
    const filas = [
      ['Cliente', cliente],
      ['Producto', producto],
      ...(kg ? [['Kilos', `${miles(kg)} kg`]] : []),
      ...(para ? [['Para', para]] : []),
      ...(ultimoPrecio ? [['Último precio que tuvo', `$ ${miles(ultimoPrecio)} el kg`]] : []),
    ];
    return {
      titulo: 'Falta un precio',
      explicacion: `${cliente} no tiene precio de ${producto} en su ficha.`
        + ` Lo necesito para ${para ? `armar ${para}` : 'armar la boleta'}. ¿Cuánto es el kilo?`,
      filas,
    };
  }
  return { titulo: 'Necesito una decisión', explicacion: d?.datos?.texto || '', filas: [] };
};

/** Valida la respuesta antes de aceptarla. Devuelve { ok, valor, error }. */
export const validarRespuesta = (d, respuesta = {}) => {
  if (d?.tipo === TIPOS_DECISION.precio_faltante) {
    const precioKg = leerPrecio(respuesta.precio);
    if (!precioKg) return { ok: false, error: 'Escribí el precio por kilo, por ejemplo 12.500' };
    return { ok: true, valor: { precioKg, guardarEnFicha: respuesta.guardarEnFicha !== false } };
  }
  return { ok: true, valor: respuesta };
};

/** Arma la decisión de precio faltante para un renglón de boleta. */
export const decisionPrecioFaltante = ({ clienteId, cliente, productoId, producto, kg, para, ultimoPrecio }) => ({
  tipo: TIPOS_DECISION.precio_faltante,
  clave: `precio:${clienteId}:${productoId}`,
  datos: { clienteId, cliente, productoId, producto, kg, para, ultimoPrecio },
});

/** Junta la cola: sin repetidas (misma clave), las más viejas primero, las pospuestas al final. */
export const ordenarCola = (decisiones, pospuestas = []) => {
  const unicas = [...new Map(decisiones.map((d) => [d.clave || d.id, d])).values()];
  const peso = (d) => (pospuestas.includes(d.id) ? 1 : 0);
  return unicas.sort((a, b) => peso(a) - peso(b) || String(a.creada || '').localeCompare(String(b.creada || '')));
};
