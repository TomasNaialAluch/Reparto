import React, { useEffect, useState } from 'react';
import { GUARDAR } from '../../acciones/ejecutores';
import { leerUno } from '../../acciones/lecturas';
import { useCortes } from '../../hooks/useCortes';
import { formatCurrency, parseCurrencyValue } from '../../utils/money';
import { formatKg } from '../../utils/pesadas';
import { buscarAccion } from '../../utils/arbolApp';
import { formatearComprobante } from '../facturacion/constants';
import {
  conPrecio, ejecutarBoletaNueva, ejecutarCheque, precioDistinto, prepararBoletaNueva, ejecutarContacto, ejecutarDeuda, ejecutarFactura, ejecutarGasto, ejecutarMercaderia, ejecutarPedido,
  ejecutarReparto, facturaCambio, filaRepartoDeId, prepararFactura, vistaMercaderia,
} from './accionesApp';
import TarjetaArbol from './TarjetaArbol';
import TarjetaPersona from './TarjetaPersona';
import { Botones, ErrorAccion, Final } from './piezasTarjeta';
import { abierta } from './vistaArbol';
import { Aviso, Dato, Fila, Producto, Productos, Tarjeta, Totales } from './cajas';

// Tarjetas de las acciones que el asistente prepara y la persona confirma (mercadería y facturas).
// Nada se guarda hasta tocar "Confirmar"; antes de guardar se revisa todo de nuevo contra la base.

const kg = (n) => `${String(n).replace('.', ',')} kg`;

const TarjetaMercaderia = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos } = accion;
  const { activos: catalogo, loading } = useCortes();
  const vista = vistaMercaderia(datos, catalogo);

  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      const r = await ejecutarMercaderia(datos, catalogo, GUARDAR);
      alCambiar(accion.id, { estado: 'ejecutada', resultado: r });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'Probá de nuevo.' });
    }
  };

  return (
    <Tarjeta tipo="Mercadería que entró" resumen={accion.resumen} estado={estado}>
      <Fila>
        <Dato etiqueta="Proveedor">{datos.proveedor}</Dato>
        <Dato etiqueta="Día">{datos.fecha}</Dato>
        {datos.remito && <Dato etiqueta="Remito">{datos.remito}</Dato>}
      </Fila>
      <Productos>
        {vista.lineas.map((l, i) => (
          <Producto key={i} nombre={l.reconocido ? l.rec.corte : l.texto} revisar={!l.reconocido}
            chips={[{ texto: formatKg(l.kg) }, ...(l.reconocido ? [] : [{ texto: 'a revisar al ingresar', tono: 'alerta' }])]} />
        ))}
      </Productos>
      <Totales filas={[{ etiqueta: 'Cortes', valor: vista.lineas.length }, { etiqueta: 'Total', valor: formatKg(vista.totalKg), fuerte: true }]} />
      {!loading && vista.sinReconocer > 0 && (
        <Aviso>{vista.sinReconocer} {vista.sinReconocer === 1 ? 'corte no se reconoce' : 'cortes no se reconocen'}: se revisan al ingresar a Mercadería, igual que en Hoy.</Aviso>
      )}
      <Aviso>Queda cargada en <b>Hoy</b>. Después hay que ingresarla a Mercadería desde esa pantalla.</Aviso>
      <ErrorAccion estado={estado} error={accion.error} />
      {abierta(estado)
        ? <Botones estado={estado} puede={!loading} onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? '✔ Cargado en Hoy' : 'Cancelado'} />}
    </Tarjeta>
  );
};

const Reviso = ({ reviso, setReviso }) => (
  <label className="as-revise">
    <input type="checkbox" checked={reviso} onChange={(e) => setReviso(e.target.checked)} />
    <span><b>Tocá acá cuando lo hayas revisado:</b> el cliente, los kilos, los precios y el total. Una vez emitida la factura no se puede borrar ni editar: si hay un error se anula con una nota de crédito.</span>
  </label>
);

// Las boletas y la ficha tal como están ahora en la base, y la factura que sale de ahí.
const leerFactura = async (datos) => {
  const cliente = await leerUno('contactos', datos.clienteId);
  const boletas = [];
  for (const id of datos.boletaIds) {
    // Fila de Mi Reparto que todavía no es boleta propia: se arma desde el reparto, como en Facturación
    const rid = /^reparto_([^_]+)_/.exec(id)?.[1];
    const boleta = await leerUno('boletas_venta', id) || (rid ? filaRepartoDeId(id, await leerUno('repartos', rid), cliente) : null);
    if (boleta) boletas.push(boleta);
  }
  return prepararFactura({ datos, boletas, cliente });
};

const TarjetaFactura = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos } = accion;
  const [prep, setPrep] = useState(null);
  const [reviso, setReviso] = useState(false);

  // Se lee todo de la base al mostrarla: lo que se ve en la tarjeta es lo que de verdad se va a emitir.
  useEffect(() => {
    if (!abierta(estado) || prep) return undefined;
    let vivo = true;
    leerFactura(datos)
      .then((p) => { if (vivo) setPrep(p); })
      .catch((e) => {
        console.error(e);
        if (vivo) setPrep({ problema: 'No pude leer los datos. Probá de nuevo.' });
      });
    return () => { vivo = false; };
  }, [datos, estado, prep]);

  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      // Pudo pasar un rato desde que se armó: se lee otra vez y, si algo cambió, se muestra de nuevo en vez de emitir.
      const actual = await leerFactura(datos);
      if (actual.problema) throw new Error(actual.problema);
      if (facturaCambio(prep, actual)) throw new Error('los datos cambiaron desde que armé la factura. No se emitió nada: revisala de nuevo.');
      const { numero } = await ejecutarFactura(actual, GUARDAR);
      alCambiar(accion.id, { estado: 'ejecutada', resultado: { numero, tipo: actual.tipo } });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'No se guardó nada; probá de nuevo.' });
      setReviso(false); // lo que se vuelve a mostrar hay que revisarlo otra vez
      setPrep(null);
    }
  };

  const listo = prep && !prep.problema;
  return (
    <Tarjeta tipo="Factura" resumen={accion.resumen} estado={estado}>
      {!prep && abierta(estado) && <Aviso>Revisando las boletas y la ficha del cliente…</Aviso>}
      {prep?.problema && abierta(estado) && <Aviso rojo>{prep.problema}</Aviso>}
      {listo && (
        <>
          <Fila>
            <Dato etiqueta="Cliente">{prep.cliente.nombre}</Dato>
            <Dato etiqueta="Comprobante">{prep.tipo}</Dato>
          </Fila>
          <Productos>
            {prep.items.map((i, k) => (
              <Producto key={k} nombre={i.descripcion}
                chips={i.unidad === 'kg' ? [{ texto: kg(i.cantidad) }, { texto: `${formatCurrency(parseFloat(i.precioUnit) || 0)} /kg` }] : [{ texto: 'monto de la boleta' }]}
                subtotal={formatCurrency(i.prTotal)} />
            ))}
          </Productos>
          <Totales filas={[{ etiqueta: 'Subtotal', valor: formatCurrency(prep.subtotal) }, { etiqueta: `IVA ${String(prep.ivaPct).replace('.', ',')}%`, valor: formatCurrency(prep.iva) }, { etiqueta: 'Total', valor: formatCurrency(prep.total), fuerte: true }]} />
          <Aviso>El número de factura se asigna recién al emitir.</Aviso>
          {abierta(estado) && <Reviso reviso={reviso} setReviso={setReviso} />}
        </>
      )}
      <ErrorAccion estado={estado} error={accion.error} />
      {abierta(estado)
        ? <Botones estado={estado} puede={listo && reviso} textoConfirmar="Emitir factura" onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? `✔ ${formatearComprobante(accion.resultado?.tipo, accion.resultado?.numero)} emitida` : 'Cancelado'} />}
    </Tarjeta>
  );
};

const origenPrecio = (r) => ({
  ficha: { texto: 'precio de su lista' },
  ultimo: { texto: `último precio${r.conocido?.fecha ? ` (${r.conocido.fecha.split('-').reverse().join('/')})` : ''}` },
  indicado: { texto: 'precio que pusiste vos', tono: 'indicado' },
  falta: { texto: 'falta el precio', tono: 'alerta' },
}[r.fuente]);

const avisoPrecio = (r) => {
  const d = precioDistinto(r);
  if (!d) return null;
  return `${r.producto}: pusiste ${formatCurrency(r.precioKg)} y ${d.fuente === 'ficha' ? 'en su lista está a' : 'la última vez se cobró'} ${formatCurrency(d.antes)}. Son ${formatCurrency(Math.abs(d.diferencia))} ${d.diferencia > 0 ? 'más' : 'menos'} en ${kg(r.kg)}.`;
};

/** El precio por kg se escribe en la misma tarjeta, sin volver a pedirlo por el chat. */
const PrecioKg = ({ renglon, fijo, alCambiar }) => {
  const [texto, setTexto] = useState(renglon.precioKg > 0 ? renglon.precioKg.toLocaleString('es-AR') : '');
  return (
    <label className={`as-precio${renglon.precioKg > 0 ? '' : ' as-precio--falta'}`}>
      <span>$</span>
      <input inputMode="decimal" value={texto} disabled={fijo} placeholder="precio" size={8} aria-label={`Precio por kg de ${renglon.producto}`}
        onFocus={(e) => e.target.select()}
        onChange={(e) => { setTexto(e.target.value); alCambiar(Math.max(0, parseCurrencyValue(e.target.value))); }}
        onBlur={() => setTexto(renglon.precioKg > 0 ? renglon.precioKg.toLocaleString('es-AR') : '')} />
      <span>/kg</span>
    </label>
  );
};

// `alPedir(texto)` manda un mensaje al chat y `alCorregir()` deja escribiendo el cambio. Sin ellos la tarjeta anda igual, sin esos botones.
const TarjetaBoletaNueva = ({ accion, alCambiar, alPedir, alCorregir }) => {
  const { estado = 'pendiente', datos } = accion;
  const [ficha, setFicha] = useState(null); // { cliente } leído de la base, o { problema }
  const [reviso, setReviso] = useState(false);

  useEffect(() => {
    if (!abierta(estado) || ficha) return undefined;
    let vivo = true;
    leerUno('contactos', datos.clienteId)
      .then((cliente) => { if (vivo) setFicha({ cliente }); })
      .catch((e) => {
        console.error(e);
        if (vivo) setFicha({ problema: 'No pude leer la ficha del cliente. Probá de nuevo.' });
      });
    return () => { vivo = false; };
  }, [datos.clienteId, estado, ficha]);

  const prep = ficha && (ficha.problema ? ficha : prepararBoletaNueva({ datos, cliente: ficha.cliente }));

  const cambiarPrecio = (i, precioKg) => {
    setReviso(false); // con otro precio cambia el total: se revisa de nuevo
    alCambiar(accion.id, { datos: { ...datos, renglones: datos.renglones.map((r, k) => (k === i ? conPrecio(r, precioKg) : r)) } });
  };

  const confirmar = async () => {
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      const r = await ejecutarBoletaNueva(prep, GUARDAR);
      alCambiar(accion.id, { estado: 'ejecutada', resultado: r });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'No se guardó nada; probá de nuevo.' });
      setReviso(false);
      setFicha(null);
    }
  };

  // Solo si la persona lo toca: se lo pide al asistente, que pregunta el IVA y arma la tarjeta de la factura.
  const facturar = () => {
    const total = datos.renglones.reduce((s, r) => s + (r.subtotal ?? r.kg * r.precioKg), 0);
    alPedir(`Facturame la boleta de ${datos.cliente} del ${datos.fecha.split('-').reverse().join('/')} por ${formatCurrency(total)}`);
    alCambiar(accion.id, { facturaPedida: true });
  };

  const listo = prep && !prep.problema && !prep.falta;
  const filas = [];
  // Sin factura no hay IVA: el subtotal sería el mismo número que el total.
  if (listo && prep.facturar) filas.push({ etiqueta: 'Subtotal', valor: formatCurrency(prep.subtotal) }, { etiqueta: `IVA ${String(prep.ivaPct).replace('.', ',')}%`, valor: formatCurrency(prep.iva) });
  if (listo) filas.push({ etiqueta: 'Total', valor: formatCurrency(prep.facturar ? prep.totalFactura : prep.total), fuerte: true });
  return (
    <Tarjeta tipo={datos.facturar ? 'Boleta y factura nuevas' : 'Boleta nueva'} resumen={accion.resumen} estado={estado}>
      <Fila>
        <Dato etiqueta="Cliente">{datos.cliente}</Dato>
        <Dato etiqueta="Fecha">{datos.fecha}</Dato>
        {datos.facturar && <Dato etiqueta="Comprobante">{prep?.tipo || 'Factura'}</Dato>}
      </Fila>
      {!prep && abierta(estado) && <Aviso>Revisando la ficha del cliente…</Aviso>}
      {prep?.problema && abierta(estado) && <Aviso rojo>{prep.problema}</Aviso>}
      <Productos>
        {datos.renglones.map((r, k) => (
          <Producto key={k} nombre={r.producto}
            chips={[
              { texto: kg(r.kg) },
              abierta(estado)
                ? { campo: <PrecioKg renglon={r} fijo={estado === 'trabajando'} alCambiar={(n) => cambiarPrecio(k, n)} /> }
                : { texto: `${formatCurrency(r.precioKg)} /kg` },
              origenPrecio(r),
            ].filter(Boolean)}
            subtotal={r.precioKg > 0 ? formatCurrency(r.subtotal ?? r.kg * r.precioKg) : null} />
        ))}
      </Productos>
      {prep?.falta && abierta(estado) && <Aviso>{prep.falta}</Aviso>}
      {abierta(estado) && datos.renglones.map(avisoPrecio).filter(Boolean).map((t) => <Aviso key={t} rojo>{t}</Aviso>)}
      {listo && <Totales filas={filas} />}
      {listo && abierta(estado) && !alCorregir && <Aviso>¿Querés cambiar los kilos o un producto? Decímelo y armo la tarjeta de nuevo.</Aviso>}
      {listo && prep.facturar && abierta(estado) && <Reviso reviso={reviso} setReviso={setReviso} />}
      <ErrorAccion estado={estado} error={accion.error} />
      {estado === 'ejecutada' && accion.resultado?.facturaError && (
        <Aviso rojo>La factura NO se emitió: {accion.resultado.facturaError}. La boleta ya quedó creada; facturala desde Facturación.</Aviso>
      )}
      {abierta(estado)
        ? <Botones estado={estado} puede={listo && (!prep.facturar || reviso)} textoConfirmar={datos.facturar ? 'Crear boleta y emitir factura' : 'Crear boleta'} onConfirmar={confirmar} onCambiar={alCorregir} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? (accion.resultado?.numero ? `✔ Boleta creada y ${formatearComprobante(accion.resultado.tipo, accion.resultado.numero)} emitida` : '✔ Boleta creada') : 'Cancelado'} />}
      {estado === 'ejecutada' && !datos.facturar && alPedir && !accion.facturaPedida && (
        <button type="button" className="as-btn as-btn--no" onClick={facturar}>¿La facturo?</button>
      )}
    </Tarjeta>
  );
};

// Acciones simples: se muestra lo que se entendió en cajitas y se guarda al confirmar.
const SIMPLES = {
  pedido: {
    titulo: 'Pedido',
    cajas: (d) => [['Cliente', d.cliente], ['Para el día', d.fecha], ...(d.notas ? [['Notas', d.notas, { ancho: true }]] : [])],
    productos: (d) => d.renglones.map((r) => ({ nombre: r })),
    ejecutar: (d) => ejecutarPedido(d, GUARDAR),
    ok: () => '✔ Pedido cargado en Pedidos',
  },
  reparto: {
    titulo: 'Reparto',
    cajas: (d) => [['Día', d.fecha], ['Descripción', d.descripcion || '—']],
    productos: (d) => (d.pedidos.length ? d.pedidos.map((p) => ({ nombre: p.cliente, chips: [{ texto: 'pedido del día' }] })) : [{ nombre: 'Sin pedidos por ahora', chips: [] }]),
    ejecutar: (d) => ejecutarReparto(d, GUARDAR),
    ok: (r) => `✔ Reparto ${r?.numero} creado`,
  },
  deuda: {
    titulo: 'Deudas',
    cajas: (d) => [['Persona', d.persona], ['Movimiento', d.tipo === 'resta' ? 'Resta (pago)' : 'Suma', { tono: d.tipo }], ['Monto', formatCurrency(d.monto)], ['Fecha', d.fecha], ...(d.descripcion ? [['Detalle', d.descripcion, { ancho: true }]] : [])],
    ejecutar: (d) => ejecutarDeuda(d, GUARDAR),
    ok: () => '✔ Movimiento registrado en Deudas',
  },
  contacto: {
    titulo: 'Contacto',
    cajas: (d) => [['Nombre', d.nombre, { ancho: true }], ['Es', [d.roles.cliente && 'Cliente', d.roles.proveedor && 'Proveedor'].filter(Boolean).join(' y ')], ...(d.telefono ? [['Teléfono', d.telefono]] : []), ...(d.existenteId ? [['Ya existe', 'se le suma el rol']] : [])],
    ejecutar: (d) => ejecutarContacto(d, GUARDAR),
    ok: (r) => (r?.creado ? '✔ Contacto creado' : '✔ Contacto actualizado'),
  },
  gasto: {
    titulo: 'Gasto de la semana',
    cajas: (d) => [['Detalle', d.descripcion, { ancho: true }], ['Monto', formatCurrency(d.monto)], ['Fecha', d.fecha]],
    ejecutar: (d) => ejecutarGasto(d, GUARDAR),
    ok: () => '✔ Gasto registrado en Gestión semanal',
  },
  cheque: {
    titulo: 'Cheque',
    cajas: (d) => [['Librador', d.librador || '—'], ['Banco', d.banco || '—'], ['N° de cheque', d.nroCheque || '—'], ['Importe', formatCurrency(d.importe)], ['Fecha del cheque', d.fechaCheque || '—'], ['Recibido', d.fechaEntrada], ...(d.endosadoA ? [['Endosado a', d.endosadoA]] : [])],
    ejecutar: (d) => ejecutarCheque(d, GUARDAR),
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
  const productos = def.productos?.(datos);
  return (
    <Tarjeta tipo={def.titulo} resumen={accion.resumen} estado={estado}>
      <Fila>
        {def.cajas(datos).map(([k, v, o]) => <Dato key={k} etiqueta={k} ancho={o?.ancho} tono={o?.tono}>{v}</Dato>)}
      </Fila>
      {productos && <Productos>{productos.map((p, i) => <Producto key={i} nombre={p.nombre} chips={p.chips || []} />)}</Productos>}
      <ErrorAccion estado={estado} error={accion.error} />
      {abierta(estado)
        ? <Botones estado={estado} puede onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? def.ok(accion.resultado) : 'Cancelado'} />}
    </Tarjeta>
  );
};

const TarjetaAccionApp = ({ accion, alCambiar, alPedir, alCorregir }) => {
  if (accion.kind === 'arbol' && buscarAccion(accion.accion)?.formulario === 'persona') return <TarjetaPersona accion={accion} alCambiar={alCambiar} />;
  if (accion.kind === 'arbol' && buscarAccion(accion.accion)) return <TarjetaArbol accion={accion} alCambiar={alCambiar} />;
  if (accion.kind === 'boleta_nueva') return <TarjetaBoletaNueva accion={accion} alCambiar={alCambiar} alPedir={alPedir} alCorregir={alCorregir} />;
  if (SIMPLES[accion.kind]) return <TarjetaSimple accion={accion} alCambiar={alCambiar} def={SIMPLES[accion.kind]} />;
  if (accion.kind === 'mercaderia') return <TarjetaMercaderia accion={accion} alCambiar={alCambiar} />;
  if (accion.kind === 'factura') return <TarjetaFactura accion={accion} alCambiar={alCambiar} />;
  // El servidor puede saber hacer algo que esta página, si quedó abierta de antes, todavía no conoce: se avisa.
  return (
    <Tarjeta tipo="No se puede confirmar acá" resumen={accion.resumen} estado={accion.estado}>
      <Aviso rojo>No se guardó nada. Cerrá la página, volvé a abrirla y pedímelo de nuevo.</Aviso>
      {abierta(accion.estado) && <div className="as-botones"><button type="button" className="as-btn as-btn--no" onClick={() => alCambiar(accion.id, { estado: 'cancelada' })}>Entendido</button></div>}
    </Tarjeta>
  );
};

export default TarjetaAccionApp;
