// Qué se hace con cada mensaje de WhatsApp: decide el cerebro (el mismo del chat de la página) y acá se
// resuelve qué se guarda y qué se contesta. La base y el envío entran por `deps`, así se prueba entero.
import { ayudar, TEXTO_CUENTA, tocaRecomendar } from './ayudaWhatsApp.js';
import { ahoraAR, fechaDeEnvio, responder, TEXTOS, tieneDiasDeEnvio } from './cerebro.js';
import { saludoDe } from './compartido/clientesFijos.js';
import { esSinPedido } from './compartido/interpretarRespuesta.js';
import { esTitular, filasMenu, textoMenuDe } from './clientes.js';
import { NOMBRE_NEGOCIO, textoMenu } from './compartido/pedidosBot.js';
import { normalizarTelefonoAR, telefonosConNombre } from './compartido/whatsapp.js';
import { pedidoParaHoy } from './registroWeb.js';

// ── Descansos del bot en WhatsApp: para cambiarlos, tocar estos números y publicar de nuevo. ──
// Minutos que el bot se calla desde el último mensaje que una persona mandó desde el celular.
export const MINUTOS_CON_PERSONA = 15;
// Horas que espera si el bot derivó a una persona y todavía nadie contestó.
export const HORAS_ESPERANDO_PERSONA = 12;
const MAX_HISTORIAL = 20;

/** El contacto dueño de ese número, o null si no hay ninguno o hay más de uno (no se adivina). */
export const clienteDe = (telefono, contactos = []) => {
  const buscado = normalizarTelefonoAR(telefono);
  if (!buscado) return null;
  const hallados = contactos.filter((c) => normalizarTelefonoAR(c.contacto?.telefono) === buscado
    || (c.contacto?.telefonosExtra || []).some((t) => normalizarTelefonoAR(t) === buscado));
  return hallados.length === 1 ? hallados[0] : null;
};

/** El estado con el que se lee la conversación: la atención humana vence sola. */
export const estadoVigente = (previa, ahora) => {
  if (previa?.estado !== 'humano') return previa || {};
  const [desde, dura] = previa.ultimaPersona
    ? [previa.ultimaPersona, MINUTOS_CON_PERSONA * 60_000]
    : [previa.ultimaActividad || 0, HORAS_ESPERANDO_PERSONA * 3600_000];
  return ahora.getTime() - new Date(desde).getTime() > dura ? { ...previa, estado: 'menu', pendiente: null } : previa;
};

/** Lo que va a la colección `pedidos`, o null. Un número sin identificar no genera un pedido directo. */
const aPedido = ({ salida, mensaje, cliente, reloj, texto = mensaje.texto }) => {
  const contacto = { nombre: cliente?.nombre || mensaje.nombre || 'Sin nombre', telefono: `+${mensaje.de}` };
  const pedido = pedidoParaHoy({ accion: salida.accion, texto, contacto, reloj, canal: 'whatsapp' });
  if (!pedido) return null;
  if (!cliente && salida.accion.tipo === 'crearPedido') {
    pedido.renglones = ['⚠ Pedido de un número sin identificar', ...pedido.renglones];
  }
  // Si el cliente tiene el número con un nombre ("Jorge"), queda anotado: se ve de cuál de sus números escribió.
  const numero = telefonosConNombre(cliente).find((t) => normalizarTelefonoAR(t.numero) === `+${mensaje.de}`);
  if (numero?.nombre && pedido.notas) pedido.notas = `${pedido.notas} · ${numero.nombre}`;
  return { ...pedido, telefono: mensaje.de, clienteId: cliente?.id || null, sumar: !!cliente && salida.accion.tipo === 'crearPedido' };
};

/** Lo que un cliente fijo contestó, para el tablero de su próximo reparto. null si no está en la lista. */
const aRespuestaFijos = ({ salida, mensaje, escrito, cliente, programacion, reloj }) => {
  if (!cliente || !tieneDiasDeEnvio(programacion)) return null;
  const fechaReparto = fechaDeEnvio(reloj, programacion);
  if (!fechaReparto) return null;
  const tipo = salida.accion?.tipo === 'crearPedido' ? 'pedido'
    : salida.accion?.tipo === 'sinPedido' || esSinPedido(mensaje.texto) ? 'completo'
      : 'otro';
  return { fechaReparto, clienteId: cliente.id, cliente: cliente.nombre, texto: escrito, tipo };
};

/** ¿Lo último que dijo el bot fue una pregunta? El menú no cuenta. */
const dejoPregunta = (historial = []) => {
  const ultimo = historial.at(-1);
  return ultimo?.de === 'bot' && /\?/.test(ultimo.texto) && !/¿Qué querés hacer\?/.test(ultimo.texto) && !/\n1\. /.test(ultimo.texto);
};

/** El saludo lleva el nombre guardado del cliente. */
const conNombre = (texto, nombre) => (nombre ? texto.replace(/^Hola! Somos/, `Hola ${nombre}! Somos`) : texto);

/**
 * mensaje: { id, de, nombre, numeroId, texto, media }
 * deps: { yaProcesado(id), excedeLimite(de), leerConversacion(de), contactos(), datosCliente(id),
 *         catalogo(), llm, guardar(cambios) → false si ya estaba, enviar({ numeroId, para, texto }), ahora,
 *         enviarLista?({ numeroId, para, cuerpo, filas }), guardarComprobante?({ archivo, clienteId, mensajeId }) }
 *         tieneCuenta?({ clienteId, telefono }), seguir?() → false si llegaron más mensajes y hay que rehacer }
 * Si son varios mensajes juntos (tandaWhatsApp.js), trae además `ids` y `enPartes`.
 * Decide y guarda, sin mandar nada. Devuelve { resultado: 'repetido' | 'limite' | 'rehacer' | 'atendido', envios, esPregunta }.
 */
export const atenderPreparado = async (mensaje, deps) => {
  const ahora = deps.ahora || new Date();
  if (await deps.yaProcesado(mensaje.id)) return { resultado: 'repetido' };
  if (await deps.excedeLimite(mensaje.de)) return { resultado: 'limite' };

  const previa = estadoVigente(await deps.leerConversacion(mensaje.de), ahora);
  const cliente = clienteDe(mensaje.de, await deps.contactos());
  const datos = cliente ? await deps.datosCliente(cliente.id) : {};
  const titular = !!cliente && esTitular(cliente, mensaje.de);
  const catalogo = await deps.catalogo();
  let salida = await responder(
    {
      canal: 'whatsapp', estado: previa.estado, pendiente: previa.pendiente, texto: mensaje.texto,
      media: mensaje.media, archivo: mensaje.archivo || null, ahora, identificado: !!cliente, titular,
      preguntaAbierta: dejoPregunta(previa.historial),
    },
    {
      ...catalogo,
      programacion: datos.programacion, ultimoPedido: datos.ultimoPedido, ultimosPedidos: datos.ultimosPedidos, llm: deps.llm,
    }
  );

  if (deps.seguir && !(await deps.seguir())) return { resultado: 'rehacer' };

  // Si no se entendió, se le pide que lo escriba junto y, de última, se le ofrece la página.
  const ayudado = ayudar({ salida, previa, mensaje, config: catalogo.config, ahora });
  salida = ayudado.salida;

  // Un pago informado: primero se guarda el comprobante. Si no se puede, no se anota nada y se le avisa.
  let pago = null;
  if (salida.accion?.tipo === 'pago') {
    try {
      const comprobante = await deps.guardarComprobante({ archivo: mensaje.archivo, clienteId: cliente.id, mensajeId: mensaje.id });
      pago = {
        monto: salida.accion.monto,
        comprobante,
        clienteId: cliente.id,
        cliente: cliente.nombre,
        telefono: `+${mensaje.de}`,
        fecha: ahoraAR(ahora).fecha,
      };
    } catch {
      salida = { respuestas: [TEXTOS.pagoFalloArchivo], estado: 'pago_comprobante', pendiente: previa.pendiente || null, accion: null };
    }
  }

  // La página se recomienda al terminar, cada tanto y solo a quien no tiene cuenta.
  let { recomendadoEn } = previa;
  if (tocaRecomendar({ salida, previa, config: catalogo.config, ahora })
    && !(await deps.tieneCuenta({ clienteId: cliente?.id, telefono: mensaje.de }).catch(() => true))) {
    salida = { ...salida, respuestas: [...salida.respuestas.slice(0, -1), `${salida.respuestas.at(-1)}\n\n${TEXTO_CUENTA}`] };
    recomendadoEn = ahora.toISOString();
  }

  // El menú se manda como lista desplegable; el texto queda de respaldo y en el historial.
  const nombre = cliente && saludoDe(datos.programacion, cliente.nombre);
  const filas = filasMenu({ identificado: !!cliente, titular });
  const envios = salida.respuestas.map((r) => ([textoMenu(), textoMenu({ cliente: false })].includes(r)
    ? { texto: conNombre(textoMenuDe(filas), nombre), lista: { cuerpo: conNombre(`Hola! Somos ${NOMBRE_NEGOCIO}. ¿Qué querés hacer?`, nombre), filas } }
    : { texto: conNombre(r, nombre) }));
  salida.respuestas = envios.map((e) => e.texto);

  const escrito = mensaje.texto || (mensaje.media === 'audio' ? '[audio]' : '[archivo]');
  // Con una persona atendiendo, el bot calla y el mensaje queda en Respuestas para que lo vean.
  const paraPersona = previa.estado === 'humano' && salida.estado === 'humano';
  const historial = [
    ...(previa.historial || []),
    { de: 'cliente', texto: escrito, en: ahora.toISOString() },
    ...salida.respuestas.map((r) => ({ de: 'bot', texto: r, en: ahora.toISOString() })),
  ].slice(-MAX_HISTORIAL);

  const nuevo = await deps.guardar({
    mensajeId: mensaje.id,
    ...(mensaje.ids ? { mensajeIds: mensaje.ids } : {}),
    telefono: mensaje.de,
    conversacion: {
      canal: 'whatsapp',
      clienteId: cliente?.id || null,
      estado: salida.estado,
      pendiente: salida.pendiente || null,
      historial,
      ultimoEntrante: ahora.toISOString(),
      ultimaActividad: ahora.toISOString(),
      ...(ayudado.ayuda ? { ayuda: ayudado.ayuda } : {}),
      ...(recomendadoEn ? { recomendadoEn } : {}),
      // La hora de la persona se conserva: lo que escribe el cliente no estira el descanso.
      ...(paraPersona && previa.ultimaPersona ? { ultimaPersona: previa.ultimaPersona } : {}),
    },
    pedido: paraPersona ? null : aPedido({ salida, mensaje, cliente, reloj: ahoraAR(ahora), texto: ayudado.textoPedido }),
    bandeja: paraPersona
      ? { clienteId: cliente?.id || null, cliente: cliente?.nombre || mensaje.nombre || `+${mensaje.de}`, texto: escrito, fecha: ahoraAR(ahora).fecha }
      : null,
    aMedias: ayudado.aMedias && {
      ...ayudado.aMedias, clienteId: cliente?.id || null, cliente: cliente?.nombre || mensaje.nombre || `+${mensaje.de}`, fecha: ahoraAR(ahora).fecha,
    },
    pago,
    baja: salida.accion?.tipo === 'baja' && cliente ? cliente.id : null,
    respuestaFijos: salida.accion?.tipo === 'baja' || String(previa.estado || '').startsWith('pago') || String(salida.estado).startsWith('pago')
      ? null
      : aRespuestaFijos({ salida, mensaje, escrito, cliente, programacion: datos.programacion, reloj: ahoraAR(ahora) }),
    numeroId: mensaje.numeroId,
  });
  if (nuevo === false) return { resultado: 'repetido' };
  return { resultado: 'atendido', envios, esPregunta: !salida.accion };
};

const MAX_LISTA = 1024; // lo que Meta deja escribir arriba de una lista
const MAX_MENSAJE = 4096;

/** Todo en un solo mensaje, si entra. Con menú, lo demás va escrito arriba de la lista. */
export const enUnMensaje = (envios) => {
  if (envios.length < 2) return envios;
  const texto = envios.map((e) => e.texto).join('\n\n');
  const menu = envios.findLast((e) => e.lista);
  const cuerpo = menu && envios.map((e) => (e === menu ? e.lista.cuerpo : e.lista ? null : e.texto)).filter(Boolean).join('\n\n');
  if (texto.length > MAX_MENSAJE || (menu && cuerpo.length > MAX_LISTA)) return envios;
  return [{ texto, ...(menu ? { lista: { ...menu.lista, cuerpo } } : {}) }];
};

const probarDosVeces = async (enviar) => { try { await enviar(); } catch { await enviar(); } };

/** Manda las respuestas. Ya está guardado: si falla no se rehace todo, para no anotar dos veces; se insiste una vez. */
export const enviarTodo = async (envios, { numeroId, de }, deps) => {
  for (const { texto, lista } of enUnMensaje(envios)) {
    if (lista && deps.enviarLista) {
      try {
        await deps.enviarLista({ numeroId, para: de, ...lista });
        continue;
      } catch {
        // Si la lista falla, el mismo menú sale como texto.
      }
    }
    await probarDosVeces(() => deps.enviar({ numeroId, para: de, texto }));
  }
};

/** Un mensaje solo, de punta a punta. Devuelve 'repetido' | 'limite' | 'atendido'. */
export const atenderMensaje = async (mensaje, deps) => {
  const { resultado, envios = [] } = await atenderPreparado(mensaje, deps);
  await enviarTodo(envios, mensaje, deps);
  return resultado;
};

/** Una persona contestó desde el celular: el bot se calla en ese chat. */
export const atenderEco = async (eco, deps) => {
  const ahora = deps.ahora || new Date();
  await deps.guardar({
    mensajeId: eco.id,
    telefono: eco.para,
    conversacion: {
      canal: 'whatsapp', estado: 'humano', pendiente: null,
      ultimaPersona: ahora.toISOString(), ultimaActividad: ahora.toISOString(),
    },
    parcial: true,
  });
};
