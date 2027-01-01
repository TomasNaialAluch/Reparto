// Tabla única de estados de Pedidos: acento de la card, punto, y colores del pill.
// Todas las pantallas leen de acá para que un estado se vea igual en todos lados.
// Colores según README-NEWLOOK.md (pills con 8–12 % de opacidad; acento izquierdo para el estado).

export const ESTADOS = {
  programado: { texto: 'Falta escribir', acento: '#adb5bd', fondo: 'rgba(108,117,125,0.1)', color: '#495057' },
  enviado: { texto: 'Enviado', acento: '#0f2336', fondo: 'rgba(15, 35, 54,0.12)', color: '#243b53' },
  entregado: { texto: 'Entregado', acento: '#0f2336', fondo: 'rgba(15, 35, 54,0.12)', color: '#243b53' },
  leido: { texto: 'Leído', acento: '#2e7d4f', fondo: 'rgba(46, 125, 79,0.1)', color: '#1a5c2a' },
  contesto: { texto: 'Contestó', acento: '#2e7d4f', fondo: 'rgba(46, 125, 79,0.1)', color: '#1a5c2a' },
  sinResponder: { texto: 'Sin responder', acento: '#b7892b', fondo: 'rgba(183, 137, 43,0.25)', color: '#7a5000' },
  sinNumero: { texto: 'Sin WhatsApp', acento: '#dc3545', fondo: 'rgba(220,53,69,0.1)', color: '#8b1c26' },
  fallido: { texto: 'Falló', acento: '#dc3545', fondo: 'rgba(220,53,69,0.1)', color: '#8b1c26' },
  salteado: { texto: 'Salteado', acento: '#d3d9de', fondo: 'rgba(108,117,125,0.1)', color: '#6c757d' },
};

export const estadoVisual = (clave) => ESTADOS[clave] || ESTADOS.programado;

/** Grupos del "Resumen del día": cada estado cuenta en uno solo. */
export const GRUPOS_RESUMEN = [
  { clave: 'enviados', texto: 'Enviados', acento: '#0f2336', estados: ['enviado', 'entregado'] },
  { clave: 'contestaron', texto: 'Contestaron', acento: '#2e7d4f', estados: ['leido', 'contesto'] },
  { clave: 'porSalir', texto: 'Falta escribir', acento: '#adb5bd', estados: ['programado'] },
  { clave: 'fallaron', texto: 'Sin WhatsApp o sin respuesta', acento: '#dc3545', estados: ['fallido', 'sinNumero', 'sinResponder'] },
];
