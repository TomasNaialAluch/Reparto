// Bot del chat web corriendo en esta compu, para probar cambios sin publicar. No escribe nada en la base:
// la conversación queda en memoria y lo que se "anotaría" en Hoy sale por consola.
//   node scripts/chat-local.js           (queda en http://127.0.0.1:8787/api/chat)
// Con una sesión de Google en esta compu (gcloud auth application-default login) LEE el catálogo, los precios,
// las promociones y las preguntas frecuentes reales y usa Gemini (cada consulta a la IA se factura en el
// proyecto). Sin sesión, anda con los cortes de la página, sin precios ni IA.
import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { join } from 'node:path';
import { ahoraAR, responder } from '../src/cerebro.js';
import { conProductos } from '../src/productos.js';
import { leerContacto, pedidoParaHoy } from '../src/registroWeb.js';

const PUERTO = Number(process.env.PUERTO) || 8787;
const conversaciones = new Map();

const PROYECTO = 'mireparto-14d64';
const credenciales = process.env.GOOGLE_APPLICATION_CREDENTIALS || (process.env.APPDATA
  ? join(process.env.APPDATA, 'gcloud', 'application_default_credentials.json')
  : join(process.env.HOME || '', '.config', 'gcloud', 'application_default_credentials.json'));
const REAL = existsSync(credenciales);

// Sin sesión: lo mínimo para probar las reglas.
let datos = async () => ({ cortes: conProductos([]), precios: [], promociones: [], faq: [], config: {} });
let llm;
if (REAL) {
  process.env.GCLOUD_PROJECT ||= PROYECTO;
  // De datos.js se usa solo la lectura (cargarCatalogo).
  const { cargarCatalogo } = await import('../src/datos.js');
  const { crearLlm } = await import('../src/llm.js');
  datos = cargarCatalogo;
  llm = crearLlm({
    proyecto: PROYECTO,
    alUsarModelo: (modelo) => console.log('IA: modelo en uso', modelo),
    alFallar: (intento) => console.warn('IA: intento fallido', intento),
  });
}

const atender = async ({ sesion, texto, nombre, telefono }) => {
  const contacto = leerContacto(nombre, telefono);
  const previa = conversaciones.get(sesion) || {};
  const ahora = new Date();
  const salida = await responder(
    { canal: 'web', estado: previa.estado, pendiente: previa.pendiente, texto, ahora, identificado: false },
    { ...(await datos()), ultimoPedido: null, llm: llm && (async (entrada) => {
      console.log('(consulta a la IA)');
      return llm(entrada);
    }) }
  );
  // Igual que chatWeb: para un pedido o pasar a una persona primero pide nombre y teléfono.
  const necesitaDatos = ['entrega', 'direccion', 'confirmando'].includes(salida.estado)
    || ['crearPedido', 'revisar', 'humano'].includes(salida.accion?.tipo);
  if (!contacto && necesitaDatos) return { respuestas: [], necesitaDatos: true, estado: previa.estado || 'menu' };

  conversaciones.set(sesion, { estado: salida.estado, pendiente: salida.pendiente });
  const pedido = contacto && pedidoParaHoy({ accion: salida.accion, texto, contacto, reloj: ahoraAR(ahora) });
  if (pedido) console.log('Se anotaría en Hoy:', pedido);
  return { respuestas: salida.respuestas, estado: salida.estado, ...(salida.lista ? { lista: salida.lista } : {}) };
};

createServer((req, res) => {
  const contestar = (codigo, cuerpo) => {
    res.writeHead(codigo, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
    res.end(JSON.stringify(cuerpo));
  };
  if (req.method !== 'POST' || req.url !== '/api/chat') return contestar(404, { error: 'No existe.' });
  let crudo = '';
  req.setEncoding('utf8');
  req.on('data', (d) => { crudo += d; if (crudo.length > 10_000) req.destroy(); });
  req.on('end', async () => {
    try {
      const pedido = JSON.parse(crudo);
      if (typeof pedido.texto !== 'string' || !pedido.texto.trim()) return contestar(400, { error: 'Mensaje no válido.' });
      console.log('>', pedido.texto);
      contestar(200, await atender(pedido));
    } catch (error) {
      console.error(error);
      contestar(500, { respuestas: ['Falló el bot local, mirá la consola.'], estado: 'menu' });
    }
  });
}).listen(PUERTO, '127.0.0.1', () => console.log(
  `Bot local ${REAL ? 'con datos reales (solo lectura) e IA' : 'SIN datos reales ni IA (falta la sesión de Google)'}: http://127.0.0.1:${PUERTO}/api/chat`
));
