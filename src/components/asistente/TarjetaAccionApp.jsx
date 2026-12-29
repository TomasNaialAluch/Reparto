import React, { useEffect, useState } from 'react';
import { collection, doc, getDoc, getDocs, query, where } from 'firebase/firestore';
import { db } from '../../firebase/config';
import { useCortes } from '../../hooks/useCortes';
import { agregarItemsPesada, armarItemPesada, crearPesadaDoc } from '../../hooks/usePesadas';
import { crearBoletaDeVenta, emitirFacturaBoletas } from '../../hooks/useBoletasVenta';
import { formatCurrency } from '../../utils/money';
import { formatKg } from '../../utils/pesadas';
import { formatearComprobante } from '../facturacion/constants';
import {
  ejecutarBoletaNueva, ejecutarCheque, prepararBoletaNueva, ejecutarContacto, ejecutarDeuda, ejecutarFactura, ejecutarGasto, ejecutarMercaderia, ejecutarPedido,
  ejecutarReparto, filaRepartoDeId, prepararFactura, vistaMercaderia,
} from './accionesApp';
import * as esc from './escriturasApp';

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
        const snapCliente = await getDoc(doc(db, 'contactos', datos.clienteId));
        const cliente = snapCliente.exists() ? { id: snapCliente.id, ...snapCliente.data() } : null;
        const boletas = [];
        for (const id of datos.boletaIds) {
          const s = await getDoc(doc(db, 'boletas_venta', id));
          if (s.exists()) { boletas.push({ id: s.id, ...s.data() }); continue; }
          // Fila de Mi Reparto que todavía no es boleta propia: se arma desde el reparto, como en Facturación
          const rid = /^reparto_([^_]+)_/.exec(id)?.[1];
          const sr = rid ? await getDoc(doc(db, 'repartos', rid)) : null;
          const fila = sr?.exists() ? filaRepartoDeId(id, sr.data(), cliente) : null;
          if (fila) boletas.push(fila);
        }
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

// Acciones simples: se muestra lo que se entendió y se guarda al confirmar.
const SIMPLES = {
  pedido: {
    titulo: 'Pedido',
    filas: (d) => [['Cliente', d.cliente], ['Para el día', d.fecha], ['Pidió', d.renglones.join(' · ')], ...(d.notas ? [['Notas', d.notas]] : [])],
    ejecutar: (d) => ejecutarPedido(d, { crearPedido: esc.crearPedidoDoc }),
    ok: () => '✔ Pedido cargado en Pedidos',
  },
  reparto: {
    titulo: 'Reparto',
    filas: (d) => [['Día', d.fecha], ['Descripción', d.descripcion || '—'], ['Pedidos', d.pedidos.length ? d.pedidos.map((p) => p.cliente).join(', ') : 'ninguno por ahora']],
    ejecutar: (d) => ejecutarReparto(d, { leerPedido: esc.leerPedido, repartosDelDia: esc.repartosDelDia, crearReparto: esc.crearRepartoDoc, asignarPedidos: esc.asignarPedidosAReparto }),
    ok: (r) => `✔ Reparto ${r?.numero} creado`,
  },
  deuda: {
    titulo: 'Deudas',
    filas: (d) => [['Persona', d.persona], ['Movimiento', d.tipo === 'resta' ? 'Resta (pago)' : 'Suma'], ['Monto', formatCurrency(d.monto)], ['Fecha', d.fecha], ...(d.descripcion ? [['Detalle', d.descripcion]] : [])],
    ejecutar: (d) => ejecutarDeuda(d, { existePersona: esc.existePersonaDeuda, agregarMovimiento: esc.agregarMovimientoDeuda }),
    ok: () => '✔ Movimiento registrado en Deudas',
  },
  contacto: {
    titulo: 'Contacto',
    filas: (d) => [['Nombre', d.nombre], ['Es', [d.roles.cliente && 'cliente', d.roles.proveedor && 'proveedor'].filter(Boolean).join(' y ')], ...(d.telefono ? [['Teléfono', d.telefono]] : []), ...(d.existenteId ? [['Ya existe', 'se le suma el rol']] : [])],
    ejecutar: (d) => ejecutarContacto(d, { guardarContacto: esc.guardarContactoDoc }),
    ok: (r) => (r?.creado ? '✔ Contacto creado' : '✔ Contacto actualizado'),
  },
  gasto: {
    titulo: 'Gasto de la semana',
    filas: (d) => [['Detalle', d.descripcion], ['Monto', formatCurrency(d.monto)], ['Fecha', d.fecha]],
    ejecutar: (d) => ejecutarGasto(d, { agregarGasto: esc.agregarGastoSemana }),
    ok: () => '✔ Gasto registrado en Gestión semanal',
  },
  cheque: {
    titulo: 'Cheque',
    filas: (d) => [['Librador', d.librador || '—'], ['Banco', d.banco || '—'], ['N° de cheque', d.nroCheque || '—'], ['Importe', formatCurrency(d.importe)], ['Fecha del cheque', d.fechaCheque || '—'], ['Recibido', d.fechaEntrada], ...(d.endosadoA ? [['Endosado a', d.endosadoA]] : [])],
    ejecutar: (d) => ejecutarCheque(d, { ultimoNumero: esc.ultimoNumeroCheque, agregarCheque: esc.agregarChequeDoc }),
    ok: (r) => `✔ Cheque cargado (N° interno ${r?.numero})`,
  },
};

const TarjetaSimple = ({ accion, alCambiar, def }) => {
  const { estado = 'pendiente', datos } = accion;
  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      const r = await def.ejecutar(datos);
      alCambiar(accion.id, { estado: 'ejecutada', resultado: r });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'Probá de nuevo.' });
    }
  };
  return (
    <Marco titulo={def.titulo} resumen={accion.resumen} estado={estado} error={accion.error}>
      {def.filas(datos).map(([k, v]) => <div key={k}><b>{k}:</b> {v}</div>)}
      {abierta(estado)
        ? <Botones estado={estado} puede onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? def.ok(accion.resultado) : 'Cancelado'} />}
    </Marco>
  );
};

const TarjetaBoletaNueva = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos } = accion;
  const [prep, setPrep] = useState(null);
  const [reviso, setReviso] = useState(false);

  useEffect(() => {
    if (!abierta(estado) || prep) return undefined;
    let vivo = true;
    (async () => {
      try {
        const s = await getDoc(doc(db, 'contactos', datos.clienteId));
        if (vivo) setPrep(prepararBoletaNueva({ datos, cliente: s.exists() ? { id: s.id, ...s.data() } : null }));
      } catch (e) {
        console.error(e);
        if (vivo) setPrep({ problema: 'No pude leer la ficha del cliente. Probá de nuevo.' });
      }
    })();
    return () => { vivo = false; };
  }, [datos, estado, prep]);

  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      const r = await ejecutarBoletaNueva(prep, { crearBoleta: crearBoletaDeVenta, emitirFactura: emitirFacturaBoletas });
      alCambiar(accion.id, { estado: 'ejecutada', resultado: r });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'No se guardó nada; probá de nuevo.' });
      setPrep(null);
    }
  };

  const listo = prep && !prep.problema;
  const fuente = (k) => datos.renglones[k]?.fuente === 'indicado' ? ' (precio indicado)' : '';
  return (
    <Marco titulo={datos.facturar ? 'Boleta y factura nuevas' : 'Boleta nueva'} resumen={accion.resumen} estado={estado} error={accion.error}>
      <div><b>Cliente:</b> {datos.cliente} · <b>Fecha:</b> {datos.fecha}</div>
      {!prep && abierta(estado) && <div>Revisando la ficha del cliente…</div>}
      {prep?.problema && abierta(estado) && <div style={{ fontWeight: 700, color: '#7a1b13' }}>{prep.problema}</div>}
      {(listo || !abierta(estado)) && (
        <table style={{ width: '100%', margin: '6px 0', borderCollapse: 'collapse' }}>
          <tbody>
            {datos.renglones.map((r, k) => (
              <tr key={k}>
                <td style={{ padding: '2px 0' }}>{r.producto} · {r.kg} kg × {formatCurrency(r.precioKg)}{fuente(k)}</td>
                <td style={{ textAlign: 'right' }}>{formatCurrency(r.subtotal ?? r.kg * r.precioKg)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {listo && (
        <>
          <div>Subtotal: {formatCurrency(prep.subtotal)}</div>
          {prep.facturar && <div>IVA ({prep.ivaPct}%): {formatCurrency(prep.iva)} · Comprobante {prep.tipo} (el número se asigna al emitir)</div>}
          <div style={{ fontSize: 16, fontWeight: 700 }}>Total: {formatCurrency(prep.facturar ? prep.totalFactura : prep.total)}</div>
          <div style={{ marginTop: 4, opacity: 0.85 }}>¿Querés cambiar algún precio o kilo? Escribímelo y armo la tarjeta de nuevo.</div>
          {prep.facturar && abierta(estado) && (
            <label style={{ display: 'flex', gap: 8, alignItems: 'flex-start', marginTop: 8, padding: 8, border: '1px solid #7b8794', background: '#f8fafc', borderRadius: 8 }}>
              <input type="checkbox" checked={reviso} onChange={(e) => setReviso(e.target.checked)} style={{ width: 20, height: 20, marginTop: 1 }} />
              <span>Revisé el cliente, los kilos, los precios y el total. Una vez emitida la factura no se puede borrar ni editar: si hay un error se anula con una nota de crédito.</span>
            </label>
          )}
        </>
      )}
      {abierta(estado)
        ? <Botones estado={estado} puede={listo && (!prep.facturar || reviso)} textoConfirmar={datos.facturar ? 'Crear boleta y emitir factura' : 'Crear boleta'} onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? (accion.resultado?.numero ? `✔ Boleta creada y factura ${formatearComprobante(accion.resultado.tipo, accion.resultado.numero)} emitida` : '✔ Boleta creada') : 'Cancelado'} />}
    </Marco>
  );
};

const TarjetaAccionApp = ({ accion, alCambiar }) => {
  if (accion.kind === 'boleta_nueva') return <TarjetaBoletaNueva accion={accion} alCambiar={alCambiar} />;
  if (SIMPLES[accion.kind]) return <TarjetaSimple accion={accion} alCambiar={alCambiar} def={SIMPLES[accion.kind]} />;
  if (accion.kind === 'mercaderia') return <TarjetaMercaderia accion={accion} alCambiar={alCambiar} />;
  if (accion.kind === 'factura') return <TarjetaFactura accion={accion} alCambiar={alCambiar} />;
  return null;
};

export default TarjetaAccionApp;
