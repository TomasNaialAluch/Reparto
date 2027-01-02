// Cerebro del bot: dado lo que escribió el cliente y el estado de la conversación, decide qué contestar.
// No toca Firebase ni Gemini: todo lo que necesita entra por `deps`, así se prueba entero con datos falsos.
// Sirve igual para el chat de la página (prueba) y para WhatsApp. Diseño: README-PEDIDOS-BACKEND.md.
import { esBaja, esSinPedido, interpretarCambio, interpretarRespuesta } from './compartido/interpretarRespuesta.js';
import {
  opcionDeMenu, promocionesVigentes, textoEstadoPedido, textoHorarios, textoMenu, textoPrecios, textoPromociones,
} from './compartido/pedidosBot.js';
import { reconocerCorte } from './compartido/cortes.js';
import { DIAS, diaSemana, enviosDe, proximosEnvios, sumarDias } from './compartido/whatsapp.js';
import {
  comprobanteValido, formatoMonto, leerMonto, textoUltimosPedidos,
} from './clientes.js';
import { listaDePrecios, textoPorGrupos } from './listaPrecios.js';
import {
  esPedidoMinorista, interpretarAclaracion, pedidoSinCantidad, preguntaDe, prepararTexto, revisarPedido,
} from './mayorista.js';
import {
  compraParaNegocio, consultaCompra, esReclamo, esVacunoOPollo, kilosDelTexto, kilosDeRenglones, minimoDe, TEXTOS_NUEVOS,
  textoCompraChica, textoVacunoYPollo,
} from './compradores.js';
import { menosDeUnaPieza, pesoEstimado, porPaquete } from './pesos.js';

export const ZONA = 'America/Argentina/Buenos_Aires';
const APERTURA = 4 * 60; // 4:00
const CIERRE = 12 * 60; // 12:00
const CORTE_ENVIO = 5 * 60; // el pedido para envío entra hasta las 5:00 del día de reparto
const MINIMO_ENVIO_KG = 50; // envío a un local: desde 50 kg (por mayor se vende por pieza)
const PEDIDOS_MINORISTAS = 'https://rosita-lista.web.app/';

export const TEXTOS = {
  audio: 'Por ahora no puedo escuchar audios ni ver imágenes. Escribime el pedido, o elegí la opción 7 para hablar con una persona.',
  pedirPedido: 'Escribime los cortes y la cantidad, por ejemplo: 8 carré, 6 pechitos, 5 kg churrasquito.',
  noEntendi: 'No te entendí. Escribime los cortes y la cantidad, por ejemplo: 8 carré, 6 pechitos, 5 kg churrasquito. O escribí "menú" para ver las opciones.',
  sinPedido: 'Listo, hoy no anoto nada. Cuando quieras hacer un pedido, escribime.',
  revisar: TEXTOS_NUEVOS.revisar,
  humano: 'Listo, ya aviso para que te atienda una persona. Te van a escribir a la brevedad.',
  esperandoPersona: 'Ya avisamos para que te atienda una persona; en este chat no te van a contestar. Escribinos por WhatsApp: https://wa.me/5491173508899\nPara seguir con el asistente, escribí "menú".',
  sinDato: 'Ese dato no lo tengo cargado. Te paso con una persona que te lo confirma.',
  elegirEntrega: '¿Lo retirás o te lo enviamos?\n1. Lo retiro en el local\n2. Envío',
  repetirEntrega: 'Respondé 1 para retirarlo en el local o 2 para envío. Para hablar con una persona, 7.',
  envioPersona: 'Para el envío, una persona se va a poner en contacto con vos.',
  pedirDireccion: '¿A qué dirección te lo enviamos? Escribime calle, número y localidad (y piso o referencia si hace falta).',
  repetirDireccion: 'No llegué a entender la dirección. Escribime calle, número y localidad, por ejemplo: Av. Rivadavia 1234, Morón. Para volver, escribí "menú".',
  direccionAnotada: 'Listo, anotamos tu pedido con envío a:',
  minorista: 'Para compras por menor, hacé tu pedido acá: https://rosita-lista.web.app/',
  esMinorista: 'Esa cantidad es una compra por menor. Hacé tu pedido en Rosita, nuestra carnicería: https://rosita-lista.web.app/\n\nSi es para tu negocio: por mayor vendemos los cortes por pieza. Escribime cuántas piezas necesitás.',
  pedirPresupuesto: 'Dale, armamos tu presupuesto. Contame en un mensaje:\n- Qué cortes necesitás\n- Cuántos kilos, más o menos, y cada cuánto\n- Por qué zona queda tu local',
  presupuestoAnotado: 'Listo, anotamos tu pedido de presupuesto. Una persona te va a contactar para pasártelo.',
  resolverPedido: '¿Está completo o lo querés descartar?\n1. Está completo\n2. Descartarlo',
  pedidoCompleto: 'Listo, tu pedido quedó anotado. Una persona te va a contactar.',
  pedidoDescartado: 'Listo, descartamos el pedido. Una persona te va a contactar.',
  usarComas: 'No pude separar bien tu pedido. Escribilo separando con comas, por ejemplo: 2 pechitos, 2 carré, 5 kg bondiola.',
  baja: 'Listo, no te mandamos más mensajes automáticos. Si querés volver a recibirlos, escribinos.',
  sinIdentificar: 'Para consultar un pedido necesito saber quién sos y todavía no te tengo identificado. Elegí la opción 7 y una persona te ayuda.',
  menuAbajo: 'Si querés ver las opciones, escribí "menú".',
  preciosPersona: 'Tus precios te los confirma una persona. Ya avisamos, te escriben a la brevedad.',
  pagoSinIdentificar: 'Para informar un pago necesito saber quién sos y todavía no te tengo identificado. Elegí la opción 7 y una persona te ayuda.',
  pagoNoTitular: 'Los pagos se informan desde el teléfono principal de la cuenta. Si necesitás ayuda, elegí la opción 7.',
  pedirMonto: '¿Cuánto transferiste? Escribí solo el monto, por ejemplo: 150000. Para cancelar, escribí "menú".',
  montoInvalido: 'No entendí el monto. Escribilo solo con números, por ejemplo: 150000. Para cancelar, escribí "menú".',
  pagoCancelado: 'Listo, no anoté ningún pago.',
  pagoErrorMonto: 'No pude entender el monto, así que no anoté ningún pago. Si querés intentar de nuevo, elegí "Informar un pago".',
  sinComprobante: 'Para anotar el pago necesito el comprobante: mandame la foto o el PDF de la transferencia. Para cancelar, escribí "menú".',
  comprobanteInvalido: 'Ese archivo no me sirve. Mandame el comprobante como foto (JPG o PNG) o como PDF. Para cancelar, escribí "menú".',
  pagoFalloArchivo: 'No pude guardar el comprobante. Probá mandarlo de nuevo; si sigue fallando, escribí "menú" y elegí la opción 7.',
  pagoCansado: 'No recibí el comprobante, así que no anoté ningún pago. Cuando lo tengas, elegí "Informar un pago".',
  contame: 'Contame en qué te puedo ayudar y trato de resolverlo ahora. Si preferís hablar con una persona, escribí "persona".',
};

// ── Hora y fecha de Argentina ───────────────────────────────────────────────────────────

/** { fecha: 'YYYY-MM-DD', minutos: 0..1439, dow: 0 (domingo) a 6 } en hora de Buenos Aires. */
export const ahoraAR = (ahora = new Date()) => {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-CA', {
      timeZone: ZONA, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    }).formatToParts(ahora).map((p) => [p.type, p.value])
  );
  const fecha = `${partes.year}-${partes.month}-${partes.day}`;
  return { fecha, minutos: Number(partes.hour) * 60 + Number(partes.minute), dow: diaSemana(fecha) };
};

/** Atienden de lunes a sábado, de 4 a 12 hs. */
export const estaAbierto = ({ minutos, dow }) => dow !== 0 && minutos >= APERTURA && minutos < CIERRE;

/** Retiro en el local: hasta las 12 queda para hoy; después, para el próximo día abierto (se saltea el domingo). */
export const fechaDelPedido = ({ fecha, minutos, dow }) => {
  if (dow !== 0 && minutos < CIERRE) return fecha;
  let siguiente = sumarDias(fecha, 1);
  if (diaSemana(siguiente) === 0) siguiente = sumarDias(siguiente, 1);
  return siguiente;
};

/** ¿El número es de un cliente con días de envío asignados en Pedidos > Programación? */
export const tieneDiasDeEnvio = (programacion) =>
  programacion?.activo !== false && enviosDe(programacion).some((e) => (e.dias || []).length > 0);

/**
 * Próximo día asignado al cliente (respeta pausas y días salteados); el mismo día solo si el pedido entra
 * antes de las 5. null si no tiene ninguno en las próximas 4 semanas.
 */
export const fechaDeEnvio = ({ fecha, minutos }, programacion) => {
  if (!tieneDiasDeEnvio(programacion)) return null;
  const proximo = proximosEnvios([programacion], fecha, 28)
    .find((e) => e.fecha > fecha || minutos < CORTE_ENVIO);
  return proximo?.fecha ?? null;
};

/** "hoy", "mañana" o "el lunes". */
export const etiquetaDia = (fecha, hoy) => {
  if (fecha === hoy) return 'hoy';
  if (fecha === sumarDias(hoy, 1)) return 'mañana';
  return `el ${DIAS.find((d) => d.n === diaSemana(fecha))?.largo.toLowerCase()}`;
};

// ── Utilidades de texto ─────────────────────────────────────────────────────────────────

const fmtKg = (kg) => String(kg).replace('.', ',');
const normal = (t) => String(t ?? '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[¡!¿?.,]/g, ' ').replace(/\s+/g, ' ').trim();

// Solo es saludo si el mensaje es eso y nada más ("hola", "buen día, qué tal"); "hola, hacen envíos?" es una pregunta.
const SALUDO = /^(hola|holis|buen(os|as)?( dias?| tardes?| noches?)?|menu|inicio|ayuda|opciones|volver)( que tal| como (estas|andas|andan|va)| buen(os|as)?( dias?| tardes?| noches?)?)*$/;
// Las palabras clave del menú solo valen en mensajes cortos; una pregunta larga va a las preguntas frecuentes.
const MAX_PALABRAS_CLAVE = 5;
// Avisos de pago: "informar un pago", "ya transferí", "mando el comprobante".
const PAGO = /\b(informar (un )?pago|(te |les )?(transferi|transferimos|pague|pagamos|deposite)|comprobante|transferencia)\b/;
const SI = /^(1|(ya )?(estoy|estamos) completos?|si|sip|ok|dale|listo|correcto|confirmo|esta bien|joya)$/;
const NO = /^(2|no|nop|corregir|cambiar|mal)$/;
const SOLO_NUMERO = /^\s*(opcion\s*)?\d\s*[.)]?\s*$/i;
// Respuestas a "¿lo retirás o te lo enviamos?". Ancladas: una pregunta sobre envíos no cuenta como elección.
const RETIRO = /^(1|retiro|lo retiro|retirar|lo voy a retirar|paso a buscar(lo)?|lo paso a buscar|lo busco|en el local)$/;
const ENVIO = /^(2|envio|con envio|por envio|enviar|enviamelo|envienmelo|mandamelo|mandenmelo|a domicilio|que me lo manden)$/;

// El cliente deja claro que compra por menor.
const POR_MENOR = /\b(por menor|minorista|para mi casa|para consumo (propio|personal)|soy (un )?particular|medio kilo|medio kg|cuarto kilo|cuarto de kilo|\d+ ?(g|gr|grs|gramos) de)\b/;

// Insiste en hablar con alguien.
const PIDE_PERSONA = /^(7|persona|una persona|con una persona|humano|quiero (hablar con )?(una persona|alguien)|hablar con (una persona|alguien))$/;
// Pide una cotización con sus palabras.
const PRESUPUESTO = /\b(presupuesto|presupuestar|cotizacion|cotizar|cotizame)\b/;
// Respuesta a "¿está completo o lo querés descartar?" cuando va a pasar a una persona.
const DESCARTAR = /^(2|descartar|descartarlo|descartalo|lo descarto|descarto|cancelar|cancelarlo|cancelalo|anular|anulalo|borrar|borralo)$/;
// Lo más largo que lee de una vez: alcanza para varios mensajes de WhatsApp juntos.
export const MAX_TEXTO = 1500;
// Cuántas veces puede repreguntar la IA antes de pasar a una persona.
const MAX_REPREGUNTAS = 2;

// Respuestas a "¿está completo el pedido?".
// Lo que contesta un cliente fijo cuando esta vez no necesita nada.
const ESTOY_COMPLETO = /^(hola )?(buen dia )?(no )?(ya )?(estoy|estamos) completos?( por (hoy|ahora|esta vez))?( (muchas )?gracias)?$/;
const COMPLETO = /^(1|si|sip|listo|ok|dale|completo|(ya )?(estoy|estamos) completos?|esta completo|si esta completo|si completo|eso es todo|es todo|nada mas|no nada mas|solo eso)$/;
const FALTA = /^(2|no|falta|me falta|me falta algo|agregar|agregar algo|quiero agregar|quiero agregar algo)$/;

const NOMBRE_UNIDAD = { caja: ['caja', 'cajas'], cajon: ['cajón', 'cajones'], gancho: ['gancho', 'ganchos'] };

/** Lee un pedido o un cambio aceptando "medio gancho" y "un gancho". */
const leerPedido = (texto, deps) => interpretarRespuesta(prepararTexto(texto), deps.cortes || []);
const leerCambio = (texto, deps) => interpretarCambio(prepararTexto(texto), deps.cortes || []);

/** "8 Carre", "5 kg Churrasquito", "2 cajas Bondiola (chicas)": igual para el cliente y para la página Hoy. */
const lineaPedido = (r) => {
  if (r.unidad === 'gancho' && r.cantidad === 0.5) return `medio gancho ${r.corte || r.texto}${r.detalle ? ` (${r.detalle})` : ''}`;
  const unidad = r.unidad === 'kg' ? 'kg ' : NOMBRE_UNIDAD[r.unidad] ? `${NOMBRE_UNIDAD[r.unidad][r.cantidad === 1 ? 0 : 1]} ` : '';
  if (r.unidad === 'u' && porPaquete(r.corte || r.texto)) {
    return `${fmtKg(r.cantidad)} ${r.cantidad === 1 ? 'paquete' : 'paquetes'} ${r.corte || r.texto}${r.detalle ? ` (${r.detalle})` : ''}`;
  }
  return `${fmtKg(r.cantidad)} ${unidad}${r.corte || r.texto}${r.detalle ? ` (${r.detalle})` : ''}`;
};

/** El mínimo mayorista de los envíos solo se controla si se puede calcular el peso de todo el pedido. */
const noLlegaAlMinimo = (kg) => typeof kg === 'number' && kg < MINIMO_ENVIO_KG;

const respuesta = (respuestas, estado, extra = {}) => ({ respuestas, estado, pendiente: null, accion: null, ...extra });

// ── Para leer varios mensajes seguidos de WhatsApp (tandaWhatsApp.js) ────────────────────

export const esSaludo = (texto) => SALUDO.test(normal(texto)) && normal(texto) !== 'menu';
export const pideMenu = (texto) => normal(texto) === 'menu';
export const pidePersona = (texto) => normal(texto) !== '7' && PIDE_PERSONA.test(normal(texto));

// Cierres de charla que no piden nada: "bueno", "ok, gracias", "dale, muchas gracias", "gracias, hasta mañana".
const CORTESIA = /^(?:(?:bueno|buenisimo|ok|oka|okey|okay|dale|listo|joya|genial|perfecto|barbaro|de una|de acuerdo|entendido|(?:muchas |mil |muchisimas )?gracias|igualmente|saludos|abrazo|chau|nos vemos|hasta (?:manana|luego)|che|amigo|jorge|maestro|capo)(?: |$))+$/;
const EMOJIS = /[\p{Extended_Pictographic}\p{Emoji_Modifier}\u200d\ufe0f]/gu;

/** ¿Es solo una cortesía (o un emoji), sin nada para contestar? */
export const esCortesia = (texto) => {
  const crudo = String(texto ?? '');
  const t = normal(crudo.replace(EMOJIS, ' '));
  return t ? CORTESIA.test(t) : crudo.trim() !== '';
};

/** ¿Es la respuesta a la pregunta que quedó abierta ("1", "sí", "lo retiro")? */
export const contestaPregunta = (texto, estado) => {
  const t = normal(texto);
  const formas = {
    completar: [COMPLETO, FALTA], entrega: [RETIRO, ENVIO], confirmando: [SI, NO], resolver: [COMPLETO, DESCARTAR],
  }[estado] || [];
  return formas.some((f) => f.test(t));
};

/** ¿El texto se lee como un pedido completo, sin nada para adivinar? */
export const pedidoClaro = (texto, cortes = []) => {
  const leido = leerPedido(texto, { cortes });
  return leido.tipo === 'pedido' && leido.renglones.length > 0 && revisarPedido(leido.renglones, cortes).resto.length === 0;
};

// ── Piezas del flujo ────────────────────────────────────────────────────────────────────

const mostrarMenu = (aviso) => respuesta([...(aviso ? [aviso] : []), textoMenu()], 'menu');

/** Compra por menor: se la manda a la página minorista. No se anota nada en Hoy. */
const mandarAMinorista = (texto = TEXTOS.minorista) => respuesta([texto], 'menu', { accion: { tipo: 'minorista' } });

/** Menos del mínimo mayorista. */
const pasarAMinorista = (kg) => mandarAMinorista(
  `Los envíos por mayor son desde ${MINIMO_ENVIO_KG} kg, y tu pedido suma unos ${fmtKg(kg)} kg.\nPara envíos por menor, hacé tu pedido acá: ${PEDIDOS_MINORISTAS}`
);

/** Para retirar en el local el mínimo es una pieza entera. */
const pedirPiezaEntera = (faltan) => respuesta(
  [`Para retirar en el local el mínimo es una pieza entera:\n${faltan.map((f) => `${f.nombre}: unos ${fmtKg(f.kg)} kg`).join('\n')}\n\nEscribime de nuevo el pedido. Si querés menos con envío, hacelo acá: ${PEDIDOS_MINORISTAS}`],
  'pedido'
);

const pasarEnvioAPersona = (renglones, aviso) => respuesta(
  [aviso || TEXTOS.envioPersona],
  'humano',
  { accion: { tipo: 'humano', motivo: 'envio', renglones } }
);

/** Pide la dirección de entrega; el pedido queda a medias hasta que la escriba. */
const pedirDireccion = (pendiente) => respuesta([TEXTOS.pedirDireccion], 'direccion', { pendiente });

/** Una dirección razonable: con letras y algún número, o al menos dos palabras. */
const esDireccion = (texto) => {
  const t = String(texto || '').trim();
  return t.length >= 6 && /[a-záéíóúñ]{3}/i.test(t) && (/\d/.test(t) || t.split(/\s+/).length >= 3);
};

/** Los días en que se reparte a la zona de esa dirección, según `pedidos_config/zonas_reparto` ({ dias: { 1: 'Morón, Ituzaingó' } }). */
export const diasDeZona = (direccion, zonas) => {
  const d = ` ${normal(direccion)} `;
  const hallados = DIAS.filter(({ n }) => String(zonas?.dias?.[n] ?? '').split(/[,\n;]/)
    .map((z) => normal(z)).filter((z) => z.length >= 3).some((z) => d.includes(` ${z} `)));
  return hallados.map((x) => x.largo.toLowerCase());
};

/** Envío con la dirección ya dicha: queda anotado para que una persona coordine el día. */
const pasarEnvioConDireccion = (pendiente, direccion, zonas) => {
  const dias = diasDeZona(direccion, zonas);
  const cuando = dias.length
    ? `Esa zona la repartimos ${dias.length > 1 ? 'los' : 'el'} ${dias.join(' y ')}. Una persona te confirma el día y el horario.`
    : 'Una persona te confirma el día y el horario de entrega.';
  return respuesta(
  [`${TEXTOS.direccionAnotada}\n${direccion}\n\n${cuando}`],
  'humano',
  { accion: { tipo: 'humano', motivo: 'envio', renglones: pendiente.renglones, texto: `Dirección de entrega: ${direccion}`, direccion } }
  );
};

/** Pide la confirmación del pedido ya completo (renglones, forma de entrega y día). */
const pedirConfirmacion = (pendiente, entrega, fecha, reloj, aviso = '') => {
  const cuando = etiquetaDia(fecha, reloj.fecha);
  let detalle;
  if (entrega === 'envio') {
    detalle = `Envío para ${cuando}. Si necesitás otro día, escribí 7.`;
  } else {
    detalle = `Retiro en el local para ${cuando}.`;
    if (!estaAbierto(reloj)) detalle += '\nAhora estamos cerrados (atendemos de lunes a sábado, de 4 a 12 hs).';
  }
  return respuesta(
    [`${aviso}${pendiente.lineas || pendiente.renglones.join('\n')}\n\n${detalle}\n\n¿Está bien?\n1. Sí\n2. Corregir`],
    'confirmando',
    { pendiente: { ...pendiente, entrega, fecha } }
  );
};

/** Lo que se guarda de cada renglón entre un mensaje y otro (sin `undefined`, que la base no acepta). */
const guardar = ({ texto, cantidad = null, unidad = null, detalle = '', corte = null, corteId = null, match = 'nuevo' }) => (
  { texto, cantidad, unidad, detalle, corte, corteId, match, seguridad: 'segura' }
);

/** Muestra lo que ya está anotado y hace una sola pregunta: la primera que falta resolver. */
const pedirAclaracion = (listos, dudas, intentos = 0) => {
  const anotado = listos.length ? `Anoté:\n${listos.map(lineaPedido).join('\n')}\n\n` : '';
  return respuesta([`${anotado}${preguntaDe(dudas[0])}`], 'aclarar', {
    pendiente: {
      items: listos.map(guardar),
      dudas: dudas.map((d) => ({ ...d, renglon: guardar(d.renglon) })),
      intentos,
    },
  });
};

/** La respuesta del cliente a la pregunta pendiente. */
const resolverAclaracion = (texto, entrada, deps, reloj) => {
  const { items = [], dudas = [], intentos = 0 } = entrada.pendiente || {};
  const [actual, ...demas] = dudas;
  if (!actual) return mostrarMenu();
  const dicho = interpretarAclaracion(texto, actual, deps.cortes || []);
  if (!dicho) {
    return intentos >= MAX_REPREGUNTAS
      ? cambioAPersona(texto, [...items, ...dudas.map((d) => d.renglon)].map((r) => r.corte || r.texto))
      : pedirAclaracion(items, dudas, intentos + 1);
  }
  const pendientes = demas.map((d) => d.renglon);
  let renglones;
  if (dicho.quitar) renglones = [...items, ...pendientes];
  else if (dicho.renglon) renglones = [...items, dicho.renglon, ...pendientes];
  else renglones = [...items, ...(dicho.reemplaza ? [] : [actual.renglon]), ...dicho.renglones, ...pendientes];
  if (renglones.length === 0) return respuesta([TEXTOS.sinPedido], 'menu');
  return procesarPedido({ renglones }, deps, reloj);
};

/**
 * Un pedido por texto. Si hay dudas lo deja para una persona. Si el cliente tiene días de envío asignados
 * se anota para el próximo; si no, se le pregunta si lo retira o quiere envío.
 */
const procesarPedido = (interpretado, deps, reloj, completo = false) => {
  const { listos, dudas, resto } = revisarPedido(interpretado.renglones, deps.cortes || []);
  // Antes de seguir se corrige lo que no se puede vender así o se pregunta lo que falta.
  if (dudas.length > 0 && resto.length === 0) return pedirAclaracion(listos, dudas);
  const renglones = [...listos, ...resto, ...dudas.map((d) => d.renglon)];
  const todoSeguro = renglones.length > 0 && resto.length === 0;
  if (!todoSeguro) {
    return respuesta([TEXTOS.revisar], 'menu', { accion: { tipo: 'revisar', renglones }, noEntendio: true });
  }
  const lineas = renglones.map(lineaPedido).join('\n');
  const kg = pesoEstimado(renglones);
  // `items` queda guardado para poder aplicar cambios ("que sean 7 bondiolas") antes de confirmar.
  const items = renglones.map(({ texto, cantidad, unidad, detalle, corte, corteId }) => ({ texto, cantidad, unidad, detalle, corte, corteId }));
  const pendiente = { renglones: renglones.map(lineaPedido), lineas, kg, items };

  // Antes de seguir, el cliente dice si ya está todo.
  if (!completo) {
    return respuesta(
      [`Anoté:\n${lineas}\n\n¿Está completo el pedido?\n1. Sí, está completo\n2. Quiero agregar algo`],
      'completar',
      { pendiente }
    );
  }

  if (!tieneDiasDeEnvio(deps.programacion)) {
    return respuesta([`Anoté:\n${lineas}\n\n${TEXTOS.elegirEntrega}`], 'entrega', { pendiente });
  }

  if (noLlegaAlMinimo(kg)) return pasarAMinorista(kg);
  const fecha = fechaDeEnvio(reloj, deps.programacion);
  if (!fecha) return pasarEnvioAPersona(pendiente.renglones);
  return pedirConfirmacion(pendiente, 'envio', fecha, reloj, 'Anoté:\n');
};

/** Un cambio que no se puede aplicar solo lo revisa una persona. */
const cambioAPersona = (texto, renglones = []) => respuesta(
  [TEXTOS.revisar], 'humano', { accion: { tipo: 'humano', motivo: 'cambio', texto, renglones }, noEntendio: true }
);

/** Aplica "que sean…", "y…" o "… no" al pedido que falta confirmar y vuelve a procesarlo. */
const aplicarCambio = (cambio, pendiente, texto, deps, reloj, completo = true) => {
  const items = pendiente?.items || [];
  const { accion, renglon } = cambio;
  const clave = (r) => r.corteId || r.texto;
  const i = renglon.corteId ? items.findIndex((r) => clave(r) === renglon.corteId) : -1;
  // Alcanza con que las reglas sepan resolverlo, aunque sea preguntando.
  const sirve = revisarPedido([renglon], deps.cortes || []).resto.length === 0;
  let nuevos = null;
  if (accion === 'quitar' && i >= 0 && items.length > 1) nuevos = items.filter((_, n) => n !== i);
  if (accion === 'cambiar' && i >= 0 && sirve) {
    nuevos = items.map((r, n) => (n === i ? { ...renglon, detalle: renglon.detalle || r.detalle } : r));
  }
  // Sumar un corte que ya estaba es ambiguo (¿en total o además?): lo confirma una persona.
  if (accion === 'agregar' && items.length > 0 && i < 0 && sirve) nuevos = [...items, renglon];
  if (!nuevos) return cambioAPersona(texto, pendiente?.renglones);
  return procesarPedido({ renglones: nuevos.map((r) => ({ match: 'exacto', ...r, seguridad: r.seguridad || 'segura' })) }, deps, reloj, completo);
};

const ejecutarOpcion = (opcion, deps, reloj, entrada) => {
  switch (opcion) {
    case 'pedido':
      return respuesta([TEXTOS.pedirPedido], 'pedido');
    case 'presupuesto':
      return respuesta([TEXTOS.pedirPresupuesto], 'presupuesto');
    case 'horarios':
      return respuesta([textoHorarios(deps.config || {})], 'menu');
    case 'precios': {
      // A un cliente identificado no se le da la lista general: sus precios los confirma una persona
      // hasta que Facturación tenga los precios de cada ficha.
      if (entrada.identificado && entrada.canal === 'whatsapp') return pasarAPersona(undefined, TEXTOS.preciosPersona, 'precios');
      const lista = listaDePrecios(deps.precios || [], deps.cortes || []);
      if (lista.length === 0) return respuesta([textoPrecios([])], 'menu');
      // `lista` la usa el chat de la página para mostrarla con buscador y filtros.
      return respuesta([textoPorGrupos(lista, deps.actualizado)], 'menu', {
        lista: { actualizado: deps.actualizado || '', items: lista },
      });
    }
    case 'promociones':
      return respuesta([textoPromociones(promocionesVigentes(deps.promociones || [], reloj.fecha))], 'menu');
    case 'estado':
      if (!entrada.identificado) return respuesta([TEXTOS.sinIdentificar], 'menu');
      if (deps.ultimosPedidos) return respuesta([textoUltimosPedidos(deps.ultimosPedidos)], 'menu');
      return respuesta([textoEstadoPedido(deps.ultimoPedido || null)], 'menu');
    case 'pago':
      return iniciarPago(entrada);
    case 'humano':
      return typeof deps.llm === 'function' ? respuesta([TEXTOS.contame], 'filtro') : pasarAPersona();
    default:
      return mostrarMenu();
  }
};

const pasarAPersona = (texto, aviso = TEXTOS.humano, motivo = 'pidio') => respuesta(
  [aviso], 'humano', { accion: { tipo: 'humano', motivo, ...(texto ? { texto } : {}) } }
);

// ── Pagos por transferencia: monto, comprobante y a "por confirmar". Nunca toca el saldo. ──

/** Primer paso: solo el teléfono principal de un cliente identificado puede informar un pago. */
const iniciarPago = (entrada) => {
  if (!entrada.identificado) return respuesta([TEXTOS.pagoSinIdentificar], 'menu');
  if (!entrada.titular) return respuesta([TEXTOS.pagoNoTitular], 'menu');
  return respuesta([TEXTOS.pedirMonto], 'pago_monto', { pendiente: { intentos: 0 } });
};

const CANCELAR_PAGO = /^(menu|cancelar|cancelo|volver|inicio|no|nada)$/;
const MAX_INTENTOS_PAGO = 3;

/** Los dos pasos del pago. `pago_monto` pide el importe; `pago_comprobante` espera la foto o el PDF. */
const pasoPago = (entrada, t, texto) => {
  const { estado } = entrada;
  const pendiente = entrada.pendiente || {};
  // Si algo cambió (otro teléfono, ficha sin identificar), se corta acá.
  if (!entrada.identificado || !entrada.titular) return mostrarMenu();
  if (!entrada.media && CANCELAR_PAGO.test(t)) return mostrarMenu(TEXTOS.pagoCancelado);

  if (estado === 'pago_monto') {
    const intentos = (pendiente.intentos || 0) + 1;
    const monto = entrada.media ? NaN : leerMonto(texto);
    if (!Number.isNaN(monto)) {
      return respuesta(
        [`Anotado: ${formatoMonto(monto)}.\nAhora mandame la foto o el PDF del comprobante de la transferencia. Para cancelar, escribí "menú".`],
        'pago_comprobante',
        { pendiente: { monto, intentos: 0 } }
      );
    }
    return intentos >= MAX_INTENTOS_PAGO
      ? mostrarMenu(TEXTOS.pagoErrorMonto)
      : respuesta([TEXTOS.montoInvalido], 'pago_monto', { pendiente: { intentos } });
  }

  // pago_comprobante
  const monto = Number(pendiente.monto);
  if (!(monto > 0)) return mostrarMenu();
  if (entrada.media === 'imagen') {
    if (!comprobanteValido(entrada.archivo)) {
      return respuesta([TEXTOS.comprobanteInvalido], 'pago_comprobante', { pendiente });
    }
    return respuesta(
      [`Recibimos tu comprobante por ${formatoMonto(monto)}. Queda por confirmar: lo revisamos y te avisamos. ¡Gracias!`],
      'menu',
      { accion: { tipo: 'pago', monto } }
    );
  }
  const intentos = (pendiente.intentos || 0) + 1;
  return intentos >= MAX_INTENTOS_PAGO
    ? mostrarMenu(TEXTOS.pagoCansado)
    : respuesta([TEXTOS.sinComprobante], 'pago_comprobante', { pendiente: { ...pendiente, intentos } });
};

/**
 * El presupuesto lo arma una persona. Los cortes que se reconocen van uno por renglón; si algo no se
 * reconoce (la zona, cada cuánto), además va el mensaje tal cual, para que no se pierda nada.
 */
const anotarPresupuesto = (texto, deps) => {
  const leidos = leerPedido(texto, deps).renglones;
  const cortes = leidos.filter((r) => r.corte);
  const renglones = cortes.map((r) => (r.cantidad > 0 ? lineaPedido(r) : r.corte));
  const todoLeido = cortes.length > 0 && cortes.length === leidos.length;
  const resto = todoLeido ? '' : renglones.length ? `Mensaje: ${texto}` : texto;
  return respuesta([TEXTOS.presupuestoAnotado], 'humano', {
    accion: { tipo: 'humano', motivo: 'presupuesto', renglones, texto: resto },
  });
};

/** Pide una persona con un pedido a medias: antes dice si está completo o lo descarta. */
const preguntarPorPedido = (renglones = [], intentos = 0) => respuesta(
  [`Antes de pasarte con una persona, resolvamos tu pedido:\n${renglones.join('\n')}\n\n${TEXTOS.resolverPedido}`],
  'resolver',
  { pendiente: { renglones, intentos } }
);

/** La respuesta a esa pregunta. De las dos formas queda anotado, para que la persona lo contacte. */
const resolverPendiente = (t, pendiente) => {
  const { renglones = [], intentos = 0 } = pendiente || {};
  if (!renglones.length) return mostrarMenu();
  const pedido = DESCARTAR.test(t) ? 'descartado' : COMPLETO.test(t) ? 'completo' : null;
  // Si no contesta, igual pasa a una persona: el pedido no se puede perder.
  if (!pedido && intentos < MAX_REPREGUNTAS) return preguntarPorPedido(renglones, intentos + 1);
  const texto = pedido === 'descartado' ? TEXTOS.pedidoDescartado
    : pedido === 'completo' ? TEXTOS.pedidoCompleto : TEXTOS.humano;
  return respuesta([texto], 'humano', {
    accion: { tipo: 'humano', motivo: 'pidio', renglones, pedido: pedido || 'sinResolver' },
  });
};

/** Lo que la IA puede usar para contestar: los datos cargados y las reglas de venta. Nada más. */
const datosDelNegocio = (deps, reloj) => [
  textoHorarios(deps.config || {}),
  textoPrecios(deps.precios || [], deps.actualizado || ''),
  textoPromociones(promocionesVigentes(deps.promociones || [], reloj.fecha)),
  `Cortes que se reconocen en un pedido: ${(deps.cortes || []).map((c) => c.nombre).join(', ') || 'sin cargar'}.`,
  `Retiro en el local: el mínimo es una pieza entera.`,
  `Envíos por mayor a un local: desde ${MINIMO_ENVIO_KG} kg; el día se coordina después de tomar el pedido.`,
  `Lo que más se vende es cerdo y embutidos. La carne vacuna y el pollo se venden solo por cantidad, desde ${minimoDe(deps.config)} kg.`,
  `Presupuestos para negocios: desde ${minimoDe(deps.config)} kg. El cliente escribe "presupuesto", deja sus datos y el frigorífico se comunica.`,
  'Si un producto no figura en los precios ni en los cortes, no se vende.',
  `Por mayor los cortes se venden por pieza.`,
  `Compras por menor con envío: se hacen en ${PEDIDOS_MINORISTAS}`,
].join('\n\n');

/** { respondible, respuesta, pedido } o null si no hay IA o falló: ante la duda no se inventa nada. */
const consultarIa = async (texto, deps, reloj) => {
  if (typeof deps.llm !== 'function') return null;
  const faq = (deps.faq || []).filter((f) => f.activa !== false && f.respuesta);
  try {
    const salida = await deps.llm({ texto, faq, datos: datosDelNegocio(deps, reloj) });
    const contesta = salida?.respondible === true && typeof salida.respuesta === 'string' && !!salida.respuesta.trim();
    return salida ? { respondible: contesta, respuesta: contesta ? salida.respuesta.trim() : '', pedido: salida.pedido || '' } : null;
  } catch {
    return null;
  }
};

const numerosDe = (texto) => String(texto).match(/\d+/g) || [];

/**
 * El pedido que la IA entendió, solo si se lee sin dudas y trae exactamente las cantidades que escribió
 * el cliente. Igual lo tiene que confirmar el cliente.
 */
const pedidoDeLaIa = (ia, texto, deps) => {
  if (!ia?.pedido) return null;
  // Las mismas cantidades, la misma cantidad de veces: ni inventadas ni perdidas.
  const mismas = (t) => numerosDe(t).sort().join(' ');
  if (mismas(ia.pedido) !== mismas(texto)) return null;
  const leido = leerPedido(ia.pedido, deps);
  const seguro = leido.tipo === 'pedido' && leido.renglones.length > 0
    && revisarPedido(leido.renglones, deps.cortes || []).resto.length === 0;
  return seguro ? leido : null;
};

/** La IA repregunta; null si ya repreguntó demasiadas veces. */
const seguirConversando = (texto, entrada, estado) => {
  const intentos = (entrada.pendiente?.intentos || 0) + 1;
  return intentos > MAX_REPREGUNTAS ? null : respuesta([texto], estado, { pendiente: { intentos } });
};

/** Un pedido con dudas: antes de pasarlo a una persona, la IA intenta aclararlo. */
const resolverPedido = async (interpretado, texto, deps, reloj, entrada) => {
  const seguro = interpretado.renglones.length > 0
    && revisarPedido(interpretado.renglones, deps.cortes || []).resto.length === 0;
  if (seguro) return procesarPedido(interpretado, deps, reloj);
  // Escrito de corrido y sin poder separarlo: se le pide una vez que use comas.
  if (interpretado.renglones.some((r) => r.sinSeparar) && !entrada.pendiente?.pidioComas) {
    const estado = entrada.estado === 'completar' ? 'completar' : 'pedido';
    const previo = estado === 'completar' ? entrada.pendiente : {};
    return respuesta([TEXTOS.usarComas], estado, { pendiente: { ...previo, pidioComas: true }, noEntendio: true });
  }
  const ia = await consultarIa(texto, deps, reloj);
  const delaIa = pedidoDeLaIa(ia, texto, deps);
  if (delaIa) return procesarPedido(delaIa, deps, reloj);
  return (ia?.respondible && seguirConversando(ia.respuesta, entrada, 'pedido')) || procesarPedido(interpretado, deps, reloj);
};

const sinTildes = (t) => normal(t).replace(/ de cerdo\b/g, '').trim();
const PREGUNTA_PRECIO = /\b(precios?|cuanto (?:sale|salen|esta|estan|cuesta|cuestan|vale|valen|es|son)|a cuanto)\b/;
// Palabras que acompañan la pregunta; lo que queda es el corte por el que preguntan.
const RELLENO_PRECIO = new Set(('a al che cuanto cuesta cuestan cual de decis decime del dia el en es esta estan hay hola hoy '
  + 'kg kilo kilos la las lo los me pasas pasame por precio precios que queria quiero saber sale salen son su tenes tienen '
  + 'un una vale valen x y buenas buen buenos dias tardes gracias favor porfa').split(' '));
const sinPlural = (t) => t.replace(/s\b/g, '');

/**
 * "precio de bondiola", "el pechito cuánto es", "pecho manta precio": contesta los precios cargados de ese
 * corte, o avisa que no está cargado. null si no pregunta por un corte.
 */
const precioDeCorte = (texto, deps) => {
  const t = sinTildes(texto);
  if (!PREGUNTA_PRECIO.test(t) || numerosDe(t).length > 1) return null;
  const pedido = t.split(/[\s/]+/).filter((p) => p && !RELLENO_PRECIO.has(p) && !/^\d/.test(p)).join(' ');
  if (!pedido || pedido.split(' ').length > 4) return null;
  const cargados = (deps.precios || [])
    .filter((p) => p.disponible !== false && Number(p.precioKg) > 0 && p.corte)
    .map((p) => ({ precio: p, nombre: sinPlural(sinTildes(p.corte)) }));
  // Si lo nombró de otra forma ("pechito"), se busca el precio con el nombre del catálogo ("Manta").
  const conocido = (deps.cortes || []).find((c) => [c.nombre, ...(c.alias || [])].some((n) => sinPlural(sinTildes(n)) === sinPlural(pedido)));
  const buscado = sinPlural(conocido ? sinTildes(conocido.nombre) : pedido);
  // La lista puede tener cargado cualquiera de sus nombres.
  const nombres = [buscado, ...(conocido?.alias || []).map((a) => sinPlural(sinTildes(a)))];
  let hallados = cargados.filter(({ nombre }) => nombres.includes(nombre));
  if (hallados.length === 0) hallados = cargados.filter(({ nombre }) => nombre.startsWith(`${buscado} `) || buscado.startsWith(`${nombre} `));
  // Dos nombres del mismo corte al mismo precio se muestran una sola vez.
  if (conocido) hallados = hallados.filter((h, i) => hallados.findIndex((o) => Number(o.precio.precioKg) === Number(h.precio.precioKg)) === i);
  // "pecho manta" es la "Manta" de la lista.
  if (hallados.length === 0) hallados = cargados.filter(({ nombre }) => ` ${buscado} `.includes(` ${nombre} `));
  if (hallados.length > 0) {
    return respuesta(
      [`${textoPrecios(hallados.map((h) => h.precio), deps.actualizado || '')}\n\nSi querés pedir, escribime la cantidad y el corte.`],
      'pedido'
    );
  }
  return conocido && cargados.length > 0
    ? respuesta([`No tengo cargado el precio de ${conocido.nombre}. Si querés que te lo confirme una persona, escribí "persona".`], 'menu')
    : null;
};

const pareceUnPedido = (texto, deps) => !/\?/.test(texto) && (/\d|\bpedi(do|r)\b/.test(normal(texto))
  || texto.split(/\s+/).some((p) => p.length > 3 && reconocerCorte(p, deps.cortes || [])?.match === 'exacto'));

/** Texto suelto: lo intenta resolver la IA; si no puede, pasa a una persona. */
const textoLibre = async (texto, deps, reloj, entrada, motivo = 'sinRespuesta') => {
  const ia = await consultarIa(texto, deps, reloj);
  const delaIa = pedidoDeLaIa(ia, texto, deps);
  if (delaIa) return procesarPedido(delaIa, deps, reloj);
  if (ia?.respondible) {
    // En la página el recordatorio del menú no molesta; en WhatsApp sería un mensaje más cada vez.
    return respuesta([ia.respuesta, ...(entrada.canal === 'whatsapp' ? [] : [TEXTOS.menuAbajo])], 'menu', { accion: { tipo: 'ia', texto } });
  }
  return respuesta([motivo === 'pidio' ? TEXTOS.humano : TEXTOS.sinDato], 'humano', {
    accion: { tipo: 'humano', motivo, texto },
    // Una pregunta clara que no está cargada va a una persona. Con números o cortes, era un pedido que no se entendió.
    ...(motivo !== 'pidio' && pareceUnPedido(texto, deps) ? { noEntendio: true } : {}),
  });
};

// ── Entrada principal ───────────────────────────────────────────────────────────────────

/**
 * entrada: { canal: 'web' | 'whatsapp', estado, pendiente, texto, media, ahora, identificado, conCuenta }
 *   identificado (cliente reconocido) o conCuenta (entró con su usuario): puede pedir una persona. Al resto lo atiende siempre el bot.
 * deps: { cortes, precios, actualizado, promociones, faq, config, ultimoPedido, programacion, llm }
 *   programacion: la de `pedidos_programacion` del cliente dueño del número, o nada si no se lo conoce.
 * Devuelve { respuestas: [texto], estado, pendiente, accion } con accion = null o
 *   { tipo: 'crearPedido' | 'revisar' | 'humano' | 'baja' | 'ia', ... }.
 *   `noEntendio: true` avisa que era un pedido y no se pudo leer: WhatsApp lo usa para ayudar (ayudaWhatsApp.js).
 */
export const responder = (entrada, deps = {}) => (
  entrada.identificado || entrada.conCuenta || deps.programacion ? conversar(entrada, deps) : atenderNuevo(entrada, deps)
);

const conversar = async (entrada, deps) => {
  const estado = entrada.estado || 'menu';
  const texto = String(entrada.texto ?? '').trim().slice(0, MAX_TEXTO);
  const reloj = ahoraAR(entrada.ahora || new Date());
  const t = normal(texto);
  const menuPedido = SALUDO.test(t);

  if (estado === 'pago_monto' || estado === 'pago_comprobante') return pasoPago(entrada, t, texto);

  if (entrada.media === 'audio' || entrada.media === 'imagen') {
    // Con una persona atendiendo en WhatsApp, tampoco se contestan audios ni fotos.
    if (estado === 'humano' && entrada.canal !== 'web') return respuesta([], 'humano');
    return respuesta([TEXTOS.audio], estado, { pendiente: entrada.pendiente || null });
  }
  if (!texto) return mostrarMenu();
  if (esBaja(texto)) return respuesta([TEXTOS.baja], 'menu', { accion: { tipo: 'baja' } });

  // En WhatsApp un "bueno" o un "gracias" no se contesta: cada mensaje cuenta. Si el bot acababa de preguntar
  // algo (`preguntaAbierta`), un "dale" puede ser la respuesta y se lee como siempre; un "gracias", no.
  if (entrada.canal === 'whatsapp' && ['menu', 'pedido', 'filtro'].includes(estado) && esCortesia(texto)
    && !(entrada.preguntaAbierta && !/\bgracias\b/.test(t))) {
    return respuesta([], estado, { pendiente: entrada.pendiente || null });
  }

  // "te transferí", "quiero informar un pago": solo con el menú o una frase corta y clara.
  if (entrada.identificado && ['menu', 'pedido', 'filtro'].includes(estado) && PAGO.test(t)
    && t.split(' ').length <= MAX_PALABRAS_CLAVE + 2) {
    return iniciarPago(entrada);
  }

  // Una pregunta de precio se contesta esté donde esté la conversación, sin perder lo que había a medias.
  // En WhatsApp no interrumpe a la persona que está atendiendo.
  if (estado !== 'humano' || entrada.canal === 'web') {
    const precio = precioDeCorte(texto, deps);
    if (precio) {
      return ['completar', 'entrega', 'direccion', 'confirmando'].includes(estado)
        ? { ...precio, estado, pendiente: entrada.pendiente || null }
        : precio;
    }
  }

  // En la página, un pedido por menor se contesta aunque antes haya pedido una persona. En WhatsApp no:
  // ahí la persona está atendiendo en el mismo chat.
  if (estado === 'humano' && entrada.canal === 'web' && esPedidoMinorista(texto)) {
    return mandarAMinorista(TEXTOS.esMinorista);
  }

  // Con una persona atendiendo, el bot se calla en WhatsApp; el cliente lo recupera escribiendo "menú".
  // En el chat de la página se puede volver con cualquier saludo.
  if (estado === 'humano') {
    if (entrada.canal === 'web') {
      return menuPedido
        ? mostrarMenu()
        : respuesta([TEXTOS.esperandoPersona], 'humano');
    }
    return t === 'menu' ? mostrarMenu() : respuesta([], 'humano');
  }

  if (estado === 'resolver') return resolverPendiente(t, entrada.pendiente);

  // "Estoy completo" sin un pedido a medias: no se anota nada. Un cliente fijo también puede decir "no, gracias".
  if (['menu', 'pedido', 'filtro'].includes(estado)
    && (ESTOY_COMPLETO.test(t) || (deps.programacion && esSinPedido(texto)))) {
    return respuesta(['Listo, esta vez no anoto nada. ¡Gracias!'], 'menu', { accion: { tipo: 'sinPedido' } });
  }

  if (POR_MENOR.test(t)) return mandarAMinorista();
  // Primer paso de todo pedido nuevo, antes de la IA y de pedir datos: ¿es por menor o por mayor?
  if (['menu', 'pedido', 'filtro', 'presupuesto'].includes(estado) && esPedidoMinorista(texto)) {
    return mandarAMinorista(TEXTOS.esMinorista);
  }

  if (estado === 'presupuesto') {
    if (menuPedido) return mostrarMenu();
    if (PIDE_PERSONA.test(t)) return pasarAPersona();
    if (NO.test(t) || esSinPedido(texto)) return mostrarMenu();
    return anotarPresupuesto(texto, deps);
  }

  // Con cantidades ya contó lo que necesita; si no, se le pregunta.
  if (['menu', 'pedido', 'filtro'].includes(estado) && PRESUPUESTO.test(t)) {
    return /\d/.test(t) ? anotarPresupuesto(texto, deps) : ejecutarOpcion('presupuesto', deps, reloj, entrada);
  }

  if (estado === 'filtro') {
    if (menuPedido) return mostrarMenu();
    if (PIDE_PERSONA.test(t)) return pasarAPersona();
    const interpretado = leerPedido(texto, deps);
    if (interpretado.tipo === 'pedido') return resolverPedido(interpretado, texto, deps, reloj, entrada);
    return textoLibre(texto, deps, reloj, entrada, 'pidio');
  }

  if (estado === 'aclarar') {
    if (menuPedido) return mostrarMenu();
    if (/\b(persona|humano)\b/.test(t)) {
      const { items = [], dudas = [] } = entrada.pendiente || {};
      return preguntarPorPedido([...items.map(lineaPedido), ...dudas.map((d) => d.renglon.texto)]);
    }
    return resolverAclaracion(texto, entrada, deps, reloj);
  }

  // "morcilla" o "quiero chorizo": se pregunta el tipo y cuántos ganchos.
  if (['menu', 'pedido', 'filtro'].includes(estado)) {
    const suelto = pedidoSinCantidad(texto);
    if (suelto) return procesarPedido({ renglones: [suelto] }, deps, reloj);
  }

  if (estado === 'completar') {
    const p = entrada.pendiente;
    if (!p?.items?.length || menuPedido) return mostrarMenu();
    const anotados = p.items.map((r) => ({ ...r, seguridad: 'segura' }));
    if (COMPLETO.test(t)) return procesarPedido({ renglones: anotados }, deps, reloj, true);
    if (FALTA.test(t)) return respuesta(['Dale, escribime qué agregás.'], 'completar', { pendiente: p });
    if (PIDE_PERSONA.test(t)) return preguntarPorPedido(p.renglones);
    if (esSinPedido(texto)) return respuesta([TEXTOS.sinPedido], 'menu');
    const cambio = leerCambio(texto, deps);
    if (cambio) return aplicarCambio(cambio, p, texto, deps, reloj, false);
    const mas = leerPedido(texto, deps);
    if (mas.tipo === 'pedido') {
      // Lo nuevo se suma a lo que ya estaba.
      return resolverPedido({ ...mas, renglones: [...anotados, ...mas.renglones] }, texto, deps, reloj, entrada);
    }
    return respuesta(['Respondé 1 si está completo o escribime qué agregás.'], 'completar', { pendiente: p });
  }

  if (estado === 'entrega') {
    const p = entrada.pendiente;
    if (!p?.renglones?.length || menuPedido) return mostrarMenu();
    if (RETIRO.test(t)) {
      const faltan = menosDeUnaPieza(p.items || []);
      return faltan.length ? pedirPiezaEntera(faltan) : pedirConfirmacion(p, 'retiro', fechaDelPedido(reloj), reloj);
    }
    if (ENVIO.test(t)) {
      return noLlegaAlMinimo(p.kg) ? pasarAMinorista(p.kg) : pedirDireccion(p);
    }
    if (PIDE_PERSONA.test(t)) return preguntarPorPedido(p.renglones);
    if (esSinPedido(texto)) return respuesta([TEXTOS.sinPedido], 'menu');
    const nuevo = leerPedido(texto, deps);
    if (nuevo.tipo === 'pedido') return procesarPedido(nuevo, deps, reloj);
    return respuesta([TEXTOS.repetirEntrega], 'entrega', { pendiente: p });
  }

  if (estado === 'direccion') {
    const p = entrada.pendiente;
    if (!p?.renglones?.length || menuPedido) return mostrarMenu();
    if (PIDE_PERSONA.test(t)) return preguntarPorPedido(p.renglones);
    if (esSinPedido(texto)) return respuesta([TEXTOS.sinPedido], 'menu');
    if (!esDireccion(texto)) return respuesta([TEXTOS.repetirDireccion], 'direccion', { pendiente: p });
    return pasarEnvioConDireccion(p, texto.replace(/\s+/g, ' ').trim(), deps.zonas);
  }

  if (estado === 'confirmando') {
    if (SI.test(t)) {
      const p = entrada.pendiente;
      if (!p?.renglones?.length) return mostrarMenu();
      // Si tardó en confirmar y se pasó el horario de corte, se vuelve a preguntar con el día nuevo.
      const vigente = p.entrega === 'envio' ? fechaDeEnvio(reloj, deps.programacion)
        : p.entrega === 'retiro' ? fechaDelPedido(reloj) : null;
      if (vigente && vigente > p.fecha) {
        return pedirConfirmacion(p, p.entrega, vigente, reloj, 'Cambió el día de tu pedido.\n\n');
      }
      const cuando = etiquetaDia(p.fecha, reloj.fecha);
      return respuesta(
        [`Listo, tu pedido quedó anotado para ${cuando}. ¡Gracias!`],
        'menu',
        { accion: { tipo: 'crearPedido', renglones: p.renglones, fecha: p.fecha, entrega: p.entrega || null } }
      );
    }
    if (NO.test(t)) return respuesta([TEXTOS.pedirPedido], 'pedido');
    if (menuPedido) return mostrarMenu();
    if (PIDE_PERSONA.test(t)) return preguntarPorPedido(entrada.pendiente?.renglones);
    const cambio = leerCambio(texto, deps);
    if (cambio) return aplicarCambio(cambio, entrada.pendiente, texto, deps, reloj);
    const nuevo = leerPedido(texto, deps);
    if (nuevo.tipo === 'pedido') return procesarPedido(nuevo, deps, reloj);
    return respuesta(['Respondé 1 si está bien o 2 para corregir.'], 'confirmando', { pendiente: entrada.pendiente });
  }

  if (estado === 'pedido') {
    if (menuPedido) return mostrarMenu();
    if (esSinPedido(texto)) return respuesta([TEXTOS.sinPedido], 'menu');
    if (t === '7') return ejecutarOpcion('humano', deps, reloj, entrada);
    const interpretado = leerPedido(texto, deps);
    if (interpretado.tipo === 'pedido') return resolverPedido(interpretado, texto, deps, reloj, entrada);
    if (PIDE_PERSONA.test(t)) return pasarAPersona();
    const ia = await consultarIa(texto, deps, reloj);
    const delaIa = pedidoDeLaIa(ia, texto, deps);
    if (delaIa) return procesarPedido(delaIa, deps, reloj);
    if (ia?.respondible) return seguirConversando(ia.respuesta, entrada, 'pedido') || { ...pasarAPersona(texto), noEntendio: true };
    return respuesta([TEXTOS.noEntendi], 'pedido', { noEntendio: true });
  }

  // estado 'menu'
  if (menuPedido) return mostrarMenu();
  if (SOLO_NUMERO.test(texto)) {
    if (texto.match(/\d/)[0] === '8') {
      return entrada.identificado ? iniciarPago(entrada) : mostrarMenu('Esa opción no existe.');
    }
    const opcion = opcionDeMenu(texto);
    return opcion ? ejecutarOpcion(opcion, deps, reloj, entrada) : mostrarMenu('Esa opción no existe.');
  }
  // Un cambio sin pedido a la vista ("pechito no", "que sean 7 bondiolas") se refiere a uno anterior.
  const cambio = leerCambio(texto, deps);
  if (cambio?.renglon.corteId) return cambioAPersona(texto);
  const interpretado = leerPedido(texto, deps);
  if (interpretado.tipo === 'pedido') return resolverPedido(interpretado, texto, deps, reloj, entrada);
  if (PIDE_PERSONA.test(t)) return ejecutarOpcion('humano', deps, reloj, entrada);
  const opcion = t.split(' ').length <= MAX_PALABRAS_CLAVE ? opcionDeMenu(texto) : null;
  if (opcion) return ejecutarOpcion(opcion, deps, reloj, entrada);
  return textoLibre(texto, deps, reloj, entrada);
};

// ── Quien todavía no es cliente ─────────────────────────────────────────────────────────
// Misma conversación, con otra política (compradores.js): nunca se lo deja esperando a una persona.

const CON_PEDIDO = ['completar', 'aclarar', 'entrega', 'direccion', 'confirmando'];
const HORAS_PARA_DATOS = 24; // pasado ese tiempo, lo que escriba ya es otra consulta

/** Los textos que nombran a una persona, con lo que se dice en su lugar. */
const CAMBIOS_DE_TEXTO = () => [
  [textoMenu(), textoMenu({ cliente: false })],
  ...['audio', 'humano', 'contame', 'sinDato', 'repetirEntrega', 'sinIdentificar', 'pedirPresupuesto', 'presupuestoAnotado', 'pedidoCompleto', 'pedidoDescartado']
    .map((k) => [TEXTOS[k], TEXTOS_NUEVOS[k]]),
  ['Una persona te confirma', 'Nos vamos a comunicar con vos para confirmarte'],
  ['Si querés que te lo confirme una persona, escribí "persona".', TEXTOS_NUEVOS.invitacion],
];

const categoriaDe = (r, deps) => (deps.cortes || []).find((c) => c.id === r.corteId || c.nombre === r.corte)?.categoria;
const esDeCantidad = (r, deps) => esVacunoOPollo(r.corte || r.texto, categoriaDe(r, deps));

/** Pide presupuesto: si junta los kilos se anota para contactarlo; si no dijo cuántos, se le pregunta una vez. */
const presupuestar = (texto, entrada, deps, ahora) => {
  const previo = (entrada.estado === 'presupuesto' && entrada.pendiente) || {};
  const todo = [previo.texto, texto].filter(Boolean).join('\n');
  const cortes = leerPedido(todo, deps).renglones.filter((r) => r.corte);
  const kilos = kilosDelTexto(todo, cortes);
  const minimo = minimoDe(deps.config);
  if (kilos === null && !previo.pidioKilos) {
    return respuesta([TEXTOS_NUEVOS.pedirKilos], 'presupuesto', { pendiente: { texto: todo, pidioKilos: true } });
  }
  if (kilos !== null && kilos < minimo) {
    const soloCantidad = cortes.length > 0 && cortes.every((r) => esDeCantidad(r, deps));
    return respuesta([soloCantidad ? textoVacunoYPollo(minimo) : textoCompraChica(minimo)], 'pedido');
  }
  const { accion } = anotarPresupuesto(todo, deps);
  const conCantidad = { ...accion, renglones: [...(kilos ? [`Cantidad: unos ${fmtKg(kilos)} kg`] : []), ...accion.renglones] };
  // Si lo pidió de una, sin que se le preguntaran los datos, se los pide después de anotarlo: así no se pierde.
  return entrada.estado === 'presupuesto'
    ? respuesta([TEXTOS_NUEVOS.presupuestoAnotado], 'menu', { accion: conCantidad })
    : respuesta([`${TEXTOS_NUEVOS.presupuestoAnotado}\n\n${entrada.canal === 'whatsapp' ? TEXTOS_NUEVOS.pedirDatos : TEXTOS_NUEVOS.pedirNegocio}`], 'datos', {
      accion: conCantidad, pendiente: { desde: ahora.toISOString() },
    });
};

/** Separa la carne vacuna y el pollo que no juntan los kilos (`chicos`) de lo demás. */
const separarDeCantidad = (leido, deps) => {
  const renglones = leido.tipo === 'pedido' ? leido.renglones : [];
  const deCantidad = renglones.filter((r) => esDeCantidad(r, deps));
  const chicos = kilosDeRenglones(deCantidad) < minimoDe(deps.config) ? deCantidad : [];
  return { chicos, resto: renglones.filter((r) => !chicos.includes(r)) };
};

/** Avisa que eso se vende por cantidad y sigue con el resto del pedido. */
const avisarDeCantidad = (resto, deps, reloj) => {
  const aviso = textoVacunoYPollo(minimoDe(deps.config));
  if (resto.length === 0) return respuesta([`${aviso}\n\nSi querés, escribime qué necesitás de eso.`], 'pedido');
  const sigue = procesarPedido({ renglones: resto }, deps, reloj);
  return { ...sigue, respuestas: [`${aviso}\n\n${sigue.respuestas[0]}`, ...sigue.respuestas.slice(1)] };
};

/** Con el pedido a medias quiere sumar solo eso: lo anotado queda como estaba. */
const agregadoDeCantidad = (texto, entrada, deps) => {
  const { chicos, resto } = separarDeCantidad(leerPedido(texto.replace(/^\s*y\s+/i, ''), deps), deps);
  return chicos.length > 0 && resto.length === 0
    ? respuesta([`${textoVacunoYPollo(minimoDe(deps.config))}\n\nRespondé 1 si tu pedido está completo o escribime qué agregás.`], 'completar', { pendiente: entrada.pendiente })
    : null;
};

/** "me pasás con un vendedor?", "necesito que me atienda alguien". */
const BUSCA_PERSONA = /\b(habl\w*|comunic\w*|contact\w*|pasa(me|r|s)?|atiend\w*)\b.*\b(persona|alguien|humano|vendedor|encargado|asesor|dueno)\b|\b(telefono|numero|celular) (de|del|para|donde)\b.*\b(persona|local|negocio|frigorifico|vendedor|encargado|dueno|llamar(los|te)?|llamo)\b/;

/** Lo que al que no es cliente se le contesta distinto. null si sigue la conversación de siempre. */
const respuestaPropia = (texto, entrada, deps, ahora) => {
  const estado = entrada.estado || 'menu';
  const t = normal(texto);
  if (!texto || estado === 'humano' || esBaja(texto)) return null;

  if (CON_PEDIDO.includes(estado)) {
    return PIDE_PERSONA.test(t) || (estado === 'aclarar' && /\b(persona|humano)\b/.test(t))
      ? respuesta([TEXTOS_NUEVOS.humanoConPedido], estado, { pendiente: entrada.pendiente || null })
      : estado === 'completar' ? agregadoDeCantidad(texto, entrada, deps) : null;
  }
  if (PIDE_PERSONA.test(t) && !(t === '7' && ['menu', 'pedido', 'datos'].includes(estado))) return respuesta([TEXTOS_NUEVOS.humano], 'menu');
  if (SALUDO.test(t) || SOLO_NUMERO.test(texto)) return null;
  if (BUSCA_PERSONA.test(t) && !/\d/.test(t)) return respuesta([TEXTOS_NUEVOS.humano], 'menu');
  if (esReclamo(texto)) {
    return respuesta([TEXTOS_NUEVOS.reclamo], 'menu', { accion: { tipo: 'humano', motivo: 'reclamo', texto } });
  }

  const leido = leerPedido(texto, deps);
  const cortes = leido.renglones.filter((r) => r.corte);
  const kilos = kilosDelTexto(texto, cortes);
  const pregunta = /\?/.test(texto) || PREGUNTA_PRECIO.test(t);

  if (estado === 'datos') {
    const vigente = ahora.getTime() - new Date(entrada.pendiente?.desde || 0).getTime() < HORAS_PARA_DATOS * 3600_000;
    if (!vigente) return null;
    if (esCortesia(texto)) return entrada.canal === 'whatsapp' ? respuesta([], 'datos', { pendiente: entrada.pendiente }) : respuesta([TEXTOS_NUEVOS.sinMasDatos], 'menu');
    if (NO.test(t) || esSinPedido(texto)) return respuesta([TEXTOS_NUEVOS.sinMasDatos], 'menu');
    const otraCosa = pregunta || cortes.length > 0 || (t.split(' ').length <= MAX_PALABRAS_CLAVE && opcionDeMenu(texto));
    return otraCosa ? null : respuesta([TEXTOS_NUEVOS.datosAnotados], 'menu', {
      accion: { tipo: 'humano', motivo: 'presupuesto', completa: true, texto: `Sus datos: ${texto}` },
    });
  }

  // Por menor tiene su propia respuesta, igual que siempre.
  if (POR_MENOR.test(t) || esPedidoMinorista(texto)) return null;
  if (estado === 'presupuesto') {
    if (NO.test(t) || esSinPedido(texto) || esCortesia(texto)) return null;
    return pregunta && kilos === null ? null : presupuestar(texto, entrada, deps, ahora);
  }
  if (PRESUPUESTO.test(t)) return kilos === null ? null : presupuestar(texto, entrada, deps, ahora);
  if (kilos >= minimoDe(deps.config) && consultaCompra(texto)) {
    const salida = presupuestar(texto, entrada, deps, ahora);
    const precio = precioDeCorte(texto, deps)?.respuestas[0].split('\n\nSi querés pedir')[0];
    return precio && !/No tengo cargado/.test(precio) ? { ...salida, respuestas: [`${precio}\n\n${salida.respuestas[0]}`] } : salida;
  }
  const { chicos, resto } = separarDeCantidad(leido, deps);
  if (chicos.length > 0 && !pregunta) return avisarDeCantidad(resto, deps, ahoraAR(ahora));
  if (compraParaNegocio(texto) && !pregunta && leido.tipo !== 'pedido') return respuesta([TEXTOS_NUEVOS.pedirPresupuesto], 'presupuesto');
  return null;
};

/** La salida de siempre, sin nada que lo deje esperando a una persona. */
const sinPersona = (salida, entrada, deps) => {
  const texto = String(entrada.texto ?? '').trim();
  const cambiar = (r) => CAMBIOS_DE_TEXTO().reduce((a, [de, por]) => a.replaceAll(de, por), r);
  const nueva = { ...salida, respuestas: salida.respuestas.map(cambiar) };

  // Preguntó el precio de algo vacuno o pollo: se le dice y se aclara que es por cantidad.
  if (nueva.respuestas[0]?.includes('Si querés pedir, escribime') && !entrada.pendiente
    && texto.split(/\s+/).some((p) => esVacunoOPollo(p))) {
    nueva.respuestas = [nueva.respuestas[0].replace(/Si querés pedir, escribime.*$/, textoVacunoYPollo(minimoDe(deps.config)))];
  }
  if (nueva.accion?.tipo === 'ia' && compraParaNegocio(texto) && !/presupuesto/i.test(nueva.respuestas[0])) {
    nueva.respuestas = [`${nueva.respuestas[0]}\n\n${TEXTOS_NUEVOS.invitacion}`, ...nueva.respuestas.slice(1)];
  }
  if (nueva.estado !== 'humano' || entrada.estado === 'humano') return nueva;

  const { motivo, renglones } = nueva.accion || {};
  // Hay algo para revisar (un envío, un cambio): se anota igual y el bot sigue contestando.
  if (!['pidio', 'sinRespuesta'].includes(motivo) || renglones?.length) return { ...nueva, estado: 'menu' };
  if (nueva.noEntendio) return respuesta([TEXTOS.noEntendi], 'pedido', { noEntendio: true });
  if (!nueva.accion.texto) return respuesta([TEXTOS_NUEVOS.contame], 'menu');
  // No sabe contestar: lo dice y termina ahí. No se le avisa a nadie.
  const conPagina = entrada.canal === 'whatsapp' && deps.config?.enlaceChat !== false;
  return respuesta([`${TEXTOS_NUEVOS.sinDato}${conPagina ? `\n\n${TEXTOS_NUEVOS.enLaPagina}` : ''}`], 'menu');
};

const atenderNuevo = async (original, deps) => {
  const ahora = original.ahora || new Date();
  // En la página nadie contesta en el mismo chat: si había quedado esperando, el bot sigue.
  const entrada = original.estado === 'humano' && original.canal === 'web' ? { ...original, estado: 'menu', pendiente: null } : original;
  const texto = String(entrada.texto ?? '').trim().slice(0, MAX_TEXTO);
  const propia = entrada.media ? null : respuestaPropia(texto, entrada, deps, ahora);
  if (propia) return propia;
  const deDatos = entrada.estado === 'datos' || (entrada.estado === 'presupuesto' && /\?/.test(texto));
  const base = deDatos ? { ...entrada, estado: 'menu', pendiente: null } : entrada;
  return sinPersona(await conversar(base, deps), base, deps);
};
