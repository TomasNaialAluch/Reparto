import { useState } from 'react';
import { useProductosFacturacion } from '../../firebase/hooks';
import { useNotifications } from '../../hooks/useNotifications';
import NotificationContainer from '../NotificationContainer';
import Breadcrumb from './Breadcrumb';
import ProductosList from './productos/ProductosList';
import ProductoDetalle from './productos/ProductoDetalle';
import ProductoForm from './productos/ProductoForm';
import CargaMasivaProductos from './productos/CargaMasivaProductos';
import OrdenarProductos from './productos/OrdenarProductos';
import UnificarProductos from './productos/UnificarProductos';
import { registrarActividad } from '../../hooks/useActividadFacturacion';

export default function ProductosTab() {
  const { productos, loading, addProducto, addProductos, updateProducto, aplicarOrden } = useProductosFacturacion();
  const { notifications, removeNotification, showError, showSuccess } = useNotifications();
  const [cargandoVarios, setCargandoVarios] = useState(false);
  const [ordenando, setOrdenando] = useState(false);
  const [unificando, setUnificando] = useState(false);
  const sinNumero = productos.filter((p) => p.codigo == null).length;
  const [vista, setVista] = useState('lista'); // 'lista' | 'ver' | 'form'
  const [productoId, setProductoId] = useState(null);

  // Mismo patrón que ClientesTab: se guarda el id y se deriva de la lista en vivo.
  const productoActual = productoId ? productos.find(p => p.id === productoId) : null;

  const irALista = () => {
    setVista('lista');
    setProductoId(null);
  };

  const abrirNuevo = () => {
    setProductoId(null);
    setVista('form');
  };

  const abrirProducto = (producto) => {
    setProductoId(producto.id);
    setVista('ver');
  };

  const editarProductoActual = () => setVista('form');

  const cancelarForm = () => {
    setVista(productoId ? 'ver' : 'lista');
  };

  const handleGuardar = async (data) => {
    if (productoId) {
      await updateProducto(productoId, data);
      setVista('ver');
    } else {
      const nuevoId = await addProducto(data);
      setProductoId(nuevoId);
      setVista('ver');
    }
  };

  const breadcrumbItems = [
    { label: 'Productos', view: 'lista' },
    ...(vista === 'ver' ? [{ label: productoActual?.descripcion || 'Producto', view: 'ver' }] : []),
    ...(vista === 'form' && productoId ? [
      { label: productoActual?.descripcion || 'Producto', view: 'ver' },
      { label: 'Editar', view: 'form' },
    ] : []),
    ...(vista === 'form' && !productoId ? [{ label: 'Nuevo Producto', view: 'form' }] : []),
  ];

  const handleBreadcrumbNav = (item) => {
    if (item.view === 'lista') irALista();
    else if (item.view === 'ver') setVista('ver');
  };

  return (
    <div>
      <Breadcrumb items={breadcrumbItems} onNavigate={handleBreadcrumbNav} />

      {vista === 'lista' && (
        <div style={{ marginBottom: 12 }}>
          <button type="button" className="fz-btn fz-btn--sec" onClick={() => setCargandoVarios((v) => !v)} aria-expanded={cargandoVarios}>Cargar varios a la vez</button>
          <button type="button" data-ir="productos-unir" className="fz-btn fz-btn--sec" style={{ marginLeft: 8 }} onClick={() => setUnificando((v) => !v)} aria-expanded={unificando}>Unificar repetidos</button>
          {sinNumero > 0 && <button type="button" className="fz-btn" style={{ marginLeft: 8 }} onClick={() => setOrdenando((v) => !v)} aria-expanded={ordenando}>Ordenar los {sinNumero} sin número</button>}
        </div>
      )}
      {vista === 'lista' && unificando && (
        <UnificarProductos productos={productos} onCerrar={() => setUnificando(false)}
          onAplicar={async (acciones) => {
            await aplicarOrden(acciones);
            registrarActividad('productos_cargados', `Productos unificados: ${acciones.length} pasaron a ser alias de otro`).catch(console.error);
            showSuccess('Productos unificados');
            setUnificando(false);
          }} />
      )}
      {vista === 'lista' && ordenando && (
        <OrdenarProductos productos={productos} onCerrar={() => setOrdenando(false)}
          onAplicar={async (acciones) => {
            await aplicarOrden(acciones);
            const unidos = acciones.filter((a) => a.accion === 'unir').length;
            registrarActividad('productos_cargados', `Orden de productos: ${unidos} unidos, ${acciones.length - unidos} numerados`).catch(console.error);
            showSuccess('Productos ordenados');
            setOrdenando(false);
          }} />
      )}
      {vista === 'lista' && cargandoVarios && (
        <CargaMasivaProductos existentes={productos} onCerrar={() => setCargandoVarios(false)}
          onGuardar={async (lista) => {
            await addProductos(lista);
            registrarActividad('productos_cargados', `${lista.length} productos cargados en bloque`).catch(console.error);
            showSuccess(`${lista.length} productos guardados`);
            setCargandoVarios(false);
          }} />
      )}

      {vista === 'lista' && (
        <ProductosList
          productos={productos}
          loading={loading}
          onSelectProducto={abrirProducto}
          onAddNew={abrirNuevo}
        />
      )}

      {vista === 'ver' && productoActual && (
        <ProductoDetalle producto={productoActual} onEdit={editarProductoActual} />
      )}

      {vista === 'form' && (
        <ProductoForm
          producto={productoActual}
          onSave={handleGuardar}
          onCancel={cancelarForm}
          onError={showError}
        />
      )}

      <NotificationContainer notifications={notifications} onRemove={removeNotification} />
    </div>
  );
}
