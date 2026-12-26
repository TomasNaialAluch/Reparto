// Pasar un pedido a boleta: arma las filas con los kilos pesados, pide los precios que falten con el aviso global,
// crea la boleta en Facturación y deja el pedido enlazado ("Con boleta"). Nada se factura: queda "Sin facturar".
import { useCallback, useMemo } from 'react';
import { useContactos } from '../../../hooks/useContactos';
import { useProductosFacturacion } from '../../../firebase/hooks';
import { crearBoletaDeVenta } from '../../../hooks/useBoletasVenta';
import { useDecisiones } from '../../../contexts/decisionesContext';
import { decisionPrecioFaltante } from '../../../utils/decisiones';
import { nuevaBoleta } from '../../../utils/boletasVenta';
import { getLocalDateString } from '../../../utils/date';
import { consumidorFinalDe, esConsumidorFinal } from '../../../utils/consumidorFinal';
import { normalizarTelefonoAR, telefonosConNombre } from '../../../utils/whatsapp';
import { faltaPrecio, renglonesFinales } from '../../../utils/pedidoABoleta';

const nombreCliente = (c) => String(c || '').split(' · ')[0];

export const usePasarABoleta = ({ vincularBoleta }) => {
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
    return esConsumidorFinal({ nombre: nombreCliente(pedido?.cliente) }) ? consumidorFinalDe(clientes) : null;
  }, [clientes, contactosApi]);

  /** Completa los precios que faltan preguntando uno por uno. Devuelve las filas completas, o null si se dejó algo sin responder. */
  const completarPrecios = useCallback(async (filas, cliente, pedido) => {
    let lista = filas;
    for (const f of faltaPrecio(filas)) {
      const resp = await decisiones.pedir(decisionPrecioFaltante({
        clienteId: cliente.id, cliente: cliente.nombre, productoId: f.productoId, producto: nombreDe(f.productoId),
        kg: f.kg, para: `la boleta del pedido de ${nombreCliente(pedido.cliente)}`,
      }));
      if (!resp) return null;
      if (resp.guardarEnFicha) await contactosApi.guardarPrecioKg(cliente.id, f.productoId, resp.precioKg, nombreDe(f.productoId));
      lista = lista.map((x) => (x.renglonId === f.renglonId ? { ...x, precioKg: String(resp.precioKg) } : x));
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
    const datos = nuevaBoleta({ cliente: conId, fecha: pedido.fecha || getLocalDateString(), renglones: renglonesFinales(completas, nombreDe) });
    const boletaId = await crearBoletaDeVenta({ ...datos, pedidoId: pedido.id });
    await vincularBoleta(pedido.id, boletaId, datos.total);
    return { boletaId, total: datos.total, boleta: { ...datos, id: boletaId, pedidoId: pedido.id } };
  }, [completarPrecios, contactosApi, nombreDe, vincularBoleta]);

  return { clientes, productos, nombreDe, fichaDe, crear, guardarPrecioKg: contactosApi.guardarPrecioKg };
};
