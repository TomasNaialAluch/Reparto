// Qué se anota en la página Hoy cuando un cliente escribe por el chat de la web.
// No toca Firebase: recibe lo que decidió el cerebro y devuelve el pedido a guardar, así se prueba solo.
import { fechaDelPedido } from './cerebro.js';

export const WHATSAPP = 'https://wa.me/5491173508899';
export const AVISO_WHATSAPP = `Si querés, escribinos por WhatsApp: ${WHATSAPP}`;

const MOTIVOS = {
  pidio: 'Quiere hablar con una persona',
  envio: 'Pide envío',
  sinRespuesta: 'Hizo una pregunta que el bot no sabe',
  cambio: 'Pide un cambio en su pedido',
  presupuesto: 'Pide presupuesto',
  precios: 'Pide sus precios',
  reclamo: 'Tiene un reclamo',
};
// Cómo resolvió el pedido que tenía a medias antes de pasar a una persona.
const RESOLUCION = { completo: 'pedido completo', descartado: 'DESCARTÓ el pedido', sinResolver: 'pedido sin resolver' };
const MAX_RENGLONES = 30;

/** { nombre, telefono } prolijos, o null si falta alguno o no sirven. */
export const leerContacto = (nombre, telefono) => {
  if (typeof nombre !== 'string' || typeof telefono !== 'string') return null;
  const limpio = nombre.replace(/\s+/g, ' ').trim();
  const numero = telefono.trim();
  const digitos = numero.replace(/\D/g, '');
  if (limpio.length < 2 || limpio.length > 60) return null;
  if (!/^[\d\s()+-]{8,25}$/.test(numero) || digitos.length < 8 || digitos.length > 15) return null;
  return { nombre: limpio, telefono: numero };
};

const lineasDe = (texto) => String(texto || '').split('\n').map((l) => l.trim()).filter(Boolean);

/**
 * Devuelve { fecha, cliente, renglones: [texto], notas, etiqueta? } o null si no hay nada para anotar.
 * Lo que no es un pedido confirmado va marcado con ⚠ para que lo atienda una persona.
 */
export const pedidoParaHoy = ({ accion, texto, contacto, reloj, canal = 'web' }) => {
  const quien = `${contacto.nombre} · ${contacto.telefono}`;
  const base = { notas: `${canal === 'web' ? 'Chat de la web' : 'WhatsApp'}. Teléfono: ${contacto.telefono}` };

  if (accion?.tipo === 'crearPedido') {
    const entrega = accion.entrega === 'envio' ? 'envío' : 'retira';
    return { ...base, fecha: accion.fecha, cliente: `${quien} (${canal}, ${entrega})`, renglones: accion.renglones.slice(0, MAX_RENGLONES) };
  }
  if (accion?.tipo !== 'revisar' && accion?.tipo !== 'humano') return null;

  const razon = accion.tipo === 'revisar' ? 'Revisar pedido' : MOTIVOS[accion.motivo] || 'Atender';
  const motivo = RESOLUCION[accion.pedido] ? `${razon} · ${RESOLUCION[accion.pedido]}` : razon;
  // En "revisar" los renglones son los interpretados: se muestra lo que el cliente escribió, tal cual.
  const anotados = (accion.renglones || []).filter((r) => typeof r === 'string');
  const escrito = accion.tipo === 'revisar' ? lineasDe(texto) : lineasDe(accion.texto);
  return {
    ...base,
    ...(accion.pedido === 'descartado' ? { etiqueta: 'descartado' } : {}),
    ...(accion.motivo === 'presupuesto' ? { etiqueta: 'presupuesto' } : {}),
    // Los datos que manda después se suman al presupuesto que ya está anotado.
    ...(accion.completa ? { completa: true } : {}),
    fecha: fechaDelPedido(reloj),
    cliente: `${quien} (${canal}, atender)`,
    renglones: [`⚠ ${motivo}`, ...anotados, ...escrito].slice(0, MAX_RENGLONES),
  };
};
