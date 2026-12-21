import { useState } from 'react';
import { ticketDePedido, ticketTotales } from '../../../utils/impresion/ticketsPedidos';
import { htmlDeTickets } from '../../../utils/impresion/htmlTicket';
import { anchoGuardado, guardarAncho, imprimirHtml } from '../../../utils/impresion/imprimir';

/** Imprimir tickets de Pedidos en la impresora térmica: los pedidos para armar y el total para preparar. */
export const useImpresionTickets = (fecha) => {
  const [ancho, setAncho] = useState(anchoGuardado);

  const cambiarAncho = (a) => { setAncho(a); guardarAncho(a); };

  /** Un ticket por pedido, numerados "1 de N". */
  const imprimirPedidos = (pedidos) => {
    if (!pedidos.length) return Promise.resolve();
    const tickets = pedidos.map((p, i) => ticketDePedido(p, { fecha, numero: i + 1, de: pedidos.length }));
    return imprimirHtml(htmlDeTickets(tickets, { ancho, titulo: `Pedidos para armar ${fecha}` }));
  };

  const imprimirTotales = (totales, cantidadPedidos) => imprimirHtml(htmlDeTickets(
    [ticketTotales(fecha, totales, { pedidos: cantidadPedidos })], { ancho, titulo: `Para preparar ${fecha}` },
  ));

  return { ancho, cambiarAncho, imprimirPedidos, imprimirTotales };
};
