// Segunda pantalla del negocio: la que mira el cliente (monitor por HDMI). Se abre a pantalla completa desde
// "Pantalla del negocio" (panel de control). Muestra animaciones, y cuando se manda una boleta, la boleta con su
// total, y lo dice en voz alta. No tiene botones ni datos internos: nada de costos ni saldos.
import { useEffect, useMemo, useRef, useState } from 'react';
import logoBlanco from '../assets/facturacion/logo-trinidad-blanco.png?url';
import { diapositivasQueGiran, facturaVencida, fraseFactura, lecturaCompleta, textoPrecio, textosFijos, SEGUNDOS_FACTURA } from '../utils/pantallaNegocio';
import { armarPresentacion, leTocaHablar, segundosDeLectura } from '../utils/presentacion';
import { useClimaYNoticias, useDolarPantalla } from '../hooks/usePublicidadDatos';
import Escena from '../components/pantallaNegocio/Escenas';
import { precargar } from '../components/pantallaNegocio/imagenes';
import { adelantar, callar, decir, prepararVoz } from '../components/pantallaNegocio/voz';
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

/**
 * El modo publicidad: gira entre las diapositivas y las escenas. Las escenas siempre se ven animadas y con el texto;
 * además hablan cada tantos minutos (lo elige el panel), en una vuelta entera, y ahí cada una espera a que termine la voz.
 */
function Publicidad({ ajustes, desdeYa, conVoz, t }) {
  const datos = useClimaYNoticias(ajustes.partes.clima || ajustes.partes.noticias_carne || ajustes.partes.noticias_generales);
  const dolar = useDolarPantalla(ajustes.partes.dolar);
  const armarCola = () => [
    ...diapositivasQueGiran(ajustes).map((id) => ({ id, diapositiva: true })),
    ...armarPresentacion(ajustes.partes, { ...datos, dolar }),
  ];
  const [actual, setActual] = useState(() => {
    const cola = armarCola();
    return { item: (desdeYa && cola.find((x) => !x.diapositiva)) || cola[0] || { id: 'bienvenida', diapositiva: true }, vuelta: 0 };
  });
  const ultimaVoz = useRef(0);
  const hablando = useRef(false); // esta vuelta habla
  const vivo = useRef(null); // lo último de cada cosa, sin reiniciar la escena que se está viendo
  useEffect(() => { vivo.current = { ajustes, conVoz, armarCola }; });

  const { item, vuelta } = actual;
  const segundos = item.diapositiva ? ajustes.segundos : segundosDeLectura(item);

  useEffect(() => {
    let sigue = true;
    let reloj = null;
    const { ajustes: a, conVoz: puede, armarCola: cola } = vivo.current;
    const pasar = () => {
      if (!sigue) return;
      const nueva = vivo.current.armarCola();
      const i = nueva.findIndex((x) => x.id === item.id);
      setActual({ item: nueva[(i + 1) % nueva.length] || item, vuelta: vuelta + 1 });
    };
    const primera = cola().find((x) => !x.diapositiva);
    if (item.diapositiva) hablando.current = false;
    else if (item.id === primera?.id) {
      hablando.current = puede && leTocaHablar(a, ultimaVoz.current, Date.now());
      if (hablando.current) ultimaVoz.current = Date.now();
    }
    const minimo = new Promise((ok) => { reloj = setTimeout(ok, segundos * 1000); });
    if (hablando.current && a.vozPublicidad) {
      const lo = cola();
      const siguiente = lo[(lo.findIndex((x) => x.id === item.id) + 1) % lo.length];
      if (siguiente?.texto) adelantar(siguiente.texto, siguiente.id);
    }
    if (hablando.current && a.vozPublicidad && item.texto) {
      decir(item.texto, { id: item.id, volumen: a.volumen }).then((dicho) => {
        if (dicho) reloj = setTimeout(pasar, 900);
        else minimo.then(pasar); // no se pudo hablar: queda el tiempo de lectura
      });
    } else minimo.then(pasar);
    return () => { sigue = false; clearTimeout(reloj); callar(); };
    // Solo arranca de nuevo al cambiar de escena.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [vuelta]);

  // Si la apagan desde el panel, se calla en el momento.
  useEffect(() => { if (!ajustes.vozPublicidad) callar(); }, [ajustes.vozPublicidad]);

  useEffect(() => { precargar(armarPresentacion(ajustes.partes)); }, [ajustes.partes]);

  return (
    <div key={vuelta} className="pn-escena-publicidad">
      {item.diapositiva ? (
        <div className="pn-escena">
          {item.id === 'bienvenida' && <Bienvenida t={t} />}
          {item.id === 'precios' && <Precios precios={ajustes.precios} />}
          {item.id === 'trabajamos' && <Trabajamos />}
          {item.id === 'bot' && <Bot t={t} />}
        </div>
      ) : <Escena escena={item} segundos={segundos} />}
    </div>
  );
}

export default function PantallaNegocio() {
  const { estado, ajustes, volverAlCarrusel } = usePantallaNegocio();
  const [ahora, setAhora] = useState(() => Date.now());
  // El navegador pide un toque en esta ventana antes de dejar hablar. Si ya lo hubo, no se pide otro.
  const [vozLista, setVozLista] = useState(() => !!navigator.userActivation?.hasBeenActive);
  const [leyendo, setLeyendo] = useState(false); // la boleta no se va mientras se está leyendo
  const dichaRef = useRef(0);
  const turnoRef = useRef(0); // cambia cuando se va la boleta: lo que quedaba por decir no se dice
  const t = useMemo(() => textosFijos(), []);
  const { modo, enviadoEn, factura, leer } = estado;

  // Reloj: para saber cuándo vence la boleta.
  useEffect(() => {
    if (modo !== 'factura') return undefined;
    const id = setInterval(() => setAhora(Date.now()), 1000);
    return () => clearInterval(id);
  }, [modo, enviadoEn]);
  useEffect(() => { if (!leyendo && facturaVencida(estado, ahora)) volverAlCarrusel(); }, [estado, ahora, leyendo, volverAlCarrusel]);

  // Voz de la boleta: una sola vez por boleta enviada. Si se va antes, se calla.
  useEffect(() => {
    if (modo !== 'factura' || !vozLista) return undefined;
    if (ajustes.voz && leer !== 'nada' && dichaRef.current !== enviadoEn) {
      dichaRef.current = enviadoEn;
      setLeyendo(true);
      const texto = leer === 'todo' ? lecturaCompleta(factura) : fraseFactura(factura);
      const turno = turnoRef.current;
      const vigente = () => turnoRef.current === turno;
      // El saludo está grabado: mientras suena, se arma lo que sigue.
      adelantar(texto);
      decir('¡Listo! Esta es tu boleta.', { id: 'boleta', volumen: ajustes.volumen })
        .then(() => vigente() && decir(texto, { volumen: ajustes.volumen }))
        .then(() => { if (vigente()) setLeyendo(false); });
    }
    return undefined;
  }, [modo, enviadoEn, factura, leer, ajustes.voz, ajustes.volumen, vozLista]);
  useEffect(() => () => { turnoRef.current += 1; setLeyendo(false); callar(); }, [modo, enviadoEn]);

  const pantallaCompleta = () => {
    setVozLista(true);
    if (!document.fullscreenElement) document.documentElement.requestFullscreen?.().catch(() => {});
  };

  useEffect(() => { if (vozLista) prepararVoz(); }, [vozLista]);

  const publicidad = modo === 'carrusel' || modo === 'presentacion';
  const restante = Math.min(SEGUNDOS_FACTURA, Math.max(0, SEGUNDOS_FACTURA - Math.floor((ahora - enviadoEn) / 1000)));

  return (
    <div className="pn" data-modo={modo} onClick={vozLista ? undefined : pantallaCompleta}>
      <div className="pn-fondo" aria-hidden="true"><i /><i /><i /></div>
      {/* Al dar el primer toque, o con una orden nueva, arranca otra vez */}
      {publicidad && <Publicidad key={`${enviadoEn}-${vozLista}`} ajustes={ajustes} desdeYa={modo === 'presentacion' || vozLista} conVoz={vozLista} t={t} />}
      {modo === 'factura' && <Factura f={factura} />}
      {modo !== 'apagada' && <img className="pn-logo" src={logoBlanco} alt="Frigorífico La Trinidad" />}
      {modo === 'factura' && <div className="pn-cuenta" aria-hidden="true">{restante}s</div>}
      {vozLista && modo !== 'apagada' && <p className="pn-ia">Voz hecha con inteligencia artificial</p>}
      {!vozLista && modo !== 'apagada' && <p className="pn-activar">Tocá una vez esta pantalla para activar la voz y el modo pantalla completa</p>}
    </div>
  );
}
