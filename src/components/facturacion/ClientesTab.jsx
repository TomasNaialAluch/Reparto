import { useMemo, useState } from 'react';
import { useContactos } from '../../hooks/useContactos';
import { useProductosFacturacion } from '../../firebase/hooks';
import { useNotifications } from '../../hooks/useNotifications';
import NotificationContainer from '../NotificationContainer';
import ContactoFormModal from '../ContactoFormModal';
import { formatCurrency } from '../../utils/money';
import { fiscalDeContacto, faltantesParaFacturar, formatearCuit, leerPrecio, precioKgDe, AYUDA_IVA } from '../../utils/datosFiscales';

// "Clientes y precios": la ficha de Proveedores y Clientes es la ÚNICA fuente de clientes.
// Acá se ven y se completan sus datos para facturar y su precio por kg de cada producto.
export default function ClientesTab() {
  const contactosApi = useContactos();
  const { activos, loading, guardarPrecioKg } = contactosApi;
  const { productos } = useProductosFacturacion();
  const { notifications, removeNotification, showError, showSuccess } = useNotifications();
  const [busqueda, setBusqueda] = useState('');
  const [seleccionId, setSeleccionId] = useState(null);
  const [modal, setModal] = useState(null); // null | { contacto } (contacto null = nuevo)
  const [borradores, setBorradores] = useState({}); // productoId -> texto tipeado

  const clientes = useMemo(() => activos.filter((c) => c.roles?.cliente), [activos]);
  const filtrados = useMemo(() => {
    const q = busqueda.trim().toLowerCase();
    if (!q) return clientes;
    return clientes.filter((c) => [c.nombre, fiscalDeContacto(c).nroDoc, ...(c.alias || []), ...(c.etiquetas || [])].some((v) => String(v || '').toLowerCase().includes(q)));
  }, [clientes, busqueda]);

  // Siempre derivado de la lista en vivo: tras guardar se ven los datos frescos.
  const actual = seleccionId ? clientes.find((c) => c.id === seleccionId) : null;

  const seleccionar = (c) => { setSeleccionId(c.id); setBorradores({}); };

  const guardarPrecio = async (producto) => {
    const texto = borradores[producto.id];
    if (texto === undefined) return;
    const n = texto.trim() === '' ? 0 : leerPrecio(texto);
    if (Number.isNaN(n) || n < 0) { showError('Escribí el precio por kg con números, por ejemplo 10500.'); return; }
    try {
      await guardarPrecioKg(actual.id, producto.id, n, producto.descripcion);
      setBorradores((b) => { const { [producto.id]: _omit, ...resto } = b; return resto; });
      showSuccess(n > 0 ? `Precio de ${producto.descripcion} guardado` : `Precio de ${producto.descripcion} quitado`);
    } catch (e) {
      console.error(e);
      showError('No se pudo guardar el precio. Probá de nuevo.');
    }
  };

  const fiscal = actual ? fiscalDeContacto(actual) : null;
  const faltan = actual ? faltantesParaFacturar(actual) : [];

  return (
    <div className="fz-ancho-split">
      <div className="fz-barra" data-ir="fz-clientes-buscar">
        <input className="fz-input" type="search" aria-label="Buscar cliente" placeholder="Buscar cliente o CUIT"
          value={busqueda} onChange={(e) => setBusqueda(e.target.value)} />
        <span className="fz-suave">{clientes.length} {clientes.length === 1 ? 'cliente' : 'clientes'} en la ficha de Proveedores y Clientes</span>
        <span style={{ flex: 1 }} />
        <button type="button" className="fz-btn" onClick={() => setModal({ contacto: null })}>Nuevo cliente</button>
      </div>

      <div className="fz-split">
        <div className="fz-split__lista">
          {loading ? <div className="fz-vacio">Cargando…</div> : clientes.length === 0 ? (
            <div className="fz-vacio">
              Todavía no hay clientes en la ficha. Tocá "Nuevo cliente" para cargar el primero.
            </div>
          ) : (
            <table className="fz-tabla">
              <thead>
                <tr><th scope="col">Cliente</th><th scope="col">Documento</th><th scope="col">IVA</th><th scope="col">Precios por kg</th><th scope="col">Para facturar</th></tr>
              </thead>
              <tbody>
                {filtrados.map((c) => {
                  const f = fiscalDeContacto(c);
                  const faltaC = faltantesParaFacturar(c);
                  const nPrecios = Object.keys(c.precios || {}).length;
                  return (
                    <tr key={c.id} tabIndex={0} className={c.id === seleccionId ? 'fz-sel' : ''}
                      aria-selected={c.id === seleccionId}
                      onClick={() => seleccionar(c)}
                      onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); seleccionar(c); } }}>
                      <td><strong>{c.nombre}</strong></td>
                      <td className="fz-suave">{f.nroDoc ? `${f.tipoDoc} ${f.nroDoc}` : '—'}</td>
                      <td className="fz-suave">{f.condicionIVA}</td>
                      <td className="fz-suave">{nPrecios ? `${nPrecios} ${nPrecios === 1 ? 'producto' : 'productos'}` : 'Sin precios'}</td>
                      <td>{faltaC.length === 0
                        ? <span className="fz-etq fz-etq--ok">Listo</span>
                        : <span className="fz-etq fz-etq--falta">Falta {faltaC.join(' y ')}</span>}</td>
                    </tr>
                  );
                })}
                {filtrados.length === 0 && <tr><td colSpan={5} className="fz-vacio">No hay clientes con esa búsqueda.</td></tr>}
              </tbody>
            </table>
          )}
        </div>

        <aside className="fz-split__panel" aria-label="Detalle del cliente">
          {!actual ? (
            <div className="fz-panel fz-vacio">Elegí un cliente de la lista para ver sus datos para facturar y sus precios por kg.</div>
          ) : (
            <div className="fz-panel">
              <h2>{actual.nombre}</h2>
              <div className="fz-suave">{actual.contacto?.direccion || 'Sin dirección cargada'}</div>

              <div className="fz-lbl">Datos para facturar</div>
              <div>{fiscal.nroDoc ? `${fiscal.tipoDoc} ${formatearCuit(fiscal.nroDoc)}` : 'Sin CUIT cargado'} · {fiscal.condicionIVA}</div>
              <div className="fz-suave">{AYUDA_IVA[fiscal.condicionIVA]}</div>
              {fiscal.domicilioFiscal && <div className="fz-suave">Domicilio fiscal: {fiscal.domicilioFiscal}</div>}
              {faltan.length > 0 && (
                <div className="fz-aviso">Para poder facturarle falta: <strong>{faltan.join(' y ')}</strong>. Completalo en la ficha.</div>
              )}
              <div style={{ marginTop: 10 }}>
                <button type="button" className="fz-btn fz-btn--sec" onClick={() => setModal({ contacto: actual })}>Editar ficha</button>
              </div>

              <div className="fz-lbl">Precio por kg de este cliente</div>
              {productos.length === 0 ? (
                <div className="fz-suave">Primero cargá productos en la solapa Productos.</div>
              ) : (
                <table className="fz-tabla">
                  <thead><tr><th scope="col">Producto</th><th scope="col" className="fz-der">$ por kg</th><th scope="col"><span className="visually-hidden">Guardar</span></th></tr></thead>
                  <tbody>
                    {productos.map((p) => {
                      const guardado = precioKgDe(actual, p.id);
                      const valor = borradores[p.id] ?? (guardado ?? '');
                      const cambio = borradores[p.id] !== undefined;
                      return (
                        <tr key={p.id}>
                          <td>{p.descripcion}</td>
                          <td className="fz-der">
                            <input className="fz-precio" inputMode="decimal" aria-label={`Precio por kg de ${p.descripcion}`}
                              placeholder="Sin precio" value={valor}
                              onChange={(e) => setBorradores((b) => ({ ...b, [p.id]: e.target.value }))}
                              onKeyDown={(e) => { if (e.key === 'Enter') guardarPrecio(p); }} />
                          </td>
                          <td>{cambio && <button type="button" className="fz-btn" onClick={() => guardarPrecio(p)}>Guardar</button>}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
              {productos.length > 0 && <div className="fz-suave" style={{ marginTop: 6, fontSize: '.85rem' }}>
                {Object.keys(actual.precios || {}).length > 0 && `Último precio guardado: ${formatCurrency(Math.max(0, ...Object.values(actual.precios).map((x) => x.precioKg || 0)))} por kg (el más alto).`}
              </div>}
            </div>
          )}
        </aside>
      </div>

      {modal && (
        <ContactoFormModal
          etiquetasUsadas={[...new Set(activos.flatMap((c) => c.etiquetas || []))]}
          contacto={modal.contacto}
          rolesIniciales={{ proveedor: false, cliente: true }}
          titulo="Nuevo cliente"
          variante="facturacion"
          buscarExacto={contactosApi.buscarExacto}
          buscarParecidos={contactosApi.buscarParecidos}
          crearContacto={contactosApi.crearContacto}
          actualizarContacto={contactosApi.actualizarContacto}
          onClose={() => setModal(null)}
          onGuardado={(r) => setSeleccionId(r.id)}
        />
      )}
      <NotificationContainer notifications={notifications} onRemove={removeNotification} />
    </div>
  );
}
