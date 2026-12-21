// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Datos para facturar que viven DENTRO de la ficha del contacto (`contactos/{id}.fiscal`)
// y precios por kg del cliente (`contactos/{id}.precios[productoId] = { precioKg, actualizado }`).
// Un cliente es uno solo en todo el programa: no hay otra lista de clientes para facturar.

export const TIPOS_DOC = ['CUIT', 'DNI', 'CUIL'];
export const CONDICIONES_IVA = ['RESP. INSCRIPTO', 'MONOTRIBUTO', 'EXENTO', 'CONSUMIDOR FINAL', 'NO RESPONSABLE'];

/** Explicaciones cortas para quien no sabe de impuestos. */
export const AYUDA_IVA = {
  'RESP. INSCRIPTO': 'Empresa o comercio que cobra IVA. Se le hace Factura A.',
  MONOTRIBUTO: 'Pequeño contribuyente. Se le hace Factura A o B según corresponda.',
  EXENTO: 'No paga IVA por su actividad.',
  'CONSUMIDOR FINAL': 'Persona que compra para uso propio. Se le hace Factura B.',
  'NO RESPONSABLE': 'No está inscripto en IVA.',
};

export const soloDigitos = (v) => String(v ?? '').replace(/\D/g, '');

/** CUIT/CUIL válido: 11 dígitos y dígito verificador correcto (módulo 11). */
export const cuitValido = (valor) => {
  const d = soloDigitos(valor);
  if (d.length !== 11) return false;
  const pesos = [5, 4, 3, 2, 7, 6, 5, 4, 3, 2];
  const suma = pesos.reduce((acc, p, i) => acc + p * Number(d[i]), 0);
  let verif = 11 - (suma % 11);
  if (verif === 11) verif = 0;
  if (verif === 10) return false;
  return verif === Number(d[10]);
};

/** 30712345678 → 30-71234567-8 (si no tiene 11 dígitos lo deja como está). */
export const formatearCuit = (valor) => {
  const d = soloDigitos(valor);
  return d.length === 11 ? `${d.slice(0, 2)}-${d.slice(2, 10)}-${d.slice(10)}` : String(valor ?? '').trim();
};

/** Problema con los datos fiscales (texto simple) o '' si está bien. Todo es opcional hasta que se factura. */
export const errorFiscal = (fiscal = {}) => {
  const nro = String(fiscal.nroDoc ?? '').trim();
  if (!nro) return '';
  if (fiscal.tipoDoc === 'DNI') {
    return /^\d{7,8}$/.test(soloDigitos(nro)) && soloDigitos(nro) === nro.replace(/[.\s]/g, '') ? '' : 'El DNI tiene 7 u 8 números.';
  }
  return cuitValido(nro) ? '' : 'El CUIT/CUIL no es válido: tiene que tener 11 números. Revisalo.';
};

export const FISCAL_VACIO = { tipoDoc: 'CUIT', nroDoc: '', condicionIVA: 'CONSUMIDOR FINAL', domicilioFiscal: '', email: '' };

export const fiscalDeContacto = (contacto) => ({ ...FISCAL_VACIO, ...(contacto?.fiscal || {}) });

/** ¿Alcanza lo cargado en la ficha para emitir una factura? Devuelve la lista de faltantes. */
export const faltantesParaFacturar = (contacto) => {
  const f = fiscalDeContacto(contacto);
  const faltan = [];
  if (f.condicionIVA !== 'CONSUMIDOR FINAL') {
    if (!String(f.nroDoc).trim()) faltan.push('CUIT');
    else if (errorFiscal(f)) faltan.push('CUIT válido');
    if (!String(f.domicilioFiscal || contacto?.contacto?.direccion || '').trim()) faltan.push('domicilio');
  }
  return faltan;
};

/** Tipo de factura sugerido según la condición de IVA del cliente (lo confirma la persona). */
export const tipoFacturaSugerido = (condicionIVA) =>
  condicionIVA === 'RESP. INSCRIPTO' || condicionIVA === 'MONOTRIBUTO' ? 'Factura A' : 'Factura B';

/** Precio por kg del cliente para un producto, o null si no tiene. */
export const precioKgDe = (contacto, productoId) => {
  const p = contacto?.precios?.[productoId]?.precioKg;
  return Number.isFinite(Number(p)) && p !== '' && p !== null && Number(p) > 0 ? Number(p) : null;
};

/** "10.500,50" o "10500.5" → 10500.5. Devuelve NaN si no es un número. */
export const leerPrecio = (texto) => {
  if (typeof texto === 'number') return texto;
  let t = String(texto ?? '').trim().replace(/[$\s]/g, '');
  if (!t) return NaN;
  if (t.includes(',')) t = t.replace(/\./g, '').replace(',', '.');
  else if ((t.match(/\./g) || []).length > 1) t = t.replace(/\./g, '');
  else if (/^\d{1,3}\.\d{3}$/.test(t)) t = t.replace('.', '');
  return Number(t);
};

/** Renglones { productoId, producto, kg, precioKg } → { renglones con subtotal, total }. */
export const totalizar = (renglones = []) => {
  const lista = renglones.map((r) => {
    const kg = Number(r.kg) || 0;
    const precioKg = Number(r.precioKg) || 0;
    return { ...r, kg, precioKg, subtotal: Math.round(kg * precioKg * 100) / 100 };
  });
  const total = Math.round(lista.reduce((a, r) => a + r.subtotal, 0) * 100) / 100;
  return { renglones: lista, total };
};
