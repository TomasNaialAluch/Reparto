// "Pasar el pedido a boleta": confirma el cliente, muestra lo pesado con sus precios y crea la boleta (sin facturar).
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buscarClientes } from '../../../utils/buscarClientes';
import { fiscalDeContacto } from '../../../utils/datosFiscales';
import { consumidorFinalDe, esConsumidorFinal } from '../../../utils/consumidorFinal';
import { conCliente, faltaPrecio, faltaProducto, filasDeBoleta, totalDeFilas } from '../../../utils/pedidoABoleta';
import { kgDe, renglonesDe } from '../../../utils/avancePedido';
import { leerPrecio } from '../../../utils/datosFiscales';
import { preciosEnFicha } from '../../facturacion/boletas/nueva/formato';
import ElegirProducto from './ElegirProductoModal';
import './pasarABoleta.css';

const pesos = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const nombreCliente = (c) => String(c || '').split(' · ')[0];

export const BuscarOtro = ({ clientes, onElegir, nuevoNombre = '', onNuevo }) => {
  const [q, setQ] = useState('');
  const lista = useMemo(() => buscarClientes(clientes, q, {}, 6), [clientes, q]);
  return (
    <div className="pab-buscar">
      <input autoFocus type="search" placeholder="Nombre, CUIT o teléfono del cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
      <ul>{lista.map((c) => (<li key={c.id}><button type="button" onClick={() => onElegir(c)}>{c.nombre}</button></li>))}
        {lista.length === 0 && <li className="pab-nada">No encontré ese cliente.</li>}</ul>
      {!esConsumidorFinal({ nombre: nuevoNombre }) && nuevoNombre && <button type="button" className="pab-link" style={{ display: 'block' }} onClick={() => onElegir(consumidorFinalDe(clientes))}>Hacer la boleta a Consumidor final</button>}
      {onNuevo && nuevoNombre && <button type="button" className="pab-link" onClick={onNuevo}>Es un cliente nuevo: seguir con "{nuevoNombre}" (se crea su ficha al crear la boleta)</button>}
    </div>
  );
};

export default function PasarABoletaModal({ pedido, pedidoVivo = pedido, cliente: inicial, clientes, productos, nombreDe, onCrear, onCerrar }) {
  const [cliente, setCliente] = useState(inicial);
  const [buscando, setBuscando] = useState(!inicial);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState('');
  const [cartel, setCartel] = useState(''); // aviso en el medio de la pantalla
  const base = useMemo(() => filasDeBoleta(pedido, productos, inicial), [pedido, productos, inicial]);
  const [filas, setFilas] = useState(base.filas);

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape' && !creando && !cartel) onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [creando, onCerrar, cartel]);

  // Si mientras la ventana está abierta se cargan kilos de un renglón que no está en la tabla, se avisa y no se deja crear
  // (nada queda afuera en silencio). "Sumarlos" arma la tabla de nuevo con los kilos al día, conservando los precios escritos.
  const nuevos = renglonesDe(pedidoVivo).filter((r) => kgDe(r) > 0 && !filas.some((f) => f.renglonId === r.id));
  const afuera = renglonesDe(pedidoVivo).filter((r) => !(kgDe(r) > 0)).map((r) => r.texto);
  const sumarNuevos = () => {
    const al = filasDeBoleta(pedidoVivo, productos, cliente);
    setFilas(al.filas.map((f) => { const ya = filas.find((x) => x.renglonId === f.renglonId); return ya ? { ...f, productoId: ya.productoId || f.productoId, precioKg: ya.precioKg, deFicha: ya.deFicha } : f; }));
  };
  const elegir = (c) => { setCliente(c); setBuscando(false); setFilas((fs) => conCliente(fs, c)); };
  const cambiar = (id, cambios) => setFilas((fs) => fs.map((f) => (f.renglonId === id ? { ...f, ...cambios, deFicha: false } : f)));
  const { total, kg } = totalDeFilas(filas);
  const sinProducto = faltaProducto(filas).length;
  const sinPrecio = faltaPrecio(filas).length;
  const ordenados = useMemo(() => [...productos].sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion), 'es')), [productos]);

  const crear = async () => {
    if (!cliente) { setCartel('Seleccioná un cliente para poder crear la boleta. Buscalo arriba o seguí como cliente nuevo.'); return; }
    if (nuevos.length) { setError('Se cargaron kilos nuevos: sumalos a la boleta antes de crearla.'); return; }
    if (sinProducto) { setCartel('Elegí el producto de los renglones marcados para poder crear la boleta.'); return; }
    setCreando(true); setError('');
    try {
      const r = await onCrear(cliente, filas);
      if (r) onCerrar(r); else setCreando(false); // null: se dejó sin responder un precio
    } catch (e) {
      console.error(e); setError('No se pudo crear la boleta. Probá de nuevo.'); setCreando(false);
    }
  };

  const fiscal = cliente ? fiscalDeContacto(cliente) : null;
  const n = cliente ? preciosEnFicha(cliente) : 0;
  return createPortal(
    <div className="pab-fondo">
      <div className="pab" role="dialog" aria-modal="true" aria-labelledby="pab-titulo">
        <header className="pab-cab">
          <h2 id="pab-titulo">Pasar el pedido a boleta</h2>
          <p>{nombreCliente(pedido.cliente)} · {filas.length} {filas.length === 1 ? 'producto' : 'productos'}, {pesos(kg)} kg pesados</p>
        </header>
        <div className="pab-cuerpo">
          <h3>¿Es este el cliente?</h3>
          {cliente && !buscando ? (
            <>
              <div className="pab-cliente">
                <span className="pab-av" aria-hidden="true">{cliente.nombre.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span>
                <span><b>{cliente.nombre}</b><br /><small>{fiscal.condicionIVA}{fiscal.nroDoc ? ` · ${fiscal.tipoDoc} ${fiscal.nroDoc}` : ''} · {n ? `${n} precios en su ficha` : 'sin precios en su ficha'}</small></span>
              </div>
              {pedido.sinFicha && esConsumidorFinal(cliente) && <p className="pab-nota">El pedido es para <b>{nombreCliente(pedido.cliente)}</b>, que no tiene ficha: la boleta va a Consumidor final.</p>}
              <button type="button" className="pab-link" onClick={() => setBuscando(true)}>No, es otro cliente: buscarlo</button>
            </>
          ) : (
            <>
              {!inicial && <p className="pab-aviso">No encontré una ficha con el nombre "{nombreCliente(pedido.cliente)}". Buscala acá.</p>}
              <BuscarOtro clientes={clientes} onElegir={elegir} nuevoNombre={nombreCliente(pedido.cliente)} onNuevo={() => elegir({ nombre: nombreCliente(pedido.cliente) })} />
            </>
          )}

          <table className="pab-tabla">
            <thead><tr><th>Producto</th><th>Kilos pesados</th><th>$ por kg</th><th>Subtotal</th></tr></thead>
            <tbody>
              {filas.map((f) => {
                const sub = (leerPrecio(f.kg) || 0) * (leerPrecio(f.precioKg) || 0);
                return (
                  <tr key={f.renglonId}>
                    <td>
                      {f.productoId ? <b>{nombreDe(f.productoId)}</b> : (
                        <ElegirProducto texto={f.texto} productos={ordenados} candidatos={f.candidatos} cliente={cliente} onElegir={(id) => cambiar(f.renglonId, { productoId: id })} />
                      )}
                      {f.productoId && f.deFicha && <span className="pab-tag ok">de su ficha</span>}
                      {f.productoId && !f.deFicha && !(leerPrecio(f.precioKg) > 0) && <span className="pab-tag falta">sin precio</span>}
                    </td>
                    <td className="pab-der">{f.kg}</td>
                    <td className="pab-der"><input inputMode="decimal" value={f.precioKg} placeholder="precio" aria-label={`Precio por kg de ${f.productoId ? nombreDe(f.productoId) : f.texto}`}
                      onChange={(e) => cambiar(f.renglonId, { precioKg: e.target.value })} /></td>
                    <td className="pab-der">{sub ? pesos(sub) : '—'}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {nuevos.length > 0 && (
            <p className="pab-aviso">Se cargaron kilos de {nuevos.map((r) => r.texto).join(', ')} y no están en la tabla. <button type="button" className="pab-link" onClick={sumarNuevos}>Sumarlos a la boleta</button></p>
          )}
          {afuera.length > 0 && <p className="pab-aviso">Quedan afuera, por no tener kilos: {afuera.join(', ')}.</p>}
          <div className="pab-total"><span>Total</span><b>$ {pesos(total)}</b></div>
          {sinPrecio > 0 && <p className="pab-aviso">Falta el precio de {sinPrecio} {sinPrecio === 1 ? 'producto' : 'productos'}. Escribilo acá o, al crear, te lo pido.</p>}
          <p className="pab-nota">La boleta queda en Facturación como <b>Sin facturar</b>, enlazada a este pedido. El pedido pasa a <b>Con boleta</b>.</p>
          {error && <p className="pab-error" role="alert">{error}</p>}
        </div>
        <footer className="pab-pie">
          <button type="button" className="pab-sec" onClick={() => onCerrar()} disabled={creando}>Cancelar</button>
          <button type="button" className={`pab-ok${!cliente || sinProducto ? ' inactivo' : ''}`} onClick={crear} aria-disabled={!cliente || undefined} disabled={creando || filas.length === 0 || nuevos.length > 0}>
            {creando ? 'Creando…' : <>Sí, es él · Crear boleta <b>$ {pesos(total)}</b></>}
          </button>
        </footer>
      </div>
      {cartel && (
        <div className="pab-cartel-fondo" onMouseDown={(e) => { if (e.target === e.currentTarget) setCartel(''); }}>
          <div className="pab-cartel" role="alertdialog" aria-modal="true" aria-label="Aviso">
            <p>{cartel}</p>
            <button type="button" autoFocus onClick={() => setCartel('')}>Entendido</button>
          </div>
        </div>
      )}
    </div>,
    document.body
  );
}
