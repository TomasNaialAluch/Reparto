// Cómo se ordenan las opciones del Inicio: tres bloques, cada uno con un título claro.
// Cada opción se reconoce por su `path` (o por su `key` si no tiene pantalla propia).
export const SECCIONES_HOME = [
  { clave: 'dia', titulo: 'Para hoy', opciones: ['/hoy', '/pedidos', '/reparto'] },
  { clave: 'plata', titulo: 'Plata y cuentas', opciones: ['/saldo-proveedores', '/transferencias', 'gestion-semanal', '/facturacion'] },
  { clave: 'mas', titulo: 'Más', opciones: ['/contactos', 'herramientas', 'gestion'] },
];

const idDe = (item) => item.key || item.path;

/**
 * Reparte las opciones en los bloques del Inicio, en el orden de SECCIONES_HOME.
 * Lo que no figure en ningún bloque (una opción nueva) va al final del último, para que no se pierda.
 */
export const agruparHome = (items) => {
  const usadas = new Set();
  const grupos = SECCIONES_HOME.map((s) => ({
    clave: s.clave,
    titulo: s.titulo,
    items: s.opciones
      .map((id) => items.find((it) => idDe(it) === id))
      .filter(Boolean)
      .map((it) => { usadas.add(it); return it; }),
  }));
  const sueltas = items.filter((it) => !usadas.has(it));
  grupos[grupos.length - 1].items.push(...sueltas);
  return grupos.filter((g) => g.items.length > 0);
};
