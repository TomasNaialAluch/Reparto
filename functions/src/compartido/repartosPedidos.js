// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Repartos del día en Pedidos: "Reparto 1", "Reparto 2"… numerados solos, con una descripción opcional.
// Lógica pura: la usan el hook y la pantalla.

/** Número que sigue en el día (el mayor + 1, así no se repite aunque se borre uno del medio). */
export const proximoNumero = (repartos = []) => repartos.reduce((m, r) => Math.max(m, Number(r.numero) || 0), 0) + 1;

/** "Reparto 2 · A la ciudad" (la descripción es opcional). */
export const nombreReparto = (r) => (r ? `Reparto ${r.numero}${r.descripcion ? ` · ${r.descripcion}` : ''}` : '');

/** Pedidos del reparto, y cuántos hay en cada uno: { [repartoId]: n, sin: n }. */
export const cuentaPorReparto = (pedidos = [], repartos = []) => {
  const ids = new Set(repartos.map((r) => r.id));
  const cuenta = { sin: 0 };
  repartos.forEach((r) => { cuenta[r.id] = 0; });
  pedidos.forEach((p) => { if (p.repartoId && ids.has(p.repartoId)) cuenta[p.repartoId] += 1; else cuenta.sin += 1; });
  return cuenta;
};
