// Lo que se puede hacer desde el celular. Pocas opciones a la vez: cuatro al entrar y el resto en "Más cosas".
// `titulo`: lo que dice el botón. `pregunta` y `ejemplo`: lo que se muestra para saber qué decir.
// `pedido`: cómo empieza el mensaje que recibe el asistente. `directo`: se manda sin preguntar nada.
export const PRINCIPALES = [
  { id: 'boleta', titulo: 'Hacer una boleta', pedido: 'Quiero hacer una boleta', pregunta: '¿Para quién es y qué lleva?', ejemplo: 'Don Julio, 30 kilos de nalga y 12 de peceto' },
  { id: 'factura', titulo: 'Hacer una factura', pedido: 'Quiero hacer una factura', pregunta: '¿A quién le facturás y qué?', ejemplo: 'A Don Julio, la boleta de ayer, con IVA' },
  { id: 'pedido', titulo: 'Anotar un pedido', pedido: 'Quiero anotar un pedido', pregunta: '¿Quién pide, qué y para qué día?', ejemplo: 'Lo de Marta, 20 kilos de asado para mañana' },
];
export const OTRAS = [
  { id: 'mercaderia', titulo: 'Anotar mercadería que entró', pedido: 'Quiero anotar mercadería que entró', pregunta: '¿De quién es y qué trajo?', ejemplo: 'Frigorífico Sur, 120 kilos de nalga y 45 de peceto' },
  { id: 'gasto', titulo: 'Anotar un gasto', pedido: 'Quiero anotar un gasto', pregunta: '¿En qué se gastó y cuánto?', ejemplo: 'Nafta de la camioneta, 35 mil pesos' },
  { id: 'cheque', titulo: 'Anotar un cheque', pedido: 'Quiero anotar un cheque', pregunta: '¿De quién es, de cuánto y para qué fecha?', ejemplo: 'De Don Julio, 250 mil pesos, para el 15 de enero' },
  { id: 'deudores', titulo: 'Ver quién me debe', pedido: '¿Quiénes me deben más plata?', directo: true },
];

/** Cualquier otra cosa: se pide con las palabras de cada uno, desde el inicio. */
export const LIBRE = { titulo: 'Pedime lo que necesites', pregunta: 'Decilo con tus palabras.', ejemplo: '¿Qué pedidos hay para mañana?' };

/** El mensaje que se manda: la tarea elegida y lo que dijo la persona. Se ve entero en la charla. */
export const armarPedido = (tarea, texto) => {
  const t = String(texto || '').trim();
  return tarea ? `${tarea.pedido}: ${t}` : t;
};
