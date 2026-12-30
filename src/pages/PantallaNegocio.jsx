// Segunda pantalla del negocio: la que mira el cliente (monitor por HDMI). Se abre a pantalla completa desde
// "Pantalla del negocio" (panel de control). Muestra animaciones, y cuando se manda una boleta, la boleta con su
// total, y lo dice en voz alta. No tiene botones ni datos internos: nada de costos ni saldos.
import { useEffect, useMemo, useRef, useState } from 'react';
import logoBlanco from '../assets/facturacion/logo-trinidad-blanco.png?url';
import { diapositivasQueGiran, facturaVencida, fraseFactura, textoPrecio, textosFijos, SEGUNDOS_FACTURA } from '../utils/pantallaNegocio';
import { usePantallaNegocio } from '../hooks/usePantallaNegocio';
import './PantallaNegocio.css';

const kg = (n) => Number(n).toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

const Bienvenida = ({ t }) => (
  <div className="pn-slide pn-slide--centro">
    <p className="pn-kicker">Bienvenidos</p>
    <h2 className="pn-titulo">Qué bueno verte<br />por acá</h2>
    <p className="pn-linea">{t.horario}</p>
    <p className="pn-linea pn-linea--suave">{t.direccion} · {t.telefono}</p>
  </div>
);

const Precios = ({ precios }) => (
  <div className="pn-slide">
    <p className="pn-kicker">Precios del día</p>
    <h2 className="pn-titulo pn-titulo--chico">Hoy en el mostrador</h2>
    <ul className="pn-precios">
      {precios.slice(0, 10).map((p) => (
        <li key={p.id}><span>{p.nombre}</span><i aria-hidden="true" /><b>{textoPrecio(p.precio)}<small> / kg</small></b></li>
      ))}
    </ul>
  </div>
);

const PASOS_TRABAJAMOS = [
  ['1', 'Pedís', 'Por WhatsApp, por teléfono o en el local.'],
  ['2', 'Armamos', 'Cortamos y pesamos tu pedido.'],
  ['3', 'Repartimos', 'Te lo llevamos, o lo retirás.'],
  ['4', 'Recibís tu comprobante', 'Con el detalle de cada corte.'],
];
const Trabajamos = () => (
  <div className="pn-slide">
    <p className="pn-kicker">Cómo trabajamos</p>
    <h2 className="pn-titulo pn-titulo--chico">Cuatro pasos, sin vueltas</h2>
    <ol className="pn-pasos">
      {PASOS_TRABAJAMOS.map(([n, t, d], i) => (
        <li key={n} style={{ animationDelay: `${0.2 + i * 0.35}s` }}><span className="pn-paso-n">{n}</span><b>{t}</b><span>{d}</span></li>
      ))}
    </ol>
  </div>
);

const Bot = ({ t }) => (
  <div className="pn-slide pn-slide--centro">
    <p className="pn-kicker">Pedí sin moverte</p>
    <h2 className="pn-titulo">Escribinos o mandá un audio</h2>
    <p className="pn-numero">{t.whatsapp}</p>
    <p className="pn-linea">Decinos qué cortes necesitás, cuántos kilos y para cuándo.</p>
  </div>
);

const MAX_FILAS = 6; // más no entran sin tapar el total
const Factura = ({ f }) => (
  <div className="pn-factura">
    <header>
      <p className="pn-kicker">Tu compra</p>
      <h2 className="pn-factura-cliente">{f.cliente || 'Consumidor final'}</h2>
      <p className="pn-linea pn-linea--suave">Comprobante N° {f.numero} · {f.fecha}</p>
    </header>
    <div className="pn-factura-tabla" role="table" aria-label="Detalle de la compra">
      {f.filas.slice(0, MAX_FILAS).map((r, i) => (
        <div key={i} className={`pn-fila${r.ajuste ? ' pn-fila--ajuste' : ''}`} role="row" style={{ animationDelay: `${0.05 * i}s` }}>
          <span role="cell">{r.producto}</span>
          <span role="cell">{r.kg !== null ? `${kg(r.kg)} kg` : ''}</span>
          <b role="cell">{textoPrecio(r.importe)}</b>
        </div>
      ))}
      {f.filas.length > MAX_FILAS && <div className="pn-fila pn-fila--mas">y {f.filas.length - MAX_FILAS} renglones más</div>}
    </div>
    <footer className="pn-total"><span>{f.soloCompra ? 'Total de la compra' : 'Total a pagar'}</span><b>{textoPrecio(f.total)}</b></footer>
  </div>
);

export default function PantallaNegocio() {
  const { estado, ajustes, volverAlCarrusel } = usePantallaNegocio();
  const [indice, setIndice] = useState(0);
  const [ahora, setAhora] = useState(() => Date.now());
  const [vozLista, setVozLista] = useState(false); // el navegador pide un toque en esta ventana antes de hablar
  const dichaRef = useRef(0);
  const t = useMemo(() => textosFijos(), []);
  const giran = useMemo(() => diapositivasQueGiran(ajustes), [ajustes]);

  // Carrusel: pasa a la siguiente cada tanto. Con "reducir movimiento" igual pasa, pero sin animaciones (lo maneja el CSS).
  useEffect(() => {
    if (estado.modo !== 'carrusel' || giran.length < 2) return undefined;
    const id = setInterval(() => setIndice((i) => (i + 1) % giran.length), ajustes.segundos * 1000);
    return () => clearInterval(id);
  }, [estado.modo, giran.length, ajustes.segundos]);

  // Reloj: para saber cuándo vence la factura.
  useEffect(() => {
    if (estado.modo !== 'factura') return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [estado.modo, estado.enviadoEn]);
  useEffect(() => { if (facturaVencida(estado, ahora)) volverAlCarrusel(); }, [estado, ahora, volverAlCarrusel]);

  // Si la boleta se va antes de terminar de hablar, se calla.
  useEffect(() => { if (estado.modo !== 'factura') window.speechSynthesis?.cancel(); }, [estado.modo]);

  // Voz: una sola vez por factura enviada.
  useEffect(() => {
    if (estado.modo !== 'factura' || !ajustes.voz || !vozLista || dichaRef.current === estado.enviadoEn) return;
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
    dichaRef.current = estado.enviadoEn;
    const voz = new SpeechSynthesisUtterance(fraseFactura(estado.factura));
    voz.lang = 'es-AR';
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(voz);
  }, [estado, ajustes.voz, vozLista]);

  const pantallaCompleta = () => {
    setVozLista(true);
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const actual = giran.length ? giran[indice % giran.length] : 'bienvenida';
  const restante = Math.min(SEGUNDOS_FACTURA, Math.max(0, SEGUNDOS_FACTURA - Math.floor((ahora - estado.enviadoEn) / 1000)));

  return (
    <div className="pn" data-modo={estado.modo} onClick={vozLista ? undefined : pantallaCompleta}>
      <img className="pn-logo" src={logoBlanco} alt="Frigorífico La Trinidad" />
      {estado.modo === 'apagada' ? null : estado.modo === 'factura' ? (
        <Factura f={estado.factura} />
      ) : (
        <div key={actual} className="pn-escena">
          {actual === 'bienvenida' && <Bienvenida t={t} />}
          {actual === 'precios' && <Precios precios={ajustes.precios} />}
          {actual === 'trabajamos' && <Trabajamos />}
          {actual === 'bot' && <Bot t={t} />}
        </div>
      )}
      {estado.modo === 'carrusel' && giran.length > 1 && (
        <div className="pn-puntos" aria-hidden="true">{giran.map((id, i) => <span key={id} className={i === indice % giran.length ? 'on' : ''} />)}</div>
      )}
      {estado.modo === 'factura' && <div className="pn-cuenta" aria-hidden="true">{restante}s</div>}
      {!vozLista && estado.modo !== 'apagada' && <p className="pn-activar">Tocá una vez esta pantalla para activar la voz y el modo pantalla completa</p>}
    </div>
  );
}
