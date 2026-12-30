// Pasar un pedido a boleta: arma las filas con los kilos pesados, pide los precios que falten con el aviso global,
// crea la boleta en Facturación y deja el pedido enlazado ("Con boleta"). Nada se factura: queda "Sin facturar".
import { useCallback, useMemo } from 'react';
import { useContactos } from '../../../hooks/useContactos';
import { useProductosFacturacion } from '../../../firebase/hooks';
import { boletaDePedido } from '../../../acciones/boletas';
import { useDecisiones } from '../../../contexts/decisionesContext';
import { decisionPrecioFaltante } from '../../../utils/decisiones';
import { consumidorFinalDe, esConsumidorFinal } from '../../../utils/consumidorFinal';
import { normalizarTelefonoAR, telefonosConNombre } from '../../../utils/whatsapp';
import { calcular } from '../../../utils/armadoBoleta';
import { faltaPrecio, renglonesFinales } from '../../../utils/pedidoABoleta';

const nombreCliente = (c) => String(c || '').split(' · ')[0];

export const usePasarABoleta = () => {
  const contactosApi = useContactos();
  const { productos } = useProductosFacturacion();
  const decisiones = useDecisiones();
  const clientes = useMemo(() => contactosApi.activos.filter((c) => c.roles?.cliente), [contactosApi.activos]);
  const nombreDe = useCallback((id) => productos.find((p) => p.id === id)?.descripcion || 'Producto', [productos]);

  /** La ficha del cliente del pedido (por id o por nombre exacto), o null si hay que buscarla. */
  const fichaDe = useCallback((pedido) => {
    const porId = pedido?.clienteId && clientes.find((c) => c.id === pedido.clienteId);
    if (porId) return porId;
    const ficha = contactosApi.buscarExacto(nombreCliente(pedido?.cliente));
    if (ficha?.roles?.cliente) return ficha;
    // Si el pedido entró por WhatsApp, el celular de quien escribió puede ser el de una ficha existente.
    const celular = normalizarTelefonoAR(pedido?.telefono);
    if (celular && !esConsumidorFinal({ nombre: nombreCliente(pedido?.cliente) })) {
      const porCelular = clientes.filter((c) => telefonosConNombre(c).some((t) => normalizarTelefonoAR(t.numero) === celular));
      if (porCelular.length === 1) return porCelular[0];
    }
    // Consumidor final sin ficha todavía: se muestra uno virtual y la ficha se crea al crear la boleta.
    // Lo mismo con un nombre anotado a mano sin ficha: el pedido conserva el nombre y la boleta va a Consumidor final.
    return pedido?.sinFicha || esConsumidorFinal({ nombre: nombreCliente(pedido?.cliente) }) ? consumidorFinalDe(clientes) : null;
  }, [clientes, contactosApi]);

  /** Completa los precios que faltan preguntando uno por uno. Devuelve las filas completas, o null si se dejó algo sin responder. */
  const completarPrecios = useCallback(async (filas, cliente, pedido) => {
    let lista = filas;
    // Un corte con varias pesadas se pregunta una sola vez: el precio va a todas las que no tenían.
    const faltan = faltaPrecio(filas);
    for (const f of faltan.filter((x, i) => faltan.findIndex((y) => y.productoId === x.productoId) === i)) {
      const resp = await decisiones.pedir(decisionPrecioFaltante({
        clienteId: cliente.id, cliente: cliente.nombre, productoId: f.productoId, producto: nombreDe(f.productoId),
        kg: calcular(faltan.filter((x) => x.productoId === f.productoId)).kg, para: `la boleta del pedido de ${nombreCliente(pedido.cliente)}`,
      }));
      if (!resp) return null;
      if (resp.guardarEnFicha) await contactosApi.guardarPrecioKg(cliente.id, f.productoId, resp.precioKg, nombreDe(f.productoId));
      lista = lista.map((x) => (faltan.some((y) => y.renglonId === x.renglonId) && x.productoId === f.productoId ? { ...x, precioKg: String(resp.precioKg) } : x));
    }
    return lista;
  }, [decisiones, contactosApi, nombreDe]);

  /** Crea la boleta y enlaza el pedido. Devuelve { boletaId, total }. */
  const crear = useCallback(async (pedido, cliente, filas) => {
    let conId = cliente;
    if (!cliente.id) {
      conId = await contactosApi.crearContacto(cliente.nombre, { proveedor: false, cliente: true });
      // Ficha nueva desde un pedido de WhatsApp: queda guardado el celular con el que escribió.
      if (conId.creado && normalizarTelefonoAR(pedido.telefono)) await contactosApi.actualizarContacto(conId.id, { telefono: String(pedido.telefono) });
    }
    const completas = await completarPrecios(filas, conId, pedido);
    if (!completas) return null;
    return boletaDePedido({ pedido, cliente: conId, renglones: renglonesFinales(completas, nombreDe) });
  }, [completarPrecios, contactosApi, nombreDe]);

  return { clientes, productos, nombreDe, fichaDe, crear, guardarPrecioKg: contactosApi.guardarPrecioKg };
};
