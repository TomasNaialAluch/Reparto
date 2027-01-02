// Qué se le dice al cliente de WhatsApp cuando el bot no llega a leer el pedido, y cuándo se le recomienda la página.
//   1. Escribió en partes (o falló dos veces): se le pide UNA vez que lo escriba completo en un solo mensaje.
//   2. Si tampoco se entiende: el pedido queda para revisar en la hoja del día, con todo lo que escribió, y se le ofrece el chat de la página.
// Mientras tanto lo que escribió está en Pedidos > Respuestas (`aMedias`), así no se pierde si no contesta más.
// Los dos enlaces a la página se manejan en Bot > Precios y respuestas > Página (`pedidos_config/bot`): el del chat
// arranca prendido y el de la cuenta, apagado.
import { TEXTOS } from './cerebro.js';
import { PAGINA_CHAT, PAGINA_CUENTA } from './compradores.js';

export { PAGINA_CHAT, PAGINA_CUENTA };
/** Horas que se recuerda que ya se le pidió escribir todo junto. */
const HORAS_AYUDA = 12;
/** Días entre una recomendación de la página y la siguiente, para el mismo número. */
export const DIAS_ENTRE_RECOMENDACIONES = 30;
const MAX_TEXTO_A_MEDIAS = 3000;

export const TEXTO_TODO_JUNTO = 'Perdón, no quiero anotar mal tu pedido. Si me llega en partes, me confundo.\n\nEscribímelo completo en un solo mensaje, con la cantidad y el corte. Por ejemplo:\n\n8 carré\n6 pechitos\n5 kg churrasquito';
export const TEXTO_PAGINA = `Todavía no llego a entender bien tu pedido. Ya lo dejé anotado para revisarlo.\n\nSi querés resolverlo ahora, entrá al chat de nuestra página. Es más fácil: mientras escribís te muestra los cortes.\n${PAGINA_CHAT}`;
export const TEXTO_CUENTA = `También podés pedir desde nuestra página. Creá tu cuenta y ahí ves tus pedidos y comprobantes:\n${PAGINA_CUENTA}`;

const vigente = (ayuda, ahora) => (ayuda && ahora.getTime() - new Date(ayuda.en).getTime() < HORAS_AYUDA * 3600_000 ? ayuda : null);

/** ¿El pedido ya se está tomando bien? Entonces lo que había a medias se da por resuelto. */
const encaminado = (salida) => ['completar', 'aclarar', 'entrega', 'direccion', 'confirmando'].includes(salida.estado)
  || ['crearPedido', 'sinPedido', 'minorista'].includes(salida.accion?.tipo);

/**
 * Recibe lo que decidió el cerebro y devuelve { salida, ayuda, aMedias, textoPedido }.
 *   ayuda: lo que hay que recordar en la conversación (o null)
 *   aMedias: { id, texto } para dejarlo a la vista, { id, resuelto: true } para cerrarlo, o null
 *   textoPedido: todo lo que escribió, si el pedido pasa a una persona
 */
export const ayudar = ({ salida, previa = {}, mensaje, config = {}, ahora }) => {
  const ayuda = vigente(previa.ayuda, ahora);
  if (!salida.noEntendio) {
    if (!ayuda || !encaminado(salida)) return { salida, ayuda, aMedias: null };
    return { salida, ayuda: null, aMedias: ayuda.id ? { id: ayuda.id, resuelto: true } : null };
  }

  const anotado = previa.pendiente?.renglones?.length ? [`Ya tenía anotado: ${previa.pendiente.renglones.join(', ')}`] : [];
  const textos = [...(ayuda?.textos || []), ...anotado, mensaje.texto];
  const texto = textos.join('\n').slice(0, MAX_TEXTO_A_MEDIAS);
  const recordar = (paso, extra = {}) => ({ paso, en: ahora.toISOString(), textos: [texto], ...extra });

  if (ayuda?.paso === 'junto') {
    return {
      salida: {
        respuestas: [config.enlaceChat !== false ? TEXTO_PAGINA : TEXTOS.revisar],
        estado: 'menu', pendiente: null, accion: { tipo: 'revisar', renglones: [] },
      },
      ayuda: { paso: 'pagina', en: ahora.toISOString() },
      aMedias: { id: ayuda.id, resuelto: true }, // sigue en la hoja del día, marcado para revisar
      textoPedido: texto,
    };
  }
  if (!ayuda && !mensaje.enPartes) {
    // Un solo mensaje que no se entendió: sigue como siempre. Se recuerda solo si el bot volvió a preguntar.
    return { salida, ayuda: salida.accion ? null : recordar('fallo'), aMedias: null };
  }
  if (ayuda?.paso === 'pagina') return { salida, ayuda, aMedias: null };

  const id = `medias_${Buffer.from(mensaje.id).toString('base64url')}`;
  return {
    // Se empieza de cero: va a escribir el pedido entero, no lo que falta.
    salida: { respuestas: [TEXTO_TODO_JUNTO], estado: 'pedido', pendiente: null, accion: null },
    ayuda: recordar('junto', { id }),
    aMedias: { id, texto },
  };
};

/** ¿Es buen momento para recomendar la página? Al terminar un pedido o un pago, nunca en el medio. */
export const tocaRecomendar = ({ salida, previa = {}, config = {}, ahora }) => config.recomendarCuenta === true
  && ['crearPedido', 'pago'].includes(salida.accion?.tipo)
  && !(previa.recomendadoEn && ahora.getTime() - new Date(previa.recomendadoEn).getTime() < DIAS_ENTRE_RECOMENDACIONES * 86_400_000);
