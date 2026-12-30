// Números en palabras, para que la voz los diga siempre bien ("ciento treinta y un mil pesos con cincuenta").
const HASTA_29 = ['cero', 'uno', 'dos', 'tres', 'cuatro', 'cinco', 'seis', 'siete', 'ocho', 'nueve', 'diez', 'once', 'doce', 'trece', 'catorce',
  'quince', 'dieciséis', 'diecisiete', 'dieciocho', 'diecinueve', 'veinte', 'veintiuno', 'veintidós', 'veintitrés', 'veinticuatro', 'veinticinco',
  'veintiséis', 'veintisiete', 'veintiocho', 'veintinueve'];
const DECENAS = ['', '', '', 'treinta', 'cuarenta', 'cincuenta', 'sesenta', 'setenta', 'ochenta', 'noventa'];
const CENTENAS = ['', 'ciento', 'doscientos', 'trescientos', 'cuatrocientos', 'quinientos', 'seiscientos', 'setecientos', 'ochocientos', 'novecientos'];

const menorDeMil = (n) => {
  if (n === 100) return 'cien';
  const partes = [];
  if (n >= 100) partes.push(CENTENAS[Math.floor(n / 100)]);
  const r = n % 100;
  if (r && r < 30) partes.push(HASTA_29[r]);
  else if (r) partes.push(DECENAS[Math.floor(r / 10)] + (r % 10 ? ` y ${HASTA_29[r % 10]}` : ''));
  return partes.join(' ');
};
/** "veintiuno" → "veintiún", "treinta y uno" → "treinta y un": así va antes de una palabra (mil, pesos, kilos). */
const corto = (t) => t.replace(/veintiuno$/, 'veintiún').replace(/uno$/, 'un');

/** Entero de 0 a 999.999.999 en palabras. */
export const enPalabras = (numero) => {
  const n = Math.round(Math.abs(Number(numero) || 0));
  if (n === 0) return 'cero';
  const millones = Math.floor(n / 1e6);
  const miles = Math.floor(n / 1000) % 1000;
  const resto = n % 1000;
  const partes = [];
  if (millones) partes.push(millones === 1 ? 'un millón' : `${corto(enPalabras(millones))} millones`);
  if (miles) partes.push(miles === 1 ? 'mil' : `${corto(menorDeMil(miles))} mil`);
  if (resto) partes.push(menorDeMil(resto));
  return partes.join(' ');
};

/** Plata: "un millón de pesos", "mil doscientos pesos con cincuenta centavos". */
export const pesosHablados = (monto) => {
  const centavosTotales = Math.round(Math.abs(Number(monto) || 0) * 100);
  const enteros = Math.floor(centavosTotales / 100);
  const centavos = centavosTotales % 100;
  const justo = enteros >= 1e6 && enteros % 1e6 === 0;
  const base = `${corto(enPalabras(enteros))} ${justo ? 'de ' : ''}${enteros === 1 ? 'peso' : 'pesos'}`;
  return centavos ? `${base} con ${corto(enPalabras(centavos))} ${centavos === 1 ? 'centavo' : 'centavos'}` : base;
};

/** Kilos: "diez kilos y medio", "tres kilos doscientos", "doscientos cincuenta gramos". */
export const kilosHablados = (kg) => {
  const gramosTotales = Math.round(Math.abs(Number(kg) || 0) * 1000);
  const enteros = Math.floor(gramosTotales / 1000);
  const gramos = gramosTotales % 1000;
  if (!enteros) return `${corto(enPalabras(gramos))} gramos`;
  const base = `${corto(enPalabras(enteros))} ${enteros === 1 ? 'kilo' : 'kilos'}`;
  if (!gramos) return base;
  return gramos === 500 ? `${base} y medio` : `${base} ${corto(enPalabras(gramos))}${gramos < 100 ? ' gramos' : ''}`;
};
