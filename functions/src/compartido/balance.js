// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Cuentas de una semana de Gestión semanal. Las usan Balance y el asistente, así los dos dicen lo mismo.
const suma = (lista, valor) => (lista || []).reduce((s, x) => s + (Number(valor(x)) || 0), 0);

export const GANANCIA_KG = { mercaderia: 2500, embutidos: 1800 }; // $ por kg, hasta que cada uno pone la suya

/** Gastos, sueldos, adelantos, cuentas de clientes y kilos de la semana. */
export const totalesSemana = (semana) => {
  const sueldos = suma(semana?.empleados, (e) => e.sueldoSemanal);
  const adelantos = suma(semana?.adelantos, (a) => a.monto);
  return {
    gastos: suma(semana?.gastos, (g) => g.monto),
    sueldos,
    adelantos,
    deudasClientes: suma(semana?.clientesCuenta, (c) => suma(c.boletas, (b) => b.monto)),
    inventarioMercaderia: suma(semana?.mercaderia, (e) => suma(e.cortes, (c) => c.kg)),
    inventarioEmbutidos: suma(semana?.embutidos, (e) => suma(e.embutidos, (x) => x.kg)),
    saldoPendiente: sueldos - adelantos,
  };
};
