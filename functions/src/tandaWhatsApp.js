// Muchos clientes escriben un pedido en varios mensajes cortos. Acá se juntan y se contesta una sola vez.
// El primer aviso de Meta queda esperando a que el cliente haga una pausa; los que llegan mientras tanto se
// suman y terminan enseguida. Si llega otro mensaje mientras se prepara la respuesta, se rehace con todo junto.
// Para que nadie quede sin respuesta: lo pendiente está guardado en la base, y el aviso que espera no le
// confirma a Meta hasta terminar. Si se cae, Meta lo repite y ese reintento contesta por todos.
import { atenderPreparado, enviarTodo, estadoVigente } from './atencionWhatsApp.js';
import {
  contestaPregunta, esCortesia, esSaludo, MAX_TEXTO, pedidoClaro, pideMenu, pidePersona,
} from './cerebro.js';
import { esBaja } from './compartido/interpretarRespuesta.js';

// ── Para cambiar los tiempos, tocar estos números y publicar de nuevo. ──
/** Cuánto tiene que pasar sin mensajes nuevos para contestar. */
export const PAUSA_MS = 7_000;
/** Pausa si tocó una opción de la lista o contestó la pregunta del bot ("1", "sí"). */
export const PAUSA_CORTA_MS = 1_500;
/** Lo máximo que se espera desde el primer mensaje, aunque siga escribiendo. */
export const TOPE_ESPERA_MS = 25_000;
const CADA_MS = 1_500;
/** Reserva de la tanda: si el aviso que la atiende se cae, otro puede tomarla después de este tiempo. */
export const RESERVA_MS = 60_000;
/** Pasado esto no se empieza otra vuelta: se suelta la tanda y Meta reintenta. */
const MAX_ATENDIENDO_MS = 90_000;

const porHora = (a, b) => (a.hora || 0) - (b.hora || 0) || (a.llegada || 0) - (b.llegada || 0);

/** Une los pedazos: en renglones, o de corrido si así se lee mejor ("2" + "pechitos"). */
const unir = (textos, cortes) => {
  const renglones = textos.join('\n');
  if (textos.length < 2 || pedidoClaro(renglones, cortes)) return renglones;
  const corrido = textos.join(' ');
  return pedidoClaro(corrido, cortes) ? corrido : renglones;
};

/**
 * Los mensajes juntos → lo que hay que atender, en orden. Cada parte es como un mensaje normal, con `ids` (todos
 * los que contesta) y `enPartes`. Casi siempre es una sola; van aparte la respuesta a la pregunta que estaba
 * abierta, el pedido de hablar con una persona, "menú" y los audios o archivos.
 */
export const armarPartes = (mensajes, estado, cortes = []) => {
  const orden = [...mensajes].sort(porHora);
  const conTexto = orden.filter((m) => !m.media);
  const parte = (ms, texto) => ({ ...ms.at(-1), texto, media: null, ids: ms.map((m) => m.id), enPartes: ms.length > 1 });

  const baja = conTexto.find((m) => esBaja(m.texto));
  if (baja) return [{ ...baja, ids: orden.map((m) => m.id), enPartes: false }];

  // Sin repetidos seguidos ni saludos o "gracias" sueltos, si además dijo otra cosa.
  let utiles = conTexto.filter((m, i) => i === 0 || m.texto.trim().toLowerCase() !== conTexto[i - 1].texto.trim().toLowerCase());
  const sinCortesia = utiles.filter((m) => !esSaludo(m.texto)
    && !(esCortesia(m.texto) && !contestaPregunta(m.texto, estado)));
  if (sinCortesia.length) utiles = sinCortesia;
  else utiles = utiles.slice(-1);

  const partes = [];
  const [primero, segundo] = utiles;
  if (primero && segundo && contestaPregunta(primero.texto, estado)
    // "2" y después "pechitos" es una cantidad, no la opción 2.
    && !pedidoClaro(`${primero.texto} ${segundo.texto}`, cortes)) {
    partes.push(parte([primero], primero.texto));
    utiles = utiles.slice(1);
  }
  const especial = utiles.length > 1 ? utiles.filter((m) => pideMenu(m.texto) || pidePersona(m.texto)).at(-1) : null;
  const resto = especial ? utiles.filter((m) => !pideMenu(m.texto) && !pidePersona(m.texto)) : utiles;
  if (resto.length) partes.push(parte(resto, unir(resto.map((m) => m.texto.trim()), cortes)));
  if (especial) partes.push(parte([especial], especial.texto));

  // Los descartados también quedan contestados.
  const usados = new Set(partes.flatMap((p) => p.ids));
  const sueltos = conTexto.filter((m) => !usados.has(m.id)).map((m) => m.id);
  if (partes.length) partes.at(-1).ids.push(...sueltos);

  const archivos = orden.filter((m) => m.media).map((m) => ({ ...m, ids: [m.id], enPartes: false }));
  return [...partes, ...archivos];
};

/** Hasta donde entra en una lectura del cerebro; lo demás queda para la vuelta siguiente. */
const losQueEntran = (mensajes) => {
  let largo = 0;
  const orden = [...mensajes].sort(porHora);
  const corte = orden.findIndex((m) => { largo += (m.texto || '').length + 1; return largo > MAX_TEXTO; });
  return corte > 0 ? orden.slice(0, corte) : orden;
};

/**
 * Espera la pausa del cliente, que se cuenta como mínimo desde que quedó `anotado`: si la base tardó en anotarlo,
 * los otros avisos también pueden estar demorados. Devuelve los mensajes, o null si la tanda la tomó otro.
 */
const esperarPausa = async (telefono, deps, desde, anotado) => {
  const estado = estadoVigente(await deps.leerConversacion(telefono), new Date(deps.reloj())).estado;
  for (;;) {
    const mensajes = await deps.verTanda({ telefono, duenio: deps.duenio });
    if (!mensajes?.length) return null;
    const rapido = mensajes.length === 1 && (mensajes[0].elegido || contestaPregunta(mensajes[0].texto, estado));
    const ultimo = Math.max(anotado, ...mensajes.map((m) => m.llegada));
    const contestarA = Math.min(ultimo + (rapido ? PAUSA_CORTA_MS : PAUSA_MS), desde + TOPE_ESPERA_MS);
    const falta = contestarA - deps.reloj();
    if (falta <= 0) return mensajes;
    await deps.esperar(Math.min(falta, CADA_MS));
  }
};

/** Una vuelta: atiende lo que hay. Devuelve los ids contestados, o null si hay que rehacerla con lo nuevo. */
const atenderVuelta = async (telefono, mensajes, deps, puedeRehacer) => {
  const vistos = await Promise.all(mensajes.map((m) => deps.yaProcesado(m.id)));
  const pendientes = losQueEntran(mensajes.filter((_, i) => !vistos[i]));
  const hechos = mensajes.filter((_, i) => vistos[i]).map((m) => m.id);
  if (!pendientes.length) return hechos;

  const { estado } = estadoVigente(await deps.leerConversacion(telefono), new Date(deps.reloj()));
  const { cortes } = await deps.catalogo();
  const conocidos = new Set(mensajes.map((m) => m.id));
  // Antes de guardar se mira si llegó algo más (o si la tanda ya no es de este aviso).
  const seguir = async () => {
    const ahora = await deps.verTanda({ telefono, duenio: deps.duenio });
    return !!ahora && !(puedeRehacer && ahora.some((m) => !conocidos.has(m.id)));
  };

  const envios = [];
  const partes = armarPartes(pendientes, estado, cortes);
  for (const [i, parte] of partes.entries()) {
    const r = await atenderPreparado(parte, { ...deps, ahora: new Date(deps.reloj()), ...(i === 0 ? { seguir } : {}) });
    if (r.resultado === 'rehacer') return null;
    // Una pregunta que ya quedó contestada por la parte siguiente no se manda.
    if (r.esPregunta && partes[i + 1] && !partes[i + 1].media) r.envios = [];
    (r.envios || []).forEach((e) => { if (!envios.some((x) => x.texto === e.texto)) envios.push(e); });
  }
  await enviarTodo(envios, pendientes[0], deps);
  return [...hechos, ...pendientes.map((m) => m.id)];
};

/**
 * Atiende los mensajes de un mismo teléfono que vinieron en un aviso.
 * deps: las de atenderMensaje más { anotarEnTanda, verTanda, renovarTanda, cerrarTanda, soltarTanda, duenio, reloj(), esperar(ms) }.
 * Devuelve 'atendido' | 'sumado' | 'repetido' | 'enCurso'. Con 'enCurso' o un error hay que pedirle a Meta que reintente.
 */
export const atenderTanda = async (telefono, mensajes, deps) => {
  const { duenio } = deps;
  const inicio = deps.reloj();
  const papel = await deps.anotarEnTanda({ telefono, mensajes, duenio, reloj: deps.reloj, reservaMs: RESERVA_MS });
  if (papel !== 'duenio') return papel;
  const anotado = deps.reloj();
  try {
    let desde = inicio;
    for (;;) {
      const juntos = await esperarPausa(telefono, deps, desde, anotado);
      if (!juntos) return 'enCurso';
      if (!(await deps.renovarTanda({ telefono, duenio, venceEn: deps.reloj() + RESERVA_MS }))) return 'enCurso';
      const ids = await atenderVuelta(telefono, juntos, deps, deps.reloj() - desde < TOPE_ESPERA_MS);
      if (ids) {
        if ((await deps.cerrarTanda({ telefono, duenio, ids })) === 0) return 'atendido';
        desde = deps.reloj();
      }
      if (deps.reloj() - inicio > MAX_ATENDIENDO_MS) {
        await deps.soltarTanda({ telefono, duenio });
        return 'enCurso';
      }
      await deps.renovarTanda({ telefono, duenio, venceEn: deps.reloj() + RESERVA_MS });
    }
  } catch (error) {
    await deps.soltarTanda({ telefono, duenio }).catch(() => {});
    throw error;
  }
};
