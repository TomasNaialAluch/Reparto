import { useEffect, useMemo, useRef, useState } from 'react';
import { useBoletasVenta } from '../../../hooks/useBoletasVenta';
import { useVendedores } from '../../../hooks/useVendedores';
import { CANALES, coincideVenta, ventaDe } from '../../../utils/vendedores';
import EtiquetaVendedor from '../../contactos/EtiquetaVendedor';
import FiltrosVenta from '../../contactos/FiltrosVenta';
import { BoletaYaFacturadaError, corregirVenta } from '../../../acciones/boletas';
import { usePuede } from '../../../contexts/FirebaseContext';
import { useRepartosRecientes } from '../../../hooks/useRepartosRecientes';
import { useProductosFacturacion } from '../../../firebase/hooks';
import { useContactos } from '../../../hooks/useContactos';
import { useNotifications } from '../../../hooks/useNotifications';
import NotificationContainer from '../../NotificationContainer';
import { formatCurrency } from '../../../utils/money';
import { coincideBoleta } from '../../../utils/buscarBoletas';
import { listaDeBoletas, estaFacturada, estaAnulada, motivoNoFacturable, motivoNoEditable, motivoNoAnulableBoleta, motivoNoBorrable, avisoYaEnviada } from '../../../utils/boletasVenta';
import { renglonesDeBoleta } from '../../../utils/armadoBoleta';
import { ajustesDeBoleta, esDeCuenta, rotuloAjuste } from '../../../utils/ajustesBoleta';
import { fiscalDeContacto, formatearCuit } from '../../../utils/datosFiscales';
import { formatearComprobante } from '../constants';
import FacturaWindow from '../facturas/FacturaWindow';
import FacturasTaskbar from '../facturas/FacturasTaskbar';
import useFacturaWindows from '../facturas/useFacturaWindows';
import FacturarBoletaForm from './FacturarBoletaForm';
import NuevaBoletaForm from './NuevaBoletaForm';
import ConfirmarBoletaModal from './ConfirmarBoletaModal';
import { imprimirComprobante } from './imprimirComprobante';
import VistaComprobanteModal from './VistaComprobanteModal';
import { actividadDeClientes } from '../../../utils/buscarClientes';
import Paginador, { usePaginas } from '../Paginador';

const fechaCorta = (f) => {
  if (!f) return '—';
  const [y, m, d] = String(f).slice(0, 10).split('-');
  return d && m ? `${d}/${m}/${y}` : String(f);
};

/** Una fila de Mi Reparto que todavía no es boleta: el vendedor sale de la ficha y el canal es Reparto. */
const esSoloFila = (b) => Boolean(b.soloMonto) && !b.createdAt;

// "Boletas de venta": lo que La Trinidad le lleva a un cliente. NO es la boleta de ingreso del proveedor.
const POR_TANDA = 15;

export default function BoletasTab() {
  const { boletas, loading, crearBoleta, cargarKilos, emitirFactura, hayMasFacturadas, verMasFacturadas, editarBoleta, anularBoleta, borrarBoleta } = useBoletasVenta();
  const { repartos } = useRepartosRecientes(undefined, { activo: usePuede()('reparto') });
  const { productos } = useProductosFacturacion();
  const contactosApi = useContactos();
  const { notifications, removeNotification, showError, showSuccess } = useNotifications();
  const { ventanas, abrirVentana, cerrarVentana, minimizarVentana, restaurarVentana, enfocarVentana } = useFacturaWindows();

  const [filtro, setFiltro] = useState('sin'); // 'sin' | 'facturadas' | 'todas'
  const [busqueda, setBusqueda] = useState('');
  const [venta, setVenta] = useState({ vendedor: '', canal: '' });
  const { activos: vendedores, vendedorDe } = useVendedores();
  const [marcadas, setMarcadas] = useState(() => new Set());
  const [seleccionId, setSeleccionId] = useState(null);
  const [confirmando, setConfirmando] = useState(null); // { tipo: 'anular' | 'borrar', boleta }
  const [vistaComprobante, setVistaComprobante] = useState(null); // la boleta que se está mirando

  const clientes = useMemo(() => contactosApi.activos.filter((c) => c.roles?.cliente), [contactosApi.activos]);
  const filas = useMemo(() => listaDeBoletas(repartos, boletas).map((b) => {
    // Une la boleta con la ficha: por id si ya lo tiene, o por nombre (Mi Reparto solo guarda el nombre).
    const ficha = b.clienteId ? clientes.find((c) => c.id === b.clienteId) : contactosApi.buscarExacto(b.clienteNombre);
    return { ...b, clienteId: b.clienteId || (ficha?.roles?.cliente ? ficha.id : null), venta: ventaDe(b, ficha) };
  }), [repartos, boletas, clientes, contactosApi]);

  const actividad = useMemo(() => actividadDeClientes(filas), [filas]);
  const crearCliente = async (nombre) => contactosApi.crearContacto(nombre, { proveedor: false, cliente: true });

  const cuentas = useMemo(() => ({
    sin: filas.filter((b) => !estaFacturada(b) && !estaAnulada(b)).length,
    fac: filas.filter(estaFacturada).length,
  }), [filas]);

  const visibles = useMemo(() => {
    return filas.filter((b) => (filtro === 'todas' || (filtro === 'sin' ? !estaFacturada(b) && !estaAnulada(b) : estaFacturada(b)))
      && coincideBoleta(b, busqueda) && coincideVenta(b.venta, venta));
  }, [filas, filtro, busqueda, venta]);

  // La lista va de a POR_TANDA filas por página. Al cambiar de filtro o de búsqueda vuelve a la primera.
  // En la última página cargada, "Siguiente" trae más de la base.
  const hayMasEnBase = hayMasFacturadas && filtro !== 'sin';
  const pag = usePaginas({ cantidad: visibles.length, porPagina: POR_TANDA, hayMas: hayMasEnBase, pedirMas: verMasFacturadas, reinicio: `${filtro}|${busqueda}|${venta.vendedor}|${venta.canal}` });
  const enPantalla = visibles.slice(pag.desde, pag.hasta);

  const actual = seleccionId ? filas.find((b) => b.id === seleccionId) : null;

  // En pantallas angostas el detalle queda debajo de la lista, fuera de la vista: al tocar una fila se lo trae.
  const panelRef = useRef(null);
  useEffect(() => {
    if (seleccionId && window.matchMedia?.('(max-width: 1100px)').matches) {
      panelRef.current?.scrollIntoView?.({ behavior: 'smooth', block: 'start' });
    }
  }, [seleccionId]);
  const fichaDe = (b) => (b?.clienteId ? clientes.find((c) => c.id === b.clienteId) : null);

  // Tecla "-" minimiza la ventana al frente (mismo atajo que en Facturas), sin robarla de un campo de texto.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== '-') return;
      const tag = document.activeElement?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const activas = ventanas.filter((v) => !v.minimized);
      if (!activas.length) return;
      e.preventDefault();
      minimizarVentana(activas.reduce((a, b) => (b.zIndex > a.zIndex ? b : a)).key);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [ventanas, minimizarVentana]);

  const alternarMarca = (id) => setMarcadas((m) => { const n = new Set(m); if (n.has(id)) n.delete(id); else n.add(id); return n; });

  const abrirFacturar = (ids) => {
    const elegidas = ids.map((id) => filas.find((b) => b.id === id)).filter(Boolean);
    const motivo = elegidas.map(motivoNoFacturable).find(Boolean);
    if (motivo) { showError(motivo); return; }
    abrirVentana(null, { vista: 'facturar', clave: `facturar:${[...ids].sort().join('+')}`, boletaIds: ids });
  };

  const emitir = async (ventana, boletasVentana, datos) => {
    try {
      const { numero } = await emitirFactura({ boletas: boletasVentana, facturaBase: datos });
      showSuccess(`Factura ${formatearComprobante(datos.tipo, numero)} emitida`);
      setMarcadas(new Set());
      cerrarVentana(ventana.key);
    } catch (e) {
      if (e instanceof BoletaYaFacturadaError) throw e; // la ventana muestra el aviso y queda abierta
      console.error(e);
      throw new Error('No se pudo emitir la factura. No se guardó nada; probá de nuevo.');
    }
  };

  /** Los precios elegidos van a la ficha después de la boleta: si fallan, la boleta ya quedó y no hay que repetirla. */
  const guardarPrecios = async ({ clienteId, precios = [] } = {}) => {
    if (!clienteId || !precios.length) return;
    try {
      for (const p of precios) await contactosApi.guardarPrecioKg(clienteId, p.productoId, p.precioKg, p.producto);
      showSuccess(precios.length === 1 ? 'Precio guardado en la ficha del cliente' : `${precios.length} precios guardados en la ficha del cliente`);
    } catch (e) {
      console.error(e);
      showError('La boleta quedó guardada, pero los precios no se guardaron en la ficha. No la hagas de nuevo: cargalos en Clientes y precios.');
    }
  };

  const guardarNueva = async (ventana, datos, ficha) => {
    if (ventana.editarId) {
      await editarBoleta(ventana.editarId, datos);
      await guardarPrecios(ficha);
      showSuccess('Boleta editada');
      cerrarVentana(ventana.key);
      setSeleccionId(ventana.editarId);
      return;
    }
    if (ventana.boletaId) {
      const base = filas.find((b) => b.id === ventana.boletaId);
      await cargarKilos(ventana.boletaId, { ...datos, origen: 'reparto', repartoId: base?.repartoId, itemRepartoId: base?.itemRepartoId });
      await guardarPrecios(ficha);
      showSuccess('Kilos cargados en la boleta');
      cerrarVentana(ventana.key);
      setSeleccionId(ventana.boletaId);
      return;
    }
    const id = await crearBoleta(datos);
    await guardarPrecios(ficha);
    showSuccess('Boleta de venta guardada');
    cerrarVentana(ventana.key);
    setSeleccionId(id);
    setFiltro('sin');
  };

  const inicialKilos = (id) => {
    const b = filas.find((x) => x.id === id);
    return b ? { clienteId: fichaDe(b)?.id || '', fecha: b.fecha, aviso: `Boleta de Mi Reparto por ${formatCurrency(b.total)}. Al cargar los kilos, el total pasa a ser kilos × precio por kg y reemplaza ese monto.` } : null;
  };

  const abrirEdicion = (b) => {
    const motivo = motivoNoEditable(b);
    if (motivo) { showError(motivo); return; }
    abrirVentana(null, { vista: 'nueva', clave: `editar:${b.id}`, editarId: b.id });
  };
  const inicialEdicion = (id) => {
    const b = filas.find((x) => x.id === id);
    if (!b) return null;
    const renglones = renglonesDeBoleta(b, productos);
    return { clienteId: b.clienteId || fichaDe(b)?.id || null, fecha: b.fecha, renglones, ...ajustesDeBoleta(b), editando: true, aviso: avisoYaEnviada(b) || null };
  };
  const confirmar = (tipo, b) => {
    const motivo = tipo === 'anular' ? motivoNoAnulableBoleta(b) : motivoNoBorrable(b);
    if (motivo) { showError(motivo); return; }
    setConfirmando({ tipo, boleta: b });
  };

  const cambiarVenta = async (b, cambios) => {
    try { await corregirVenta(b.id, cambios); showSuccess('Guardado. La boleta y el total quedan igual.'); } catch (e) { console.error(e); showError(e.message || 'No se pudo guardar. Probá de nuevo.'); }
  };

  const abiertas = ventanas.filter((v) => !v.minimized);
  const minimizadas = ventanas.filter((v) => v.minimized);
  const etiqueta = (v) => (v.editarId ? 'Editar boleta' : v.vista === 'nueva' && v.boletaId ? 'Cargar kilos' : v.vista === 'nueva' ? 'Nueva boleta de venta' : `Facturar · ${filas.find((b) => b.id === v.boletaIds?.[0])?.clienteNombre || 'boletas'}`);

  return (
    <div className="fz-ancho-split">
      <div className="fz-barra" data-ir="boletas-buscar">
        <input className="fz-input" type="search" aria-label="Buscar por cliente o monto" placeholder="Buscar por cliente o monto"
          value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        {[['sin', `Sin facturar (${cuentas.sin})`], ['facturadas', `Facturadas`], ['todas', 'Todas']].map(([k, t]) => (
          <button key={k} type="button" className={`fz-btn ${filtro === k ? '' : 'fz-btn--sec'}`} aria-pressed={filtro === k} onClick={() => setFiltro(k)}>{t}</button>
        ))}
        <span style={{ flex: 1 }} />
        <button type="button" data-ir="boleta-nueva" className="fz-btn-nueva" onClick={() => abrirVentana(null, { vista: 'nueva', clave: 'nueva-boleta' })}>
          <span className="fz-btn-nueva__mas" aria-hidden="true"><svg width="16" height="16" viewBox="0 0 16 16"><path d="M8 2v12M2 8h12" stroke="currentColor" strokeWidth="2.4" strokeLinecap="square" /></svg></span>
          <span className="fz-btn-nueva__txt">Nueva boleta de venta</span>
        </button>
        <button type="button" className="fz-btn" disabled={marcadas.size === 0} onClick={() => abrirFacturar([...marcadas])}>
          Facturar las {marcadas.size} seleccionadas…
        </button>
      </div>

      <div className="vd-filtros" role="group" aria-label="Filtrar boletas"><FiltrosVenta filtro={venta} onCambiar={setVenta} vendedores={vendedores} /></div>
      <p className="fz-suave" style={{ margin: '0 0 8px' }}>Se muestran las boletas sin facturar y las de los últimos 45 días. Para buscar facturas más viejas usá "Facturas emitidas".</p>
      <div className="fz-split">
        <div className="fz-split__lista">
          {loading ? <div className="fz-vacio">Cargando…</div> : visibles.length === 0 ? (
            <div className="fz-vacio">{filtro === 'sin' ? 'No hay boletas de venta sin facturar.' : 'No hay boletas para mostrar.'}</div>
          ) : (
            <>
            <table className="fz-tabla">
              <caption className="visually-hidden">Boletas de venta</caption>
              <thead><tr>
                <th scope="col"><span className="visually-hidden">Elegir</span></th>
                <th scope="col">Fecha</th><th scope="col">Cliente</th><th scope="col">Detalle</th>
                <th scope="col" className="fz-der">Total</th><th scope="col">Estado</th><th scope="col"><span className="visually-hidden">Acción</span></th>
              </tr></thead>
              <tbody>
                {enPantalla.map((b) => {
                  const fac = estaFacturada(b);
                  const anu = estaAnulada(b);
                  return (
                    <tr key={b.id} className={`${b.id === seleccionId ? 'fz-sel' : ''}${anu ? ' fz-anulada' : ''}`} tabIndex={0} aria-selected={b.id === seleccionId}
                      onClick={() => setSeleccionId(b.id)}
                      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); setSeleccionId(b.id); } }}>
                      <td onClick={(e) => e.stopPropagation()}>
                        <input type="checkbox" aria-label={`Elegir boleta de ${b.clienteNombre}`} disabled={fac || anu} checked={marcadas.has(b.id)} onChange={() => alternarMarca(b.id)} />
                      </td>
                      <td>{fechaCorta(b.fecha)}</td>
                      <td><strong>{b.clienteNombre}</strong>{b.venta.vendedorId && <div style={{ marginTop: 3 }}><EtiquetaVendedor vendedor={vendedorDe(b.venta.vendedorId)} titulo="Vendedor" /></div>}</td>
                      <td className="fz-suave">{b.renglones?.length ? b.renglones.map((r) => `${r.producto} ${r.kg} kg`).join(', ') : 'Desde Mi Reparto (solo monto)'}</td>
                      <td className="fz-der">{formatCurrency(b.total)}</td>
                      <td>{anu ? <span className="fz-etq fz-etq--anulada">Anulada</span> : fac
                        ? <span className="fz-etq fz-etq--ok">Facturada {b.factura.numero != null ? formatearComprobante(b.factura.tipo, b.factura.numero) : ''}</span>
                        : <span className="fz-etq fz-etq--falta">Sin facturar</span>}</td>
                      <td onClick={(e) => e.stopPropagation()}>
                        {anu ? <button type="button" className="fz-btn fz-btn--sec" onClick={() => setSeleccionId(b.id)}>Ver</button> : fac
                          ? <button type="button" className="fz-btn fz-btn--sec" onClick={() => setSeleccionId(b.id)}>Ver factura</button>
                          : <button type="button" className="fz-btn" onClick={() => abrirFacturar([b.id])}>Facturar…</button>}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <Paginador pag={pag} cantidad={visibles.length} nombre="boletas" />
            </>
          )}
        </div>

        <aside ref={panelRef} className="fz-split__panel" aria-label="Detalle de la boleta">
          {!actual ? <div className="fz-panel fz-vacio">Elegí una boleta para ver el detalle.</div> : (
            <div className="fz-panel">
              <span className="fz-etq fz-etq--info">Boleta de venta · no es la boleta de ingreso</span>
              <h2 style={{ marginTop: 8 }}>{actual.clienteNombre}</h2>
              <div className="fz-suave">{fechaCorta(actual.fecha)} · {actual.origen === 'reparto' ? 'Desde Mi Reparto' : 'Creada en Facturación'}</div>

              {!estaAnulada(actual) && (
                <div className="vd-filtros" style={{ margin: '10px 0 0' }} role="group" aria-label="De quién es esta venta" title={esSoloFila(actual) ? 'Sale de la ficha del cliente. Se puede cambiar cuando tenga los kilos o la factura.' : undefined}>
                  <label>Vendedor
                    <select className="vd-sel" value={actual.venta.vendedorId || ''} disabled={esSoloFila(actual)} onChange={(e) => cambiarVenta(actual, { vendedorId: e.target.value })}>
                      {!actual.venta.vendedorId && <option value="">Sin vendedor</option>}
                      {vendedores.map((v) => <option key={v.id} value={v.id}>{v.nombre}</option>)}
                      {actual.venta.vendedorId && !vendedores.some((v) => v.id === actual.venta.vendedorId) && <option value={actual.venta.vendedorId}>{vendedorDe(actual.venta.vendedorId)?.nombre || 'Otro'}</option>}
                    </select>
                  </label>
                  <label>Canal
                    <select className="vd-sel" value={actual.venta.canal} disabled={esSoloFila(actual)} onChange={(e) => cambiarVenta(actual, { canal: e.target.value })}>
                      {Object.entries(CANALES).map(([k, t]) => <option key={k} value={k}>{t}</option>)}
                    </select>
                  </label>
                </div>
              )}
              {estaAnulada(actual) && (
                <div className="fz-aviso" style={{ background: '#eceff1', borderLeftColor: '#6b7280' }}>
                  <strong>Anulada</strong>{actual.anuladaPor ? ` por ${actual.anuladaPor}` : ''}{actual.anuladaEn ? ` el ${new Date(actual.anuladaEn).toLocaleDateString('es-AR')}` : ''}. Motivo: {actual.motivoAnulacion || '—'}. No suma a los totales.
                </div>
              )}
              <div className="fz-acciones-comprobante" role="group" aria-label="Comprobante no fiscal">
                <button type="button" className="fz-btn fz-btn--sec" onClick={() => imprimirComprobante(actual, { ficha: fichaDe(actual) }).catch(console.error)}
                  title="Imprime el comprobante en media hoja, en blanco y negro">Imprimir comprobante</button>
                <button type="button" className="fz-btn fz-btn--sec" onClick={() => setVistaComprobante(actual)}
                  title="Mirá cómo queda el comprobante para imprimir, WhatsApp, mail y link">Ver comprobante</button>
              </div>
              <div className="fz-acciones-comprobante" role="group" aria-label="Cambiar la boleta">
                <button type="button" className="fz-btn fz-btn--sec" disabled={Boolean(motivoNoEditable(actual))} title={motivoNoEditable(actual) || 'Cambiar cliente, renglones, kilos, precios o fecha'} onClick={() => abrirEdicion(actual)}>Editar</button>
                <button type="button" className="fz-btn fz-btn--sec" disabled={Boolean(motivoNoAnulableBoleta(actual))} title={motivoNoAnulableBoleta(actual) || 'Queda marcada como anulada y no suma a los totales'} onClick={() => confirmar('anular', actual)}>Anular</button>
                <button type="button" className="fz-btn fz-btn--sec" disabled={Boolean(motivoNoBorrable(actual))} title={motivoNoBorrable(actual) || 'Solo para errores: se borra del todo'} onClick={() => confirmar('borrar', actual)}>Borrar</button>
              </div>

              <div className="fz-lbl">Detalle</div>
              {actual.renglones?.length ? (
                <table className="fz-tabla"><tbody>
                  {actual.renglones.map((r, i) => <tr key={i}><td>{r.producto}</td><td>{r.kg} kg × {formatCurrency(r.precioKg)}</td><td className="fz-der">{formatCurrency(r.subtotal)}</td></tr>)}
                  {(actual.ajustes || []).filter((a) => !esDeCuenta(a)).map((a, i) => <tr key={`a${i}`}><td colSpan={2}>{rotuloAjuste(a)}</td><td className="fz-der">{a.monto < 0 ? '−' : '+'}{formatCurrency(Math.abs(a.monto))}</td></tr>)}
                  <tr><td colSpan={2}><strong>Total</strong></td><td className="fz-der"><strong>{formatCurrency(actual.total)}</strong></td></tr>
                  {(actual.ajustes || []).filter(esDeCuenta).map((a, i) => <tr key={`c${i}`}><td colSpan={2}>{rotuloAjuste(a)} <span className="fz-suave">(no va a la factura)</span></td><td className="fz-der">{a.monto < 0 ? '−' : '+'}{formatCurrency(Math.abs(a.monto))}</td></tr>)}
                  {actual.aPagar != null && <tr><td colSpan={2}><strong>Total a pagar</strong></td><td className="fz-der"><strong>{formatCurrency(actual.aPagar)}</strong></td></tr>}
                </tbody></table>
              ) : (
                <div>
                  Total de la boleta: <strong>{formatCurrency(actual.total)}</strong>
                  <div className="fz-aviso">Esta boleta no tiene kilos cargados: Mi Reparto guarda solo el monto. Se puede facturar así, en un único renglón por el monto, o cargar primero los kilos de cada producto.</div>
                  {!estaFacturada(actual) && (fichaDe(actual)
                    ? <button type="button" className="fz-btn fz-btn--sec" onClick={() => abrirVentana(null, { vista: 'nueva', clave: `kilos:${actual.id}`, boletaId: actual.id })}>Cargar los kilos…</button>
                    : <div className="fz-suave">Para cargar kilos, el cliente tiene que estar en la ficha.</div>)}
                </div>
              )}

              <div className="fz-lbl">Datos fiscales (de la ficha)</div>
              {fichaDe(actual) ? (
                <div>{fiscalDeContacto(fichaDe(actual)).nroDoc ? `${fiscalDeContacto(fichaDe(actual)).tipoDoc} ${formatearCuit(fiscalDeContacto(fichaDe(actual)).nroDoc)}` : 'Sin CUIT'} · {fiscalDeContacto(fichaDe(actual)).condicionIVA}</div>
              ) : <div className="fz-aviso">No encontré a este cliente en la ficha de Proveedores y Clientes. Cargalo como cliente en <em>Clientes y precios</em> con el mismo nombre.</div>}

              {estaAnulada(actual) ? null : estaFacturada(actual)
                ? <div className="fz-aviso" style={{ background: '#e8f5ec', borderLeftColor: '#1b5e3a' }}>Facturada: <strong>{formatearComprobante(actual.factura.tipo, actual.factura.numero)}</strong>. No se puede facturar de nuevo.</div>
                : <div className="fz-aviso"><strong>Sin factura todavía.</strong> Al tocar Facturar vas a ver un resumen para revisar. Nada se emite hasta que lo confirmes.</div>}
              {!estaFacturada(actual) && !estaAnulada(actual) && <div style={{ marginTop: 12 }}><button type="button" className="fz-btn" onClick={() => abrirFacturar([actual.id])}>Facturar esta boleta…</button></div>}
            </div>
          )}
        </aside>
      </div>

      {abiertas.map((v, i) => {
        const delas = (v.boletaIds || []).map((id) => filas.find((b) => b.id === id)).filter(Boolean);
        const cliente = fichaDe(delas[0]);
        return (
          <FacturaWindow key={v.key} titulo={etiqueta(v)} subtitulo={v.vista === 'nueva' ? 'Boleta de venta' : 'Emitir factura'}
            ancho={v.vista === 'nueva' ? 'min(1120px, 96vw)' : undefined} zIndex={v.zIndex} offset={i * 18} onFocus={() => enfocarVentana(v.key)} onMinimize={() => minimizarVentana(v.key)} onClose={() => cerrarVentana(v.key)}>
            {v.vista === 'nueva' && (
              <NuevaBoletaForm clientes={clientes} cargandoClientes={contactosApi.loading} productos={productos} actividad={actividad} onCrearCliente={crearCliente} inicial={v.editarId ? inicialEdicion(v.editarId) : v.boletaId ? inicialKilos(v.boletaId) : null} onGuardar={(d, ficha) => guardarNueva(v, d, ficha)} onCancelar={() => cerrarVentana(v.key)} />
            )}
            {v.vista === 'facturar' && (
              <FacturarBoletaForm boletas={delas} cliente={cliente}
                onEmitir={(datos) => emitir(v, delas, datos)} onCancelar={() => cerrarVentana(v.key)} />
            )}
          </FacturaWindow>
        );
      })}
      {vistaComprobante && <VistaComprobanteModal boleta={vistaComprobante} ficha={fichaDe(vistaComprobante)} onCerrar={() => setVistaComprobante(null)} />}
      {confirmando && (
        <ConfirmarBoletaModal key={`${confirmando.tipo}:${confirmando.boleta.id}`} boleta={confirmando.boleta}
          titulo={confirmando.tipo === 'anular' ? 'Anular esta boleta' : 'Borrar esta boleta'}
          explicacion={confirmando.tipo === 'anular'
            ? 'Queda en la lista marcada como anulada, no suma a los totales y no se puede facturar.'
              + (confirmando.boleta.pedidoId ? ' El pedido de donde salió vuelve a quedar disponible para pasar a boleta.' : '')
            : 'Se borra del todo y no se puede deshacer. Una boleta facturada no se borra.'
              + (confirmando.boleta.pedidoId ? ' El pedido de donde salió vuelve a quedar disponible.' : '')}
          aviso={avisoYaEnviada(confirmando.boleta)} peligro={confirmando.tipo === 'borrar'} pedirMotivo={confirmando.tipo !== 'borrar'}
          textoBoton={confirmando.tipo === 'anular' ? 'Anular boleta' : 'Borrar boleta'}
          onConfirmar={(motivo) => (confirmando.tipo === 'anular' ? anularBoleta : borrarBoleta)(confirmando.boleta.id, motivo)}
          onCerrar={(hecho) => { if (hecho) showSuccess(confirmando.tipo === 'anular' ? 'Boleta anulada' : 'Boleta borrada'); setConfirmando(null); }} />
      )}
      <FacturasTaskbar minimizadas={minimizadas} getLabel={etiqueta} onRestaurar={restaurarVentana} onCerrar={cerrarVentana} />
      <NotificationContainer notifications={notifications} onRemove={removeNotification} />
    </div>
  );
}
