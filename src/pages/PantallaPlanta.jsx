// Los pedidos y repartos en el monitor, para preparar y pesar. La maneja el gerente desde el chat del asistente (también
// desde el celular, sin estar ahí). Solo muestra: no se carga nada desde acá. La dibuja Monitor.jsx, y al pasar a
// publicidad se desmonta entera: no queda ningún pedido atrás.
import { useEffect, useMemo, useState } from 'react';
import '@fontsource/inter/400.css';
import '@fontsource/inter/700.css';
import '@fontsource/oswald/500.css';
import logoBlanco from '../assets/facturacion/logo-trinidad-blanco.png?url';
import { usePantallaPlanta } from '../hooks/usePantallaPlanta';
import { formatDateWithWeekday } from '../utils/date';
import { armarHojas, bloquesDe, textoFaltan, textoKg } from '../utils/pantallaPlanta';
import './PantallaPlanta.css';

const SEGUNDOS_HOJA = 15;
// Con un pedido solo, una columna ancha con letra más grande. Las medidas acompañan a PantallaPlanta.css.
const MEDIDAS = { varias: { columnas: 3, altura: 12, porRenglon: 21 }, una: { columnas: 1, altura: 9, porRenglon: 42 } };

const Reloj = () => {
  const [hora, setHora] = useState(() => new Date());
  useEffect(() => { const id = setInterval(() => setHora(new Date()), 5000); return () => clearInterval(id); }, []);
  return <span className="pp-hora">{hora.toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit', hour12: false })}</span>;
};

const Bloque = ({ b, marcado, orden }) => (
  <section style={{ '--i': orden }} className={`pp-bloque${b.completo ? ' pp-bloque--completo' : ''}${marcado ? ' pp-bloque--nuevo' : ''}`}>
    <header>
      <h2>{b.titulo}{b.sigue && <small> (sigue)</small>}</h2>
      {b.completo ? <b className="pp-listo">✓ {b.kg > 0 ? textoKg(b.kg) : 'Listo'}</b> : b.kg > 0 && <b className="pp-van">{textoKg(b.kg)}</b>}
      {b.pie && <p>{b.pie}</p>}
    </header>
    {b.filas.length > 0 && (
      <ul>
        {b.filas.map((f) => (
          <li key={f.id} data-estado={f.estado}><span>{f.texto}</span>{f.valor && <b key={f.valor}>{f.estado === 'pesado' && '✓ '}{f.valor}</b>}</li>
        ))}
      </ul>
    )}
  </section>
);

/** `orden`: ver utils/ordenPantalla.js. `cortada`: el monitor no puede leer las órdenes nuevas. */
export default function PantallaPlanta({ orden, hoy, cortada = false }) {
  const { vista, marcados, cargando, sinConexion } = usePantallaPlanta(orden, cortada);
  const [hoja, setHoja] = useState(0);

  const sola = vista.detalle && vista.tarjetas.length === 1;
  const hojas = useMemo(() => armarHojas(bloquesDe(vista, orden), sola ? MEDIDAS.una : MEDIDAS.varias), [vista, orden, sola]);
  const actual = Math.min(hoja, hojas.length - 1);

  useEffect(() => { setHoja(0); }, [orden.id]);
  // Lo que acaba de cambiar se muestra enseguida: salta a su hoja, y desde ahí sigue rotando.
  useEffect(() => {
    if (!marcados.length) return;
    const i = hojas.findIndex((columnas) => columnas.some((c) => c.some((b) => b.pedidos.some((id) => marcados.includes(id)))));
    if (i >= 0) setHoja(i);
  }, [marcados]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (hojas.length < 2) return undefined;
    const id = setInterval(() => setHoja((h) => (Math.min(h, hojas.length - 1) + 1) % hojas.length), SEGUNDOS_HOJA * 1000);
    return () => clearInterval(id);
  }, [hojas.length, marcados]);

  const r = vista.resumen;
  const faltan = textoFaltan(r);
  const avance = r.cortes ? Math.round(((r.cortes - r.faltan) / r.cortes) * 100) : 0;
  return (
    <div className={`pp${sola ? ' pp--sola' : ''}`}>
      <header className="pp-cab">
        <img src={logoBlanco} alt="La Trinidad" />
        <div className="pp-titulo"><h1>{sola ? 'Pedido para preparar' : vista.titulo}</h1><p>{formatDateWithWeekday(orden.fecha)}{orden.fecha !== hoy && <strong> · no es hoy</strong>}</p></div>
        <Reloj />
      </header>
      {cargando ? <p className="pp-vacio">Cargando pedidos…</p> : (
        <>
          <div className="pp-cuentas">
            <p><b>{r.completos} de {r.pedidos}</b> {r.pedidos === 1 ? 'pedido listo' : 'pedidos listos'}</p>
            <p className={r.faltan ? 'pp-falta' : ''}>{r.faltan ? <><b>{r.faltan === 1 ? 'Falta' : 'Faltan'} {r.faltan}</b> {r.faltan === 1 ? 'corte' : 'cortes'}{faltan && <> · {faltan}</>}</> : r.pedidos ? <b>No falta nada</b> : ''}</p>
            <p><b key={r.kg}>{textoKg(r.kg)}</b> ya pesados</p>
          </div>
          <div className="pp-barra" role="img" aria-label={`Listo el ${avance} por ciento`}><span style={{ transform: `scaleX(${avance / 100})` }} /></div>
          {vista.tarjetas.length || (orden.vista === 'repartos' && vista.grupos.length) ? (
            <main className="pp-hoja" key={actual}>
              {(hojas[actual] || []).map((col, i) => (
                <div className="pp-col" key={i}>{col.map((b, j) => <Bloque key={b.clave} b={b} orden={i * 2 + j} marcado={b.pedidos.some((id) => marcados.includes(id))} />)}</div>
              ))}
            </main>
          ) : <p className="pp-vacio">{orden.vista === 'repartos' ? 'Todavía no hay repartos para este día' : 'No hay pedidos para mostrar'}</p>}
        </>
      )}
      <footer className="pp-pie">
        <span>{sinConexion ? <strong className="pp-corte">Sin conexión: puede faltar lo último</strong>
          : vista.sinConfirmar > 0 && `${vista.sinConfirmar} ${vista.sinConfirmar === 1 ? 'pedido del bot espera' : 'pedidos del bot esperan'} que un gerente lo confirme`}</span>
        {hojas.length > 1 && <span className="pp-hojas">Hoja {actual + 1} de {hojas.length}</span>}
        <span>Si entra un cliente, tocá la pantalla</span>
      </footer>
    </div>
  );
}
