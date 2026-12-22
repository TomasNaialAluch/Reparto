// Columnas ordenables: cómo se compara cada una (por valor, no como texto).
const COLUMNAS = {
  numero: { tipo: 'num', valor: (c) => c.numero },
  fechaEntrada: { tipo: 'txt', valor: (c) => c.fechaEntrada }, // YYYY-MM-DD ordena bien como texto
  librador: { tipo: 'txt', valor: (c) => c.librador },
  banco: { tipo: 'txt', valor: (c) => c.banco },
  nroCheque: { tipo: 'num', valor: (c) => (/^\d+$/.test(String(c.nroCheque ?? '').trim()) ? Number(c.nroCheque) : null), texto: (c) => c.nroCheque },
  fechaCheque: { tipo: 'txt', valor: (c) => c.fechaCheque },
  importe: { tipo: 'num', valor: (c) => c.importe },
  fechaSalida: { tipo: 'txt', valor: (c) => c.fechaSalida },
  endosadoA: { tipo: 'txt', valor: (c) => c.endosadoA },
};

const vacioC = (v) => v === null || v === undefined || (typeof v === 'string' && !v.trim()) || (typeof v === 'number' && Number.isNaN(v));

/** Ordena como Excel: por valor, y los vacíos siempre al final (suba o baje el orden). */
export const ordenarCheques = (lista, { col, dir }) => {
  const def = COLUMNAS[col];
  if (!def) return lista;
  const signo = dir === 'asc' ? 1 : -1;
  return [...lista].sort((a, b) => {
    const va = def.valor(a);
    const vb = def.valor(b);
    const ea = vacioC(va) && !(def.texto && !vacioC(def.texto(a)));
    const eb = vacioC(vb) && !(def.texto && !vacioC(def.texto(b)));
    if (ea && eb) return 0;
    if (ea) return 1;
    if (eb) return -1;
    if (def.tipo === 'num' && typeof va === 'number' && typeof vb === 'number') return (va - vb) * signo;
    const ta = String(typeof va === 'number' ? va : (va ?? def.texto?.(a) ?? ''));
    const tb = String(typeof vb === 'number' ? vb : (vb ?? def.texto?.(b) ?? ''));
    return ta.localeCompare(tb, 'es', { sensitivity: 'base', numeric: true }) * signo;
  });
};
