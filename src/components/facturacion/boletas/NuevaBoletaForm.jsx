import { useEffect, useMemo, useRef, useState } from 'react';
import { formatCurrency } from '../../../utils/money';
import { fiscalDeContacto, formatearCuit, leerPrecio, precioKgDe, totalizar } from '../../../utils/datosFiscales';
import { nuevaBoleta } from '../../../utils/boletasVenta';
import { buscarClientes, buscarProductos, contarCoincidencias } from '../../../utils/buscarClientes';
import { normalizarNombre } from '../../../utils/nombres';
import { getLocalDateString } from '../../../utils/date';
import Buscador from './Buscador';
import FechaSelector from './FechaSelector';
import RevisarTextoModal from './RevisarTextoModal';
import { leerTextoBoleta } from '../../../utils/textoBoleta';

const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
const fechaCorta = (f) => { const [y, m, d] = String(f || '').slice(0, 10).split('-'); return d ? `${d}/${m}/${y}` : ''; };
const kgTexto = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });
const miles = (n) => n.toLocaleString('es-AR', { maximumFractionDigits: 2 });

/** "Hoy, lunes" / "Ayer, domingo" / "Jueves" según la fecha elegida. */
const cuandoEs = (fecha) => {
  const hoy = getLocalDateString();
  const [y, m, d] = String(fecha).split('-').map(Number);
  if (!y) return '';
  const dia = DIAS[new Date(y, m - 1, d).getDay()];
  const ayer = new Date(); ayer.setDate(ayer.getDate() - 1);
  const ayerTxt = `${ayer.getFullYear()}-${String(ayer.getMonth() + 1).padStart(2, '0')}-${String(ayer.getDate()).padStart(2, '0')}`;
  if (fecha === hoy) return `Hoy, ${dia}`;
  if (fecha === ayerTxt) return `Ayer, ${dia}`;
  return dia.charAt(0).toUpperCase() + dia.slice(1);
};

const haceCuanto = (fecha) => {
  if (!fecha) return 'Sin boletas recientes';
  const [y, m, d] = fecha.split('-').map(Number);
  const dias = Math.round((new Date().setHours(0, 0, 0, 0) - new Date(y, m - 1, d).getTime()) / 86400000);
  if (dias <= 0) return 'Última compra: hoy';
  if (dias === 1) return 'Última compra: ayer';
  if (dias < 31) return `Última compra: hace ${dias} días`;
  return `Última compra: ${fechaCorta(fecha)}`;
};

const iniciales = (nombre) => String(nombre || '?').trim().split(/\s+/).slice(0, 2).map((p) => p[0]).join('').toUpperCase();

/** Resalta lo escrito dentro del nombre. */
const Marcado = ({ texto, q }) => {
  const n = normalizarNombre(texto);
  const k = normalizarNombre(q);
  const i = k ? n.indexOf(k) : -1;
  if (i < 0) return texto;
  return <>{texto.slice(0, i)}<mark>{texto.slice(i, i + k.length)}</mark>{texto.slice(i + k.length)}</>;
};

const preciosEnFicha = (c) => Object.values(c?.precios || {}).filter((p) => Number(p?.precioKg) > 0).length;

/**
 * Boleta de venta creada en Facturación: buscador de cliente (sirve con miles de fichas), productos de su ficha
 * con un toque, kilos y precio por kg, y a la derecha la boleta armándose en vivo.
 */
export default function NuevaBoletaForm({ clientes, productos, actividad = {}, onCrearCliente, inicial = null, onGuardar, onCancelar }) {
  const [clienteId, setClienteId] = useState(inicial?.clienteId || '');
  const [creado, setCreado] = useState(null); // ficha recién creada, hasta que llegue en la lista
  const [textoCliente, setTextoCliente] = useState('');
  const [textoProducto, setTextoProducto] = useState('');
  const [fecha, setFecha] = useState(inicial?.fecha ? String(inicial.fecha).slice(0, 10) : getLocalDateString());
  const [renglones, setRenglones] = useState([]);
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [enfocar, setEnfocar] = useState(null);
  const [textoLibre, setTextoLibre] = useState('');
  const [modoTexto, setModoTexto] = useState(false);
  const [leidas, setLeidas] = useState(null); // renglones leídos del texto, esperando que la persona los acepte
  const kilosRef = useRef({});

  const cliente = clientes.find((c) => c.id === clienteId) || (creado?.id === clienteId ? creado : null);
  const fiscal = fiscalDeContacto(cliente);
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);

  useEffect(() => {
    if (enfocar && kilosRef.current[enfocar]) { kilosRef.current[enfocar].focus(); setEnfocar(null); }
  }, [enfocar, renglones]);

  const resultadosClientes = useMemo(() => buscarClientes(clientes, textoCliente, actividad), [clientes, textoCliente, actividad]);
  const total = useMemo(() => contarCoincidencias(clientes, textoCliente), [clientes, textoCliente]);
  const resultadosProductos = useMemo(() => buscarProductos(productos, textoProducto), [productos, textoProducto]);

  // Lo que suele llevar: los productos con precio en su ficha.
  const deSuFicha = useMemo(() => (cliente ? productos
    .filter((p) => precioKgDe(cliente, p.id) != null)
    .sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion), 'es')) : []), [cliente, productos]);

  const elegirCliente = (c) => {
    setClienteId(c.id);
    setTextoCliente('');
    setError('');
    // Los precios de los renglones ya cargados pasan a ser los de la ficha nueva (si los tiene).
    setRenglones((rs) => rs.map((r) => {
      const p = precioKgDe(c, r.productoId);
      return p != null ? { ...r, precioKg: String(p), deFicha: true } : { ...r, deFicha: false };
    }));
  };

  const crearCliente = async () => {
    const nombre = textoCliente.trim();
    if (!nombre || !onCrearCliente) return;
    try {
      const { id } = await onCrearCliente(nombre);
      setCreado({ id, nombre, roles: { cliente: true } });
      elegirCliente({ id, nombre });
    } catch (e) {
      console.error(e); setError('No se pudo crear el cliente. Probá de nuevo.');
    }
  };

  const sumarProducto = (p) => {
    setTextoProducto('');
    if (renglones.some((r) => r.productoId === p.id)) { setEnfocar(p.id); return; }
    const precio = cliente ? precioKgDe(cliente, p.id) : null;
    setRenglones((rs) => [...rs, { productoId: p.id, kg: '', precioKg: precio != null ? String(precio) : '', deFicha: precio != null }]);
    setEnfocar(p.id);
  };
  // Texto libre → modal para revisar → se suma a la boleta (si el producto ya está, se suman los kilos)
  const leerTexto = () => { if (textoLibre.trim()) setLeidas(leerTextoBoleta(textoLibre, productos)); };
  const aceptarLeidas = (nuevas) => {
    setRenglones((rs) => {
      let lista = [...rs];
      nuevas.forEach(({ productoId, kg }) => {
        const ya = lista.find((r) => r.productoId === productoId);
        if (ya) {
          const suma = (leerPrecio(ya.kg) || 0) + kg;
          lista = lista.map((r) => (r.productoId === productoId ? { ...r, kg: String(Math.round(suma * 100) / 100).replace('.', ',') } : r));
        } else {
          const precio = cliente ? precioKgDe(cliente, productoId) : null;
          lista.push({ productoId, kg: String(kg).replace('.', ','), precioKg: precio != null ? String(precio) : '', deFicha: precio != null });
        }
      });
      return lista;
    });
    setLeidas(null);
    setTextoLibre('');
    setModoTexto(false);
  };
  const quitar = (productoId) => setRenglones((rs) => rs.filter((r) => r.productoId !== productoId));
  const alternar = (p) => (renglones.some((r) => r.productoId === p.id) ? quitar(p.id) : sumarProducto(p));
  const actualizar = (productoId, cambios) => setRenglones((rs) => rs.map((r) => (r.productoId === productoId ? { ...r, ...cambios } : r)));

  const calculo = useMemo(() => totalizar(renglones.map((r) => ({
    kg: leerPrecio(r.kg) || 0, precioKg: leerPrecio(r.precioKg) || 0,
  }))), [renglones]);
  const kgTotal = calculo.renglones.reduce((a, r) => a + r.kg, 0);
  const nombreDe = (r) => porId.get(r.productoId)?.descripcion || 'Producto';

  // Lo que falta para poder guardar, en palabras simples
  const falta = (() => {
    if (!cliente) return 'Primero elegí el cliente.';
    if (renglones.length === 0) return 'Sumá al menos un producto.';
    const sinKg = renglones.find((r) => !(leerPrecio(r.kg) > 0));
    if (sinKg) return `Faltan los kilos de ${nombreDe(sinKg)}.`;
    const sinPrecio = renglones.find((r) => !(leerPrecio(r.precioKg) > 0));
    if (sinPrecio) return `Falta el precio de ${nombreDe(sinPrecio)}. Escribilo para poder guardar.`;
    return '';
  })();

  const guardar = async () => {
    if (falta) { setError(falta); return; }
    const validos = renglones.map((r) => ({ producto: nombreDe(r), productoId: r.productoId, kg: leerPrecio(r.kg), precioKg: leerPrecio(r.precioKg) }));
    setGuardando(true); setError('');
    try {
      await onGuardar(nuevaBoleta({ cliente, fecha, renglones: validos }));
    } catch (e) {
      console.error(e); setError('No se pudo guardar la boleta. Probá de nuevo.'); setGuardando(false);
    }
  };

  return (
    <div className="fz-pagina nb">
      <div className="nb-intro">
        Anotá lo que le vendiste a un cliente. Queda en la lista como <b>Sin facturar</b> y después la pasás a factura.
      </div>
      {inicial?.aviso && <div className="fz-aviso nb-aviso-inicial">{inicial.aviso}</div>}

      <div className="nb-cuerpo">
        <div className="nb-izq">
          {cliente ? (
            <>
              <div className="nb-lbl">Cliente</div>
              <div className="nb-cliente">
                <div className="nb-av" aria-hidden="true">{iniciales(cliente.nombre)}</div>
                <div className="nb-cliente-datos">
                  <div className="nb-cliente-nombre">{cliente.nombre}</div>
                  <div className="nb-cliente-sub">
                    {fiscal.condicionIVA === 'CONSUMIDOR FINAL' ? 'Consumidor final' : fiscal.condicionIVA}
                    {fiscal.nroDoc ? ` · ${fiscal.tipoDoc} ${formatearCuit(fiscal.nroDoc)}` : ''}
                    {' · '}
                    <span className={preciosEnFicha(cliente) ? 'nb-tag nb-tag--ok' : 'nb-tag nb-tag--falta'}>
                      {preciosEnFicha(cliente) ? `${preciosEnFicha(cliente)} precios en su ficha` : 'sin precios en su ficha'}
                    </span>
                  </div>
                </div>
                <button type="button" className="nb-link" onClick={() => setClienteId('')}>Cambiar</button>
              </div>
            </>
          ) : (
            <>
              <Buscador
                etiqueta="Cliente"
                placeholder="Escribí el nombre, CUIT o teléfono"
                ayuda={`${miles(clientes.length)} clientes`}
                autoFocus
                texto={textoCliente}
                onTexto={setTextoCliente}
                resultados={resultadosClientes}
                encabezado={textoCliente.trim()
                  ? `Coinciden · ${miles(Math.min(total, resultadosClientes.length))} de ${miles(total)}${total > resultadosClientes.length ? ' (seguí escribiendo para achicar)' : ''}`
                  : 'Los que más compran'}
                vacio={textoCliente.trim() ? 'Ningún cliente coincide.' : 'Escribí para buscar.'}
                onElegir={elegirCliente}
                extra={onCrearCliente && textoCliente.trim().length >= 2
                  ? { texto: <>+ Crear cliente nuevo “{textoCliente.trim()}”</>, onElegir: crearCliente } : null}
                renderItem={(c) => {
                  const f = fiscalDeContacto(c);
                  const n = preciosEnFicha(c);
                  return (
                    <>
                      <span className="nb-av nb-av--chico" aria-hidden="true">{iniciales(c.nombre)}</span>
                      <span className="nb-item-datos">
                        <span className="nb-item-nombre"><Marcado texto={c.nombre} q={textoCliente} /></span>
                        <span className="nb-item-sub">
                          {f.nroDoc ? `${f.tipoDoc} ${formatearCuit(f.nroDoc)}` : 'Sin CUIT'} · {f.condicionIVA === 'CONSUMIDOR FINAL' ? 'Consumidor final' : f.condicionIVA}
                        </span>
                      </span>
                      <span className="nb-item-der">
                        {haceCuanto(actividad[c.id]?.ultima)}<br />{n ? `${n} precios` : 'sin precios'}
                      </span>
                    </>
                  );
                }}
              />
              <div className="nb-teclas"><kbd>↑</kbd> <kbd>↓</kbd> para moverte · <kbd>Enter</kbd> para elegir</div>
            </>
          )}

          <div className="nb-fila-fecha">
            <div>
              <label htmlFor="nb-fecha" className="nb-lbl">Fecha</label>
              <FechaSelector id="nb-fecha" valor={fecha} onCambiar={setFecha} detalle={cuandoEs(fecha)} />
            </div>
          </div>

          {!cliente && renglones.length === 0 ? (
            <div className="nb-vacio">Elegí el cliente y acá aparecen sus productos con sus precios.</div>
          ) : (
            <>
              {modoTexto ? (
                <div className="nb-texto">
                  <div className="nb-texto-titulo">
                    <label htmlFor="nb-texto" className="nb-lbl">Escribí o pegá lo que se llevó</label>
                    <button type="button" className="nb-link" onClick={() => setModoTexto(false)}>Cerrar</button>
                  </div>
                  <div className="nb-texto-fila">
                    <textarea id="nb-texto" className="nb-texto-area" rows={2} value={textoLibre} autoFocus
                      placeholder="Ej.: 130 kg de carre, 12 kg de bondiola, pechito 30 kg"
                      onChange={(e) => setTextoLibre(e.target.value)}
                      onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); leerTexto(); } }} />
                    <button type="button" className="fz-btn nb-texto-leer" disabled={!textoLibre.trim()} onClick={leerTexto}>Leer y revisar</button>
                  </div>
                  <div className="nb-teclas">Entiende lo mismo que el bot. Antes de agregar, te muestra lo que entendió para que lo aceptes. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> para leer.</div>
                </div>
              ) : (
                <button type="button" className="nb-btn-texto" onClick={() => setModoTexto(true)}>
                  <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h7" stroke="currentColor" strokeWidth="1.6" /></svg>
                  Ingresar como texto
                  <span className="nb-gris">· ej.: 130 kg de carre, 12 kg de bondiola</span>
                </button>
              )}

              {deSuFicha.length > 0 && (
                <div className="nb-rapido">
                  <div className="nb-lbl">Lo que tiene en su ficha (con su precio) · tocá para sumar</div>
                  <div className="nb-chips">
                    {deSuFicha.map((p) => {
                      const puesto = renglones.some((r) => r.productoId === p.id);
                      return (
                        <button key={p.id} type="button" className={`nb-chip${puesto ? ' puesto' : ''}`} aria-pressed={puesto} onClick={() => alternar(p)}>
                          {puesto ? '✓' : '+'} {p.descripcion} <i>${miles(precioKgDe(cliente, p.id))}</i>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {renglones.length > 0 && (
                <table className="nb-tabla">
                  <thead><tr><th scope="col">Producto</th><th scope="col" className="nb-num">Kilos</th><th scope="col" className="nb-num">$ por kg</th><th scope="col" className="nb-num">Subtotal</th><th scope="col"><span className="visually-hidden">Quitar</span></th></tr></thead>
                  <tbody>
                    {renglones.map((r, i) => {
                      const nombre = nombreDe(r);
                      const sinPrecio = !(leerPrecio(r.precioKg) > 0);
                      return (
                        <tr key={r.productoId}>
                          <td>
                            <b>{nombre}</b>{' '}
                            {r.deFicha
                              ? <span className="nb-tag nb-tag--ok">precio de su ficha</span>
                              : <span className="nb-tag nb-tag--falta">{sinPrecio ? 'sin precio en su ficha' : 'precio escrito a mano'}</span>}
                          </td>
                          <td className="nb-num">
                            <input ref={(el) => { kilosRef.current[r.productoId] = el; }} className="nb-in" inputMode="decimal" aria-label={`Kilos de ${nombre}`}
                              value={r.kg} onChange={(e) => actualizar(r.productoId, { kg: e.target.value })} />
                          </td>
                          <td className="nb-num">
                            <input className={`nb-in${sinPrecio ? ' nb-in--falta' : ''}`} inputMode="decimal" aria-label={`Precio por kg de ${nombre}`}
                              placeholder="escribilo" value={r.precioKg}
                              onChange={(e) => actualizar(r.productoId, { precioKg: e.target.value, deFicha: false })} />
                          </td>
                          <td className="nb-num nb-sub">{calculo.renglones[i]?.subtotal ? formatCurrency(calculo.renglones[i].subtotal) : '—'}</td>
                          <td><button type="button" className="nb-quitar" aria-label={`Quitar ${nombre}`} onClick={() => quitar(r.productoId)}>×</button></td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}

              <div className="nb-otro">
                <Buscador
                  placeholder={renglones.length ? '+ Agregar otro producto: escribí para buscar' : '+ Agregar un producto: escribí para buscar'}
                  texto={textoProducto}
                  onTexto={setTextoProducto}
                  abiertoSinTexto={false}
                  resultados={resultadosProductos}
                  vacio="Ningún producto coincide."
                  onElegir={sumarProducto}
                  renderItem={(p) => {
                    const precio = cliente ? precioKgDe(cliente, p.id) : null;
                    return (
                      <>
                        <span className="nb-item-datos"><span className="nb-item-nombre"><Marcado texto={p.descripcion} q={textoProducto} /></span></span>
                        <span className="nb-item-der">{precio != null ? `$${miles(precio)} en su ficha` : 'sin precio en su ficha'}</span>
                      </>
                    );
                  }}
                />
              </div>
            </>
          )}
        </div>

        <aside className="nb-der" aria-label="Así queda la boleta">
          <div className="nb-lbl">Así queda la boleta</div>
          <div className="nb-papel">
            <div className="nb-papel-cab">
              <div><b>Boleta de venta</b><div className="nb-gris">{cliente ? cliente.nombre : 'Falta el cliente'} · {fechaCorta(fecha)}</div></div>
              <span className="nb-mono nb-gris">N° —</span>
            </div>
            {renglones.length === 0 && <div className="nb-gris nb-papel-fila">Todavía sin productos</div>}
            {renglones.map((r, i) => {
              const c = calculo.renglones[i];
              const sinPrecio = !(c.precioKg > 0);
              return (
                <div key={r.productoId} className={`nb-papel-fila${sinPrecio ? ' falta' : ''}`}>
                  <span>{nombreDe(r)} · {c.kg ? `${kgTexto(c.kg)} kg` : '— kg'} × {sinPrecio ? 'falta precio' : `$${miles(c.precioKg)}`}</span>
                  <span className="nb-mono">{c.subtotal ? miles(c.subtotal) : '—'}</span>
                </div>
              );
            })}
            {renglones.length > 0 && <div className="nb-gris nb-papel-fila">{kgTexto(kgTotal)} kg en {renglones.length} {renglones.length === 1 ? 'producto' : 'productos'}</div>}
            <div className="nb-papel-total"><span>Total</span><span className="nb-mono">{formatCurrency(calculo.total)}</span></div>
          </div>
          <p className="nb-nota">Es un comprobante interno: todavía <b>no es factura</b>. Queda en la lista como <b>Sin facturar</b> hasta que la factures.</p>
        </aside>
      </div>

      {leidas && (
        <RevisarTextoModal filas={leidas} productos={productos} cliente={cliente} yaEnBoleta={renglones.map((r) => r.productoId)}
          onAceptar={aceptarLeidas} onCancelar={() => setLeidas(null)} />
      )}

      <div className="nb-pie">
        {(error || falta) && <div className="nb-falta" role={error ? 'alert' : 'status'}>{error || falta}</div>}
        <button type="button" className="fz-btn fz-btn--sec nb-cancelar" onClick={onCancelar}>Cancelar</button>
        <button type="button" className="fz-btn nb-guardar" onClick={guardar} disabled={guardando || Boolean(falta)}>
          {guardando ? 'Guardando…' : <>Guardar boleta <span className="nb-mono">{formatCurrency(calculo.total)}</span></>}
        </button>
      </div>
    </div>
  );
}
