// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// Clientes fijos: un solo grupo que recibe, antes de cada reparto, el mensaje del bot para pedir.
// Lo usan la página (Pedidos > Clientes fijos) y las funciones (envío y respuestas).
// La lista vive en `pedidos_programacion` (un documento por cliente, `dias` = días de REPARTO)
// y los días y horas de envío en `pedidos_config/clientes_fijos`.
import { DIAS, diaSemana, fechaSalteada, sumarDias } from './whatsapp.js';

/** El mensaje es una plantilla de Meta: cambiar el texto obliga a aprobarla de nuevo. */
export const PLANTILLA = {
  nombre: 'reparto_fijo',
  idioma: 'es_AR',
  categoria: 'UTILITY',
  texto: 'Hola {{1}}, buen día. Soy el bot de La Trinidad y te escribo por tu reparto fijo del {{2}}. '
    + 'Para prepararlo, respondé este mensaje con tu pedido, o con «Estoy completo» si esta vez no necesitás nada.',
};

export const CONFIG_INICIAL = {
  activo: false, // nada sale solo hasta que se prende
  repartos: [
    { dia: 2, envioDia: 1, hora: '12:00' }, // martes: se escribe el lunes
    { dia: 5, envioDia: 4, hora: '12:00' }, // viernes: se escribe el jueves
  ],
};

export const HORA_CORTE = 5 * 60; // el pedido para envío entra hasta las 5:00 del día de reparto
const MARGEN_ENVIO = 3 * 60; // si el envío no pudo salir a la hora, se intenta hasta 3 horas después

export const configVigente = (guardada) => ({
  activo: guardada?.activo === true,
  repartos: CONFIG_INICIAL.repartos.map((base) => ({
    ...base, ...(guardada?.repartos || []).find((r) => r.dia === base.dia),
  })),
});

export const nombreDia = (dia) => DIAS.find((d) => d.n === dia)?.largo.toLowerCase() || '';

export const textoMensaje = (nombre, dia) => PLANTILLA.texto
  .replace('{{1}}', nombre)
  .replace('{{2}}', nombreDia(dia));

const aMinutos = (hhmm) => {
  const [h, m] = String(hhmm || '').split(':').map(Number);
  return h * 60 + (m || 0);
};

/** Primer día `dia` de la semana desde `fecha` (inclusive). */
const desde = (fecha, dia) => sumarDias(fecha, (dia - diaSemana(fecha) + 7) % 7);

/** El reparto que se está juntando: hoy vale hasta las 5:00, después es el de la semana que viene. */
export const proximaFecha = (dia, { fecha, minutos }) => (
  diaSemana(fecha) === dia && minutos >= HORA_CORTE ? sumarDias(fecha, 7) : desde(fecha, dia)
);

/** Cuándo sale (o salió) el mensaje de ese reparto: el `envioDia` anterior a la fecha. */
export const fechaEnvio = (fechaReparto, reparto) => (
  sumarDias(fechaReparto, -(((reparto.dia - reparto.envioDia + 7) % 7) || 7))
);

/** ¿A este cliente hay que escribirle por ese reparto? */
export const recibe = (miembro, fechaReparto) => miembro?.activo !== false
  && (miembro?.dias || []).includes(diaSemana(fechaReparto))
  && !fechaSalteada(miembro, fechaReparto);

/** Envíos que tocan en este momento: [{ reparto, fechaReparto }]. `ahora` = { fecha, minutos } de Argentina. */
export const enviosQueTocan = (config, { fecha, minutos }) => {
  if (!config.activo) return [];
  return config.repartos
    .filter((r) => r.envioDia === diaSemana(fecha) && r.envioDia !== r.dia)
    .filter((r) => minutos >= aMinutos(r.hora) && minutos < aMinutos(r.hora) + MARGEN_ENVIO)
    .map((r) => ({ reparto: r, fechaReparto: desde(sumarDias(fecha, 1), r.dia) }));
};

/** Cómo viene un cliente en el tablero, según lo que se guardó de su respuesta. */
export const estadoRespuesta = (respuesta, enviado) => {
  if (respuesta?.pedido) return 'pedido';
  if (respuesta?.completo) return 'completo';
  if (respuesta?.textos?.length) return 'revisar';
  if (enviado?.estado === 'fallido') return 'fallido';
  return 'sin';
};
