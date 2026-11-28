// Cerebro del bot: dado lo que escribió el cliente y el estado de la conversación, decide qué contestar.
// No toca Firebase ni Gemini: todo lo que necesita entra por `deps`, así se prueba entero con datos falsos.
// Sirve igual para el chat de la página (prueba) y para WhatsApp. Diseño: README-PEDIDOS-BACKEND.md.
import { esBaja, esSinPedido, interpretarCambio, interpretarRespuesta } from './compartido/interpretarRespuesta.js';
import {
  opcionDeMenu, promocionesVigentes, textoEstadoPedido, textoHorarios, textoMenu, textoPrecios, textoPromociones,
} from './compartido/pedidosBot.js';
import { DIAS, diaSemana, enviosDe, proximosEnvios, sumarDias } from './compartido/whatsapp.js';
import { menosDeUnaPieza, pesoEstimado } from './pesos.js';

export const ZONA = 'America/Argentina/Buenos_Aires';
const APERTURA = 4 * 60; // 4:00
const CIERRE = 12 * 60; // 12:00
const CORTE_ENVIO = 5 * 60; // el pedido para envío entra hasta las 5:00 del día de reparto
const MINIMO_MAYORISTA_KG = 30; // venta por mayor: desde 30 kg y por pieza
const PEDIDOS_MINORISTAS = 'https://rosita-lista.web.app/';

export const TEXTOS = {
  audio: 'Por ahora no puedo escuchar audios ni ver imágenes. Escribime el pedido, o elegí la opción 6 para hablar con una persona.',
  pedirPedido: 'Escribime los cortes y la cantidad, por ejemplo: 8 carré, 6 pechitos, 5 kg churrasquito.',
  noEntendi: 'No te entendí. Escribime los cortes y la cantidad, por ejemplo: 8 carré, 6 pechitos, 5 kg churrasquito. O escribí "menú" para ver las opciones.',
  sinPedido: 'Listo, hoy no anoto nada. Cuando quieras hacer un pedido, escribime.',
  revisar: 'Anoté tu mensaje, pero hay algo que quiero confirmar con una persona. Te escribimos enseguida.',
  humano: 'Listo, ya aviso para que te atienda una persona. Te van a escribir a la brevedad.',
  esperandoPersona: 'Ya avisamos para que te atienda una persona; en este chat no te van a contestar. Escribinos por WhatsApp: https://wa.me/5491173508899\nPara seguir con el asistente, escribí "menú".',
  sinDato: 'Ese dato no lo tengo cargado. Te paso con una persona que te lo confirma.',
  elegirEntrega: '¿Lo retirás o te lo enviamos?\n1. Lo retiro en el local\n2. Envío',
  repetirEntrega: 'Respondé 1 para retirarlo en el local o 2 para envío. Para hablar con una persona, 6.',
  envioPersona: 'Para el envío, una persona se va a poner en contacto con vos.',
  minorista: 'Para compras por menor, hacé tu pedido acá: https://rosita-lista.web.app/',
  baja: 'Listo, no te mandamos más mensajes automáticos. Si querés volver a recibirlos, escribinos.',
  sinIdentificar: 'Para consultar un pedido necesito saber quién sos y todavía no te tengo identificado. Elegí la opción 6 y una persona te ayuda.',
  menuAbajo: 'Si querés ver las opciones, escribí "menú".',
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
const SI = /^(1|si|sip|ok|dale|listo|correcto|confirmo|esta bien|joya)$/;
const NO = /^(2|no|nop|corregir|cambiar|mal)$/;
const SOLO_NUMERO = /^\s*(opcion\s*)?\d\s*[.)]?\s*$/i;
// Respuestas a "¿lo retirás o te lo enviamos?". Ancladas: una pregunta sobre envíos no cuenta como elección.
const RETIRO = /^(1|retiro|lo retiro|retirar|lo voy a retirar|paso a buscar(lo)?|lo paso a buscar|lo busco|en el local)$/;
const ENVIO = /^(2|envio|con envio|por envio|enviar|enviamelo|envienmelo|mandamelo|mandenmelo|a domicilio|que me lo manden)$/;

// El cliente deja claro que compra por menor.
const POR_MENOR = /\b(por menor|minorista|para mi casa|para consumo (propio|personal)|soy (un )?particular|medio kilo|medio kg|cuarto kilo|cuarto de kilo|\d+ ?(g|gr|grs|gramos) de)\b/;

const NOMBRE_UNIDAD = { caja: ['caja', 'cajas'], cajon: ['cajón', 'cajones'], gancho: ['gancho', 'ganchos'] };

/** "8 Carre", "5 kg Churrasquito", "2 cajas Bondiola (chicas)": igual para el cliente y para la página Hoy. */
const lineaPedido = (r) => {
  const unidad = r.unidad === 'kg' ? 'kg ' : NOMBRE_UNIDAD[r.unidad] ? `${NOMBRE_UNIDAD[r.unidad][r.cantidad === 1 ? 0 : 1]} ` : '';
  return `${fmtKg(r.cantidad)} ${unidad}${r.corte || r.texto}${r.detalle ? ` (${r.detalle})` : ''}`;
};

/** El mínimo mayorista de los envíos solo se controla si se puede calcular el peso de todo el pedido. */
const noLlegaAlMinimo = (kg) => typeof kg === 'number' && kg < MINIMO_MAYORISTA_KG;

const respuesta = (respuestas, estado, extra = {}) => ({ respuestas, estado, pendiente: null, accion: null, ...extra });

// ── Piezas del flujo ────────────────────────────────────────────────────────────────────

const mostrarMenu = (aviso) => respuesta([...(aviso ? [aviso] : []), textoMenu()], 'menu');

/** Compra por menor: se la manda a la página minorista. No se anota nada en Hoy. */
const mandarAMinorista = (texto = TEXTOS.minorista) => respuesta([texto], 'menu', { accion: { tipo: 'minorista' } });

/** Menos del mínimo mayorista. */
const pasarAMinorista = (kg) => mandarAMinorista(
  `Los envíos por mayor son desde ${MINIMO_MAYORISTA_KG} kg, y tu pedido suma unos ${fmtKg(kg)} kg.\nPara envíos por menor, hacé tu pedido acá: ${PEDIDOS_MINORISTAS}`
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

/** Pide la confirmación del pedido ya completo (renglones, forma de entrega y día). */
const pedirConfirmacion = (pendiente, entrega, fecha, reloj, aviso = '') => {
  const cuando = etiquetaDia(fecha, reloj.fecha);
  let detalle;
  if (entrega === 'envio') {
    detalle = `Envío para ${cuando}. Si necesitás otro día, escribí 6.`;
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

/**
 * Un pedido por texto. Si hay dudas lo deja para una persona. Si el cliente tiene días de envío asignados
 * se anota para el próximo; si no, se le pregunta si lo retira o quiere envío.
 */
const procesarPedido = (interpretado, deps, reloj) => {
  const renglones = interpretado.renglones;
  const todoSeguro = renglones.length > 0 && renglones.every((r) => r.seguridad === 'segura');
  if (!todoSeguro) {
    return respuesta([TEXTOS.revisar], 'menu', { accion: { tipo: 'revisar', renglones } });
  }
  const lineas = renglones.map(lineaPedido).join('\n');
  const kg = pesoEstimado(renglones);
  // `items` queda guardado para poder aplicar cambios ("que sean 7 bondiolas") antes de confirmar.
  const items = renglones.map(({ texto, cantidad, unidad, detalle, corte, corteId }) => ({ texto, cantidad, unidad, detalle, corte, corteId }));
  const pendiente = { renglones: renglones.map(lineaPedido), lineas, kg, items };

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
  [TEXTOS.revisar], 'humano', { accion: { tipo: 'humano', motivo: 'cambio', texto, renglones } }
);

/** Aplica "que sean…", "y…" o "… no" al pedido que falta confirmar y vuelve a procesarlo. */
const aplicarCambio = (cambio, pendiente, texto, deps, reloj) => {
  const items = pendiente?.items || [];
  const { accion, renglon } = cambio;
  const clave = (r) => r.corteId || r.texto;
  const i = renglon.corteId ? items.findIndex((r) => clave(r) === renglon.corteId) : -1;
  let nuevos = null;
  if (accion === 'quitar' && i >= 0 && items.length > 1) nuevos = items.filter((_, n) => n !== i);
  if (accion === 'cambiar' && i >= 0 && renglon.seguridad === 'segura') {
    nuevos = items.map((r, n) => (n === i ? { ...renglon, detalle: renglon.detalle || r.detalle } : r));
  }
  // Sumar un corte que ya estaba es ambiguo (¿en total o además?): lo confirma una persona.
  if (accion === 'agregar' && items.length > 0 && i < 0 && renglon.seguridad === 'segura') nuevos = [...items, renglon];
  if (!nuevos) return cambioAPersona(texto, pendiente?.renglones);
  return procesarPedido({ renglones: nuevos.map((r) => ({ ...r, seguridad: 'segura' })) }, deps, reloj);
};

const ejecutarOpcion = (opcion, deps, reloj, entrada) => {
  switch (opcion) {
    case 'pedido':
      return respuesta([TEXTOS.pedirPedido], 'pedido');
    case 'horarios':
      return respuesta([textoHorarios(deps.config || {})], 'menu');
    case 'precios':
      return respuesta([textoPrecios(deps.precios || [], deps.actualizado || '')], 'menu');
    case 'promociones':
      return respuesta([textoPromociones(promocionesVigentes(deps.promociones || [], reloj.fecha))], 'menu');
    case 'estado':
      if (!entrada.identificado) return respuesta([TEXTOS.sinIdentificar], 'menu');
      return respuesta([textoEstadoPedido(deps.ultimoPedido || null)], 'menu');
    case 'humano':
      return respuesta([TEXTOS.humano], 'humano', { accion: { tipo: 'humano', motivo: 'pidio' } });
    default:
      return mostrarMenu();
  }
};

/** Texto suelto: contesta la IA solo con las preguntas frecuentes; si no sabe, pasa a una persona. */
const textoLibre = async (texto, deps) => {
  const faq = (deps.faq || []).filter((f) => f.activa !== false && f.respuesta);
  if (faq.length === 0 || typeof deps.llm !== 'function') {
    return respuesta([TEXTOS.sinDato], 'humano', { accion: { tipo: 'humano', motivo: 'sinRespuesta', texto } });
  }
  let salida = null;
  try {
    salida = await deps.llm({ texto, faq });
  } catch {
    salida = null; // si la IA falla, no se inventa nada: pasa a una persona
  }
  if (salida?.respondible === true && typeof salida.respuesta === 'string' && salida.respuesta.trim()) {
    return respuesta([salida.respuesta.trim(), TEXTOS.menuAbajo], 'menu', { accion: { tipo: 'ia', texto } });
  }
  return respuesta([TEXTOS.sinDato], 'humano', { accion: { tipo: 'humano', motivo: 'sinRespuesta', texto } });
};

// ── Entrada principal ───────────────────────────────────────────────────────────────────

/**
 * entrada: { canal: 'web' | 'whatsapp', estado, pendiente, texto, media, ahora, identificado }
 * deps: { cortes, precios, actualizado, promociones, faq, config, ultimoPedido, programacion, llm }
 *   programacion: la de `pedidos_programacion` del cliente dueño del número, o nada si no se lo conoce.
 * Devuelve { respuestas: [texto], estado, pendiente, accion } con accion = null o
 *   { tipo: 'crearPedido' | 'revisar' | 'humano' | 'baja' | 'ia', ... }.
 */
export const responder = async (entrada, deps = {}) => {
  const estado = entrada.estado || 'menu';
  const texto = String(entrada.texto ?? '').trim().slice(0, 600);
  const reloj = ahoraAR(entrada.ahora || new Date());
  const t = normal(texto);
  const menuPedido = SALUDO.test(t);

  if (entrada.media === 'audio' || entrada.media === 'imagen') {
    return respuesta([TEXTOS.audio], estado, { pendiente: entrada.pendiente || null });
  }
  if (!texto) return mostrarMenu();
  if (esBaja(texto)) return respuesta([TEXTOS.baja], 'menu', { accion: { tipo: 'baja' } });

  // Con una persona atendiendo, el bot se calla en WhatsApp. En el chat de la página se puede volver.
  if (estado === 'humano') {
    if (entrada.canal === 'web') {
      return menuPedido
        ? mostrarMenu()
        : respuesta([TEXTOS.esperandoPersona], 'humano');
    }
    return respuesta([], 'humano');
  }

  if (POR_MENOR.test(t)) return mandarAMinorista();

  if (estado === 'entrega') {
    const p = entrada.pendiente;
    if (!p?.renglones?.length || menuPedido) return mostrarMenu();
    if (RETIRO.test(t)) {
      const faltan = menosDeUnaPieza(p.items || []);
      return faltan.length ? pedirPiezaEntera(faltan) : pedirConfirmacion(p, 'retiro', fechaDelPedido(reloj), reloj);
    }
    if (ENVIO.test(t)) {
      return noLlegaAlMinimo(p.kg) ? pasarAMinorista(p.kg) : pasarEnvioAPersona(p.renglones);
    }
    if (t === '6') return ejecutarOpcion('humano', deps, reloj, entrada);
    if (esSinPedido(texto)) return respuesta([TEXTOS.sinPedido], 'menu');
    const nuevo = interpretarRespuesta(texto, deps.cortes || []);
    if (nuevo.tipo === 'pedido') return procesarPedido(nuevo, deps, reloj);
    return respuesta([TEXTOS.repetirEntrega], 'entrega', { pendiente: p });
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
    if (t === '6') return ejecutarOpcion('humano', deps, reloj, entrada);
    const cambio = interpretarCambio(texto, deps.cortes || []);
    if (cambio) return aplicarCambio(cambio, entrada.pendiente, texto, deps, reloj);
    const nuevo = interpretarRespuesta(texto, deps.cortes || []);
    if (nuevo.tipo === 'pedido') return procesarPedido(nuevo, deps, reloj);
    return respuesta(['Respondé 1 si está bien o 2 para corregir.'], 'confirmando', { pendiente: entrada.pendiente });
  }

  if (estado === 'pedido') {
    if (menuPedido) return mostrarMenu();
    if (esSinPedido(texto)) return respuesta([TEXTOS.sinPedido], 'menu');
    if (t === '6') return ejecutarOpcion('humano', deps, reloj, entrada);
    const interpretado = interpretarRespuesta(texto, deps.cortes || []);
    if (interpretado.tipo === 'pedido') return procesarPedido(interpretado, deps, reloj);
    return respuesta([TEXTOS.noEntendi], 'pedido');
  }

  // estado 'menu'
  if (menuPedido) return mostrarMenu();
  if (SOLO_NUMERO.test(texto)) {
    const opcion = opcionDeMenu(texto);
    return opcion ? ejecutarOpcion(opcion, deps, reloj, entrada) : mostrarMenu('Esa opción no existe.');
  }
  // Un cambio sin pedido a la vista ("pechito no", "que sean 7 bondiolas") se refiere a uno anterior.
  const cambio = interpretarCambio(texto, deps.cortes || []);
  if (cambio?.renglon.corteId) return cambioAPersona(texto);
  const interpretado = interpretarRespuesta(texto, deps.cortes || []);
  if (interpretado.tipo === 'pedido') return procesarPedido(interpretado, deps, reloj);
  const opcion = t.split(' ').length <= MAX_PALABRAS_CLAVE ? opcionDeMenu(texto) : null;
  if (opcion) return ejecutarOpcion(opcion, deps, reloj, entrada);
  return textoLibre(texto, deps);
};
