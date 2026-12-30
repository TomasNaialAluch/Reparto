// Los motores del asistente, sus precios y las cuentas del gasto.
// PRECIOS: USD por millón de tokens, Vertex AI, región global, pago por uso.
// Fuente: https://cloud.google.com/model-garden/pricing (leída el 12/12/2026). Actualizar acá si cambian.
// `audio`: solo si el audio se cobra distinto que el texto (leído el 30/12/2026).
export const PRECIOS = {
  'gemini-3.1-flash-lite': [{ desde: '2026-01-01', entrada: 0.25, audio: 0.5, cache: 0.025, salida: 1.5 }],
  'gemini-3.5-flash-lite': [{ desde: '2026-01-01', entrada: 0.3, cache: 0.03, salida: 2.5 }],
  'gemini-3.8-flash': [
    { desde: '2026-01-01', entrada: 0.75, cache: 0.075, salida: 3.75 },
    { desde: '2027-01-01', entrada: 1.5, cache: 0.15, salida: 7.5 },
  ],
};

// `modelos`: el primero es el que se usa; los otros, solo si ese no existe.
export const MOTORES = {
  rapido: { nombre: 'Rápido', detalle: 'Barato y ágil, para lo de todos los días.', modelos: ['gemini-3.1-flash-lite', 'gemini-3.5-flash-lite'] },
  capaz: { nombre: 'Más capaz', detalle: 'Para preguntas difíciles o con muchas cuentas. Tarda más.', modelos: ['gemini-3.8-flash'] },
};
export const MOTOR_INICIAL = 'rapido';

export const motorValido = (id) => (Object.prototype.hasOwnProperty.call(MOTORES, id) ? id : MOTOR_INICIAL);

export const precioDe = (modelo, fecha) => {
  const tramos = PRECIOS[modelo] || [];
  return [...tramos].reverse().find((t) => t.desde <= fecha) || tramos[0];
};

export const TOKENS_CERO = { entrada: 0, cache: 0, salida: 0 };

/** Los tokens de audio vienen incluidos en los de entrada; se anotan aparte solo si hubo. */
const audioDe = (uso) => (uso.promptTokensDetails || []).filter((d) => d.modality === 'AUDIO').reduce((s, d) => s + (d.tokenCount || 0), 0);
const conAudio = (audio) => (audio ? { audio } : {});

/** Suma lo que informa Gemini en `usageMetadata`. La salida incluye el razonamiento. */
export const sumarUso = (acumulado, uso = {}) => ({
  entrada: acumulado.entrada + (uso.promptTokenCount || 0) + (uso.toolUsePromptTokenCount || 0),
  cache: acumulado.cache + (uso.cachedContentTokenCount || 0),
  salida: acumulado.salida + (uso.candidatesTokenCount || 0) + (uso.thoughtsTokenCount || 0),
  ...conAudio((acumulado.audio || 0) + audioDe(uso)),
});

/** Costo en USD. Los tokens en caché vienen incluidos en los de entrada. */
export const costoUsd = (modelo, { entrada, cache, salida, audio = 0 }, fecha) => {
  const p = precioDe(modelo, fecha);
  if (!p) return 0;
  return ((entrada - cache) * p.entrada + cache * p.cache + audio * ((p.audio ?? p.entrada) - p.entrada) + salida * p.salida) / 1_000_000;
};

const VACIO = { consultas: 0, entrada: 0, salida: 0, usd: 0 };
const sumarFila = (fila = VACIO, tokens, usd, cuenta) => ({
  consultas: fila.consultas + cuenta,
  entrada: fila.entrada + tokens.entrada,
  salida: fila.salida + tokens.salida,
  usd: fila.usd + usd,
});

/** El documento del mes después de una consulta. `fecha` es AAAA-MM-DD. Una nota de audio suma gasto pero no consulta (`cuenta: 0`): la consulta es la del chat que sigue. */
export const agregarConsulta = (mes, { motor, modelo, tokens, fecha, cuenta = 1 }) => {
  const usd = costoUsd(modelo, tokens, fecha);
  return {
    ...sumarFila(mes || VACIO, tokens, usd, cuenta),
    primerDia: mes?.primerDia || fecha,
    motores: { ...mes?.motores, [motor]: sumarFila(mes?.motores?.[motor], tokens, usd, cuenta) },
  };
};

/** Cuántas veces más caro es "capaz" que "rapido" en una consulta típica. */
const vecesMasCaro = (fecha) => {
  const tipica = { entrada: 20000, cache: 0, salida: 1000 };
  return Math.round(costoUsd(MOTORES.capaz.modelos[0], tipica, fecha) / costoUsd(MOTORES.rapido.modelos[0], tipica, fecha));
};

/** Lo que ve el usuario: gasto del mes y proyección a fin de mes al ritmo actual. */
export const resumirMes = (mes, fecha) => {
  const [anio, numeroMes, dia] = fecha.split('-').map(Number);
  const diasDelMes = new Date(Date.UTC(anio, numeroMes, 0)).getUTCDate();
  const datos = mes || VACIO;
  // El ritmo se calcula desde el primer día que se usó, no desde el 1.
  const diasUsados = mes?.primerDia ? dia - Number(mes.primerDia.slice(8, 10)) + 1 : 1;
  return {
    consultas: datos.consultas,
    entrada: datos.entrada,
    salida: datos.salida,
    usd: datos.usd,
    usdFinDeMes: datos.usd + (datos.usd / Math.max(1, diasUsados)) * (diasDelMes - dia),
    porMotor: datos.motores || {},
    motores: Object.entries(MOTORES).map(([id, m]) => ({
      id,
      nombre: m.nombre,
      detalle: id === 'capaz' ? `${m.detalle} Cuesta unas ${vecesMasCaro(fecha)} veces más.` : m.detalle,
    })),
  };
};
