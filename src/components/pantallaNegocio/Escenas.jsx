// Las escenas animadas del modo publicidad. Solo dibujan: cuándo pasa cada una lo decide PantallaNegocio.
import { useEffect, useState } from 'react';
import qrTrinidad from '../../assets/pantalla/qr-trinidad.svg?url';
import qrRosita from '../../assets/pantalla/qr-rosita.svg?url';
import logoRosita from '../../assets/pantalla/logo-rosita.svg?url';
import { DIRECCION_ROSITA, DIRECCION_WEB, nombreDia } from '../../utils/presentacion';
import { textoPrecio } from '../../utils/pantallaNegocio';
import { IMAGENES } from './imagenes';
import './Escenas.css';

/** El texto que se va diciendo, palabra por palabra, a lo largo de `segundos`. */
const Dicho = ({ texto, segundos }) => {
  const palabras = texto.split(' ');
  return (
    <p className="es-dicho">
      {palabras.map((p, i) => <span key={i} style={{ animationDelay: `${(i / palabras.length) * segundos * 0.86 + 0.2}s` }}>{p} </span>)}
    </p>
  );
};

/** Avanza de 0 a `total - 1`, repartido en `segundos`. */
const usePaso = (total, segundos) => {
  const [paso, setPaso] = useState(0);
  useEffect(() => {
    if (total < 2) return undefined;
    const id = setInterval(() => setPaso((p) => Math.min(total - 1, p + 1)), (segundos / total) * 1000);
    return () => clearInterval(id);
  }, [total, segundos]);
  return paso;
};

const Celular = ({ pasos, segundos }) => {
  const paso = usePaso(pasos.length, segundos);
  const cada = segundos / pasos.length;
  return (
    <div className="es-celu" aria-hidden="true">
      <div className="es-celu-vidrio">
        {pasos.map((p, i) => (
          <div key={i} className={`es-captura${i === paso ? ' es-captura--on' : ''}`}
            style={p.toque && { transformOrigin: `${p.toque[0]}% ${p.toque[1]}%`, '--demora': `${cada * 0.35}s` }} data-zoom={p.toque ? '' : undefined}>
            <img src={IMAGENES[p.img]} alt="" />
            {p.toque && i === paso && <i className="es-toque" style={{ left: `${p.toque[0]}%`, top: `${p.toque[1]}%`, animationDelay: `${cada * 0.55}s` }} />}
          </div>
        ))}
      </div>
    </div>
  );
};

const QrChico = () => (
  <div className="es-qr-chico"><img src={qrTrinidad} alt="" /><span>Escaneá y entrá<b>{DIRECCION_WEB}</b></span></div>
);

const Qr = ({ e, segundos }) => (
  <div className="es es--dos">
    <div className="es-texto">
      <p className="pn-kicker">Frigorífico La Trinidad</p>
      <h2 className="es-titulo">{e.titulo}</h2>
      <Dicho texto={e.texto} segundos={segundos} />
    </div>
    <div className="es-qr-marco">
      <div className="es-qr"><img src={qrTrinidad} alt={`Código QR de ${DIRECCION_WEB}`} /><i className="es-qr-luz" /></div>
      <p className="es-direccion">{DIRECCION_WEB}</p>
    </div>
  </div>
);

const ConCelular = ({ e, segundos }) => (
  <div className="es es--dos">
    <div className="es-texto">
      <p className="pn-kicker">Cómo usar la página</p>
      <h2 className="es-titulo">{e.titulo}</h2>
      <Dicho texto={e.texto} segundos={segundos} />
      <QrChico />
    </div>
    <Celular pasos={e.pasos} segundos={segundos} />
  </div>
);

const Rosita = ({ e, segundos }) => (
  <div className="es es--dos es--rosita">
    <div className="es-texto">
      <img className="es-logo-rosita" src={logoRosita} alt="Rosita Carnicería" />
      <h2 className="es-titulo">{e.titulo}</h2>
      <Dicho texto={e.texto} segundos={segundos} />
      <div className="es-qr-chico es-qr-chico--grande"><img src={qrRosita} alt="Código QR de Rosita" /><span>Escaneá y entrá<b>{DIRECCION_ROSITA}</b></span></div>
    </div>
    <Celular pasos={e.pasos} segundos={segundos} />
  </div>
);

const Fotos = ({ e, segundos }) => {
  const paso = usePaso(e.fotos.length, segundos);
  return (
    <div className="es es--fotos">
      {e.fotos.map((f, i) => (
        <div key={f} className={`es-foto${i === paso ? ' es-foto--on' : ''}`} style={{ animationDuration: `${segundos + 4}s` }}>
          <img className="es-foto-fondo" src={IMAGENES[f]} alt="" /><img src={IMAGENES[f]} alt="" />
        </div>
      ))}
      <div className="es-pie">
        <p className="pn-kicker">Nuestra historia</p>
        <h2 className="es-titulo">{e.titulo}</h2>
        <Dicho texto={e.texto} segundos={segundos} />
      </div>
    </div>
  );
};

const Productos = ({ e, segundos }) => (
  <div className="es es--productos">
    <div className="es-centro">
      <p className="pn-kicker">Nuestros cortes</p>
      <h2 className="es-titulo">{e.titulo}</h2>
      <Dicho texto={e.texto} segundos={segundos} />
    </div>
    {/* Dos veces la misma tira, para que el desfile no tenga corte */}
    <div className="es-desfile"><div className="es-tira" style={{ animationDuration: `${Math.max(24, segundos * 2.6)}s` }}>
      {[...e.productos, ...e.productos].map(([img, nombre], i) => (
        <figure key={i}><img src={IMAGENES[img]} alt="" /><figcaption>{nombre}</figcaption></figure>
      ))}
    </div></div>
  </div>
);

const Cielo = ({ estado }) => (
  <svg className={`es-cielo es-cielo--${estado}`} viewBox="0 0 64 64" aria-hidden="true">
    {estado === 'sol' && <><g className="es-rayos">{[0, 45, 90, 135, 180, 225, 270, 315].map((g) => <path key={g} d="M32 6v7" transform={`rotate(${g} 32 32)`} />)}</g><circle cx="32" cy="32" r="12" /></>}
    {estado !== 'sol' && <path className="es-nube" d="M19 44a10 10 0 0 1 1-20 14 14 0 0 1 26 3 9 9 0 0 1 0 17z" />}
    {estado === 'lluvia' && <path className="es-gotas" d="M24 50l-2 5M33 50l-2 5M42 50l-2 5" />}
  </svg>
);
const CIELOS = { sol: 'Sol', nublado: 'Nublado', lluvia: 'Lluvia' };
const Clima = ({ e, segundos }) => (
  <div className="es es--datos">
    <p className="pn-kicker">Buenos Aires</p>
    <h2 className="es-titulo">{e.titulo}</h2>
    <div className="es-dias">
      {e.dias.map((d, i) => (
        <div key={d.fecha} className="es-dia" style={{ animationDelay: `${0.15 * i}s` }}>
          <b>{d.fecha === e.hoy ? 'Hoy' : nombreDia(d.fecha)}</b><Cielo estado={d.estado} /><small>{CIELOS[d.estado]}</small>
          <span><strong>{Math.round(d.max)}°</strong> {Math.round(d.min)}°</span>
        </div>
      ))}
    </div>
    {e.texto && <Dicho texto={e.texto} segundos={segundos} />}
    <p className="es-fuente">Pronóstico: MET Norway (CC BY 4.0)</p>
  </div>
);

const hora = (f) => new Date(f).toLocaleString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });
const Dolar = ({ e }) => (
  <div className="es es--datos">
    <p className="pn-kicker">Cotización</p>
    <h2 className="es-titulo">{e.titulo}</h2>
    <div className="es-dolares">
      {e.filas.map((d, i) => (
        <div key={d.casa} className="es-dolar" style={{ animationDelay: `${0.2 * i}s` }}>
          <b>{d.nombre}</b>
          <span>Compra<strong>{textoPrecio(d.compra)}</strong></span><span>Venta<strong>{textoPrecio(d.venta)}</strong></span>
          <small>Actualizado: {hora(d.fechaActualizacion)} hs</small>
        </div>
      ))}
    </div>
    <p className="es-fuente">Fuente: DolarApi.com</p>
  </div>
);

const TEMAS = { carne: 'El mundo de la carne', economia: 'Economía', gobierno: 'Gobierno' };
const Noticia = ({ e, segundos }) => (
  <div className="es es--noticia">
    <p className="pn-kicker">{TEMAS[e.tema]}</p>
    <h2 className="es-titulo">{e.titulo}</h2>
    <Dicho texto={e.resumen} segundos={segundos} />
    <p className="es-fuente">Fuente: {e.fuente} · {new Date(e.publicada).toLocaleDateString('es-AR', { timeZone: 'America/Argentina/Buenos_Aires' })}. Resumen hecho con inteligencia artificial.</p>
  </div>
);

const TIPOS = { qr: Qr, celular: ConCelular, rosita: Rosita, fotos: Fotos, productos: Productos, clima: Clima, dolar: Dolar, noticia: Noticia };
export default function Escena({ escena, segundos }) {
  const Tipo = TIPOS[escena.tipo];
  return <Tipo e={escena} segundos={segundos} />;
}
