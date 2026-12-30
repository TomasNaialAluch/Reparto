// Panel de control de la segunda pantalla del negocio. Escritorio: se maneja desde la compu del local.
import { useState } from 'react';
import { Link } from 'react-router-dom';
import { DIAPOSITIVAS, SEGUNDOS_FACTURA, leerPrecio, textoPrecio } from '../utils/pantallaNegocio';
import { ajustesGuardados, enviarEstadoPantalla, guardarAjustesPantalla } from '../hooks/usePantallaNegocio';
import BotonBuscador from '../components/buscador/BotonBuscador';
import './PantallaControl.css';

export default function PantallaControl() {
  const [ajustes, setAjustes] = useState(() => ajustesGuardados());
  const [nombre, setNombre] = useState('');
  const [precio, setPrecio] = useState('');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');

  const cambiar = (nuevos) => setAjustes(guardarAjustesPantalla({ ...ajustes, ...nuevos }));
  const abrir = () => {
    // Se abre en una ventana aparte: después se arrastra al monitor del cliente. La pantalla completa se activa con un toque.
    const v = window.open('/pantalla', 'pantalla-negocio', 'popup=yes,width=1280,height=720');
    setAviso(v ? 'Arrastrá la ventana al monitor del cliente y tocala una vez: se pone en pantalla completa y activa la voz.' : 'El navegador bloqueó la ventana. Permitila para este sitio y probá de nuevo.');
  };
  const alternar = (id) => cambiar({ activas: ajustes.activas.includes(id) ? ajustes.activas.filter((x) => x !== id) : [...ajustes.activas, id] });
  const agregar = (e) => {
    e.preventDefault();
    const n = leerPrecio(precio);
    if (!nombre.trim() || n === null) { setError('Poné el nombre del corte y un precio válido, por ejemplo 9.500.'); return; }
    setError('');
    // Al cargar el primero, la diapositiva de precios se prende sola.
    cambiar({ activas: ajustes.precios.length ? ajustes.activas : [...ajustes.activas, 'precios'], precios: [...ajustes.precios, { id: `p${Date.now()}`, nombre: nombre.trim(), precio: n }] });
    setNombre(''); setPrecio('');
  };
  const quitar = (id) => cambiar({ precios: ajustes.precios.filter((p) => p.id !== id) });
  const [segundos, setSegundos] = useState(ajustes.segundos); // se guarda al salir del campo, para poder escribir "20"

  return (
    <main className="pc">
      <header className="pc-cab">
        <div><h1>Pantalla del negocio</h1><p>La segunda pantalla que mira el cliente. Se maneja desde acá.</p></div>
        <BotonBuscador />
        <Link to="/" className="pc-volver">Volver al inicio</Link>
      </header>

      <section className="pc-caja">
        <h2>1. Abrir la pantalla</h2>
        <button type="button" className="pc-btn" onClick={abrir}>Abrir pantalla del cliente</button>
        {aviso && <p className="pc-aviso" role="status">{aviso}</p>}
      </section>

      <section className="pc-caja">
        <h2>2. Qué muestra cuando no hay una venta</h2>
        <div className="pc-checks">
          {DIAPOSITIVAS.map((d) => (
            <label key={d.id}><input type="checkbox" checked={ajustes.activas.includes(d.id)} onChange={() => alternar(d.id)} /> {d.titulo}
              {d.id === 'precios' && ajustes.precios.length === 0 && <em> (cargá precios abajo para que aparezca)</em>}</label>
          ))}
        </div>
        <label className="pc-campo">Segundos por diapositiva
          <input type="number" min="5" max="60" value={segundos} onChange={(e) => setSegundos(e.target.value)}
            onBlur={() => { const s = guardarAjustesPantalla({ ...ajustes, segundos }); setAjustes(s); setSegundos(s.segundos); }} />
        </label>
        <label className="pc-checks"><span><input type="checkbox" checked={ajustes.voz} onChange={(e) => cambiar({ voz: e.target.checked })} /> Decir en voz alta el nombre y el total cuando se muestra una boleta</span></label>
        <div className="pc-fila" data-ir="pantalla-modo">
          <button type="button" className="pc-btn pc-btn--sec" onClick={() => enviarEstadoPantalla({ modo: 'carrusel' })}>Volver a las animaciones</button>
          <button type="button" className="pc-btn pc-btn--sec" onClick={() => enviarEstadoPantalla({ modo: 'apagada' })}>Pantalla en negro</button>
        </div>
      </section>

      <section className="pc-caja">
        <h2>3. Precios del día</h2>
        <p className="pc-nota">Se guardan en esta compu. Si no cargás ninguno, esa diapositiva no se muestra.</p>
        <form className="pc-form" data-ir="pantalla-precios" onSubmit={agregar}>
          <input aria-label="Corte" placeholder="Corte (ej. Asado)" value={nombre} onChange={(e) => setNombre(e.target.value)} />
          <input aria-label="Precio por kilo" placeholder="$ por kg" inputMode="decimal" value={precio} onChange={(e) => setPrecio(e.target.value)} />
          <button type="submit" className="pc-btn">Agregar</button>
        </form>
        {error && <p className="pc-error" role="alert">{error}</p>}
        <ul className="pc-lista">
          {ajustes.precios.map((p) => (
            <li key={p.id}><span>{p.nombre}</span><b>{textoPrecio(p.precio)} / kg</b><button type="button" onClick={() => quitar(p.id)} aria-label={`Quitar ${p.nombre}`}>Quitar</button></li>
          ))}
        </ul>
        {ajustes.precios.length > 10 && <p className="pc-nota">En la pantalla se ven los primeros 10.</p>}
      </section>

      <section className="pc-caja">
        <h2>4. Mostrar una boleta</h2>
        <p className="pc-nota">En Facturación, abrí el comprobante de la boleta y tocá <b>Mostrar en la pantalla</b>. Queda {SEGUNDOS_FACTURA} segundos y vuelve sola a las animaciones. Las boletas anuladas no se muestran, y el saldo del cliente tampoco: si la boleta lo incluye, se ve solo el total de la compra.</p>
      </section>
    </main>
  );
}
