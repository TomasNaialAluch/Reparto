import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { leerPrecio, precioKgDe } from '../../../../utils/datosFiscales';

const LIBRE = '__libre'; // el corte no está en la lista: va con el nombre que se escribió

const miles = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });

/**
 * Lo que se leyó del texto, para revisar antes de sumarlo a la boleta.
 * Cada renglón muestra lo que escribió la persona, el producto reconocido y los kilos; lo dudoso se corrige acá.
 * Solo se agregan los renglones con producto y kilos.
 */
export default function RevisarTextoModal({ filas: iniciales, productos, cliente, yaEnBoleta = [], onAceptar, onCancelar }) {
  const [filas, setFilas] = useState(() => iniciales.map((f, i) => ({ ...f, clave: i, kgTexto: f.kg != null ? String(f.kg).replace('.', ',') : '' })));
  const porId = useMemo(() => new Map(productos.map((p) => [p.id, p])), [productos]);
  const ordenados = useMemo(() => [...productos].sort((a, b) => String(a.descripcion).localeCompare(String(b.descripcion), 'es')), [productos]);

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape') { e.stopPropagation(); onCancelar(); } };
    document.addEventListener('keydown', tecla, true);
    return () => document.removeEventListener('keydown', tecla, true);
  }, [onCancelar]);

  const cambiar = (clave, cambios) => setFilas((fs) => fs.map((f) => (f.clave === clave ? { ...f, ...cambios, aviso: null } : f)));
  const quitar = (clave) => setFilas((fs) => fs.filter((f) => f.clave !== clave));

  const validas = filas.filter((f) => f.productoId && leerPrecio(f.kgTexto) > 0);
  const kgTotal = validas.reduce((a, f) => a + leerPrecio(f.kgTexto), 0);
  const afuera = filas.length - validas.length;

  const aceptar = () => onAceptar(validas.map((f) => ({
    ...(f.productoId === LIBRE ? { productoId: null, nombre: f.texto } : { productoId: f.productoId }), kg: leerPrecio(f.kgTexto),
  })));

  return createPortal(
    <div className="nb-modal-fondo" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onCancelar(); }}>
      <div className="nb-modal fz-pagina" role="dialog" aria-modal="true" aria-labelledby="nb-modal-titulo">
        <div className="nb-modal-cab">
          <div>
            <h2 id="nb-modal-titulo">Revisá lo que entendí</h2>
            <p>Corregí lo que haga falta. Al aceptar, se suma a la boleta{cliente ? ` de ${cliente.nombre}` : ''}.</p>
          </div>
        </div>

        <div className="nb-modal-cuerpo">
          {filas.length === 0 && <div className="nb-vacio">No encontré productos con kilos en el texto.</div>}
          {filas.length > 0 && (
            <table className="nb-tabla nb-tabla--modal">
              <thead><tr><th scope="col">Escribiste</th><th scope="col">Producto</th><th scope="col" className="nb-num">Kilos</th><th scope="col" className="nb-num">$ por kg</th><th scope="col"><span className="visually-hidden">Quitar</span></th></tr></thead>
              <tbody>
                {filas.map((f) => {
                  const ok = f.productoId && leerPrecio(f.kgTexto) > 0;
                  const precio = f.productoId && cliente ? precioKgDe(cliente, f.productoId) : null;
                  const candidatos = f.candidatos.map((id) => porId.get(id)).filter(Boolean);
                  return (
                    <tr key={f.clave} className={ok && !f.aviso ? 'nb-fila-ok' : 'nb-fila-revisar'}>
                      <td>
                        <span className="nb-escrito">“{f.texto}”</span>
                        {f.aviso && <div className="nb-fila-aviso">{f.aviso}</div>}
                        {!f.aviso && ok && <div className="nb-fila-bien">✓ Entendido</div>}
                      </td>
                      <td>
                        <select className="nb-select" aria-label={`Producto para "${f.texto}"`} value={f.productoId || ''}
                          onChange={(e) => cambiar(f.clave, { productoId: e.target.value || null })}>
                          <option value="">Elegí el producto…</option>
                          <option value={LIBRE}>Agregar “{f.texto}” solo en esta boleta</option>
                          {candidatos.length > 0 && (
                            <optgroup label="Puede ser">
                              {candidatos.map((p) => <option key={`c-${p.id}`} value={p.id}>{p.descripcion}</option>)}
                            </optgroup>
                          )}
                          <optgroup label="Todos los productos">
                            {ordenados.map((p) => <option key={p.id} value={p.id}>{p.descripcion}</option>)}
                          </optgroup>
                        </select>
                        {f.productoId && yaEnBoleta.includes(f.productoId) && <div className="nb-fila-nota">Ya está en la boleta: va en otro renglón.</div>}
                      </td>
                      <td className="nb-num">
                        <input className={`nb-in${leerPrecio(f.kgTexto) > 0 ? '' : ' nb-in--falta'}`} inputMode="decimal" placeholder="kilos"
                          aria-label={`Kilos para "${f.texto}"`} value={f.kgTexto} onChange={(e) => cambiar(f.clave, { kgTexto: e.target.value })} />
                      </td>
                      <td className="nb-num nb-mono">{precio != null ? `$${miles(precio)}` : <span className="nb-gris">—</span>}</td>
                      <td><button type="button" className="nb-quitar" aria-label={`No agregar "${f.texto}"`} onClick={() => quitar(f.clave)}>×</button></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        <div className="nb-modal-pie">
          <div className="nb-modal-resumen">
            Se agregan <b>{validas.length} {validas.length === 1 ? 'producto' : 'productos'}</b> · <span className="nb-mono">{miles(kgTotal)} kg</span>
            {afuera > 0 && <span className="nb-fila-aviso"> · {afuera} {afuera === 1 ? 'queda afuera' : 'quedan afuera'} hasta que elijas producto y kilos</span>}
          </div>
          <button type="button" className="fz-btn fz-btn--sec" onClick={onCancelar}>Volver a escribir</button>
          <button type="button" className="fz-btn" disabled={validas.length === 0} onClick={aceptar}>Aceptar y agregar</button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
