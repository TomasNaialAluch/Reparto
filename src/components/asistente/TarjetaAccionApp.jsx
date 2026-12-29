import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useCortes } from '../../hooks/useCortes';
import { agregarItemsPesada, armarItemPesada, crearPesadaDoc } from '../../hooks/usePesadas';
import { emitirFacturaBoletas } from '../../hooks/useBoletasVenta';
import { formatCurrency } from '../../utils/money';
import { formatKg } from '../../utils/pesadas';
import { formatearComprobante } from '../facturacion/constants';
import { ejecutarFactura, ejecutarMercaderia, prepararFactura, vistaMercaderia } from './accionesApp';

// Tarjetas de las acciones que el asistente prepara y la persona confirma (mercadería y facturas).
// Nada se guarda hasta tocar "Confirmar"; antes de guardar se revisa todo de nuevo contra la base.

const COLORES = { pendiente: '#BEE3DB', ejecutada: '#c8efc8', cancelada: '#e5e7eb', error: '#f8d7da' };

const buscarPesadaAbierta = async ({ fecha, proveedorId, proveedor }) => {
  const snap = await getDocs(query(collection(db, 'pesadas'), where('fecha', '==', fecha)));
  const docs = snap.docs.map((d) => ({ id: d.id, ...d.data() })).filter((p) => (p.estado || 'abierta') === 'abierta');
  return docs.find((p) => (proveedorId && p.proveedorId === proveedorId) || (!proveedorId && p.proveedor === proveedor)) || null;
};

const Marco = ({ titulo, resumen, estado, error, children, pie }) => (
  <div style={{ marginTop: 8, border: '1px solid #6A8899', borderRadius: 12, background: COLORES[estado] || COLORES.pendiente, padding: 12 }}>
    <div style={{ fontSize: 12, fontWeight: 700, letterSpacing: '0.05em', color: '#35525f', textTransform: 'uppercase' }}>{titulo}</div>
    <div style={{ fontSize: 15, fontWeight: 600, margin: '4px 0 8px', color: '#1d3442' }}>{resumen}</div>
    <div style={{ fontSize: 13, color: '#1d3442' }}>{children}</div>
    {estado === 'error' && <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: '#7a1b13' }}>No se pudo aplicar{error ? `: ${error}` : ''}</div>}
    {pie}
  </div>
);

const Botones = ({ estado, puede, onConfirmar, onCancelar, textoConfirmar = 'Confirmar' }) => (
  <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
    <button type="button" disabled={!puede || estado === 'trabajando'} onClick={onConfirmar}
      style={{ flex: 1, background: '#2f7d4f', color: 'white', border: 'none', borderRadius: 10, padding: '8px 0', fontWeight: 700, fontSize: 14, cursor: 'pointer', opacity: !puede || estado === 'trabajando' ? 0.5 : 1 }}>
      {estado === 'trabajando' ? 'Guardando…' : textoConfirmar}
    </button>
    <button type="button" disabled={estado === 'trabajando'} onClick={onCancelar}
      style={{ flex: 1, background: 'white', color: '#444', border: '1px solid #aaa', borderRadius: 10, padding: '8px 0', fontWeight: 600, fontSize: 14, cursor: 'pointer' }}>
      Cancelar
    </button>
  </div>
);

const Final = ({ texto }) => <div style={{ marginTop: 8, fontSize: 13, fontWeight: 700, color: '#1d3442' }}>{texto}</div>;
const abierta = (estado) => estado === 'pendiente' || estado === 'trabajando' || estado === 'error';

const TarjetaMercaderia = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos } = accion;
  const { activos: catalogo, loading } = useCortes();
  const vista = vistaMercaderia(datos, catalogo);

  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      const r = await ejecutarMercaderia(datos, catalogo, {
        buscarPesadaAbierta, crearPesada: crearPesadaDoc, armarItem: armarItemPesada, agregarItems: agregarItemsPesada,
      });
      alCambiar(accion.id, { estado: 'ejecutada', resultado: r });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'Probá de nuevo.' });
    }
  };

  return (
    <Marco titulo="Mercadería que entró" resumen={accion.resumen} estado={estado} error={accion.error}>
      <div><b>Proveedor:</b> {datos.proveedor}</div>
      <div><b>Día:</b> {datos.fecha}{datos.remito ? ` · remito ${datos.remito}` : ''}</div>
      <table style={{ width: '100%', margin: '6px 0', borderCollapse: 'collapse' }}>
        <tbody>
          {vista.lineas.map((l, i) => (
            <tr key={i}>
              <td style={{ padding: '2px 0' }}>{l.reconocido ? l.rec.corte : <>{l.texto} <span title="Se revisa al ingresar a Mercadería">⚠</span></>}</td>
              <td style={{ textAlign: 'right' }}>{formatKg(l.kg)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <div><b>Total:</b> {formatKg(vista.totalKg)}</div>
      {!loading && vista.sinReconocer > 0 && (
        <div style={{ marginTop: 4 }}>⚠ {vista.sinReconocer} {vista.sinReconocer === 1 ? 'corte no se reconoce' : 'cortes no se reconocen'}: se revisan al ingresar a Mercadería, igual que en Hoy.</div>
      )}
      <div style={{ marginTop: 4, opacity: 0.85 }}>Queda cargada en <b>Hoy</b>. Después hay que ingresarla a Mercadería desde esa pantalla.</div>
      {abierta(estado)
        ? <Botones estado={estado} puede={!loading} onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? '✔ Cargado en Hoy' : 'Cancelado'} />}
    </Marco>
  );
};

const TarjetaFactura = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos } = accion;
  const [prep, setPrep] = useState(null);
  const [reviso, setReviso] = useState(false);

  // Se vuelve a leer todo de la base: lo que muestra la tarjeta es lo que de verdad se va a emitir.
  useEffect(() => {
    if (!abierta(estado) || prep) return undefined;
    let vivo = true;
    (async () => {
      try {
        const boletas = (await Promise.all(datos.boletaIds.map((id) => getDoc(doc(db, 'boletas_venta', id)))))
          .filter((s) => s.exists()).map((s) => ({ id: s.id, ...s.data() }));
        const snapCliente = await getDoc(doc(db, 'contactos', datos.clienteId));
        const cliente = snapCliente.exists() ? { id: snapCliente.id, ...snapCliente.data() } : null;
        if (vivo) setPrep(prepararFactura({ datos, boletas, cliente }));
      } catch (e) {
        console.error(e);
        if (vivo) setPrep({ problema: 'No pude leer los datos. Probá de nuevo.' });
      }
    })();
    return () => { vivo = false; };
  }, [datos, estado, prep]);

  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      const { numero } = await ejecutarFactura(prep, { emitirFactura: emitirFacturaBoletas });
      alCambiar(accion.id, { estado: 'ejecutada', resultado: { numero, tipo: prep.tipo } });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'No se guardó nada; probá de nuevo.' });
      setPrep(null); // se vuelve a leer: puede haber cambiado algo
    }
  };

  const listo = prep && !prep.problema;
  return (
    <Marco titulo="Factura" resumen={accion.resumen} estado={estado} error={accion.error}>
      {!prep && abierta(estado) && <div>Revisando las boletas y la ficha del cliente…</div>}
      {prep?.problema && abierta(estado) && <div style={{ fontWeight: 700, color: '#7a1b13' }}>{prep.problema}</div>}
      {listo && (
        <>
          <div><b>Cliente:</b> {prep.cliente.nombre}</div>
          <div><b>Comprobante:</b> {prep.tipo} (el número se asigna recién al emitir)</div>
          <table style={{ width: '100%', margin: '6px 0', borderCollapse: 'collapse' }}>
            <tbody>
              {prep.items.map((i, k) => (
                <tr key={k}>
                  <td style={{ padding: '2px 0' }}>{i.descripcion}{i.unidad === 'kg' ? ` · ${i.cantidad} kg` : ''}</td>
                  <td style={{ textAlign: 'right' }}>{formatCurrency(i.prTotal)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div>Subtotal: {formatCurrency(prep.subtotal)}</div>
          <div>IVA ({prep.ivaPct}%): {formatCurrency(prep.iva)}</div>
          <div style={{ fontSize: 16, fontWeight: 700 }}>Total a facturar: {formatCurrency(prep.total)}</div>
          {abierta(estado) && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 8, padding: 8, border: '1px solid #7b8794', background: '#f8fafc', borderRadius: 8 }}>
              <input type="checkbox" checked={reviso} onChange={(e) => setReviso(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1 }} />
              <span>Revisé el cliente, los kilos, los precios y el total. Una vez emitida no se puede borrar ni editar: si hay un error se anula con una nota de crédito.</span>
            </label>
          )}
        </>
      )}
      {abierta(estado)
        ? <Botones estado={estado} puede={listo && reviso} textoConfirmar="Emitir factura" onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? `✔ Factura ${formatearComprobante(accion.resultado?.tipo, accion.resultado?.numero)} emitida` : 'Cancelado'} />}
    </Marco>
  );
};

const TarjetaAccionApp = ({ accion, alCambiar }) => {
  if (accion.kind === 'mercaderia') return <TarjetaMercaderia accion={accion} alCambiar={alCambiar} />;
  if (accion.kind === 'factura') return <TarjetaFactura accion={accion} alCambiar={alCambiar} />;
  return null;
};

export default TarjetaAccionApp;
