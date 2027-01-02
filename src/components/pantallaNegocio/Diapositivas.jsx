// Las diapositivas comunes de la publicidad: bienvenida, precios del día, cómo trabajamos y el WhatsApp.
import qrWhatsapp from '../../assets/pantalla/qr-whatsapp.svg?url';
import { textoPrecio } from '../../utils/pantallaNegocio';
import { fotoDeCorte } from '../../utils/presentacion';
import { IMAGENES } from './imagenes';
import './Diapositivas.css';

const demora = (s) => ({ animationDelay: `${s}s` });

const Foto = ({ img }) => <div className="pd-foto"><img src={IMAGENES[img]} alt="" /></div>;

const Bienvenida = ({ t }) => (
  <div className="pd pd--foto">
    <div className="pd-texto">
      <p className="pn-kicker">Bienvenidos</p>
      <h2 className="pn-titulo">Qué bueno verte por acá</h2>
      <p className="pd-horario" style={demora(0.5)}>{t.horario}</p>
      <p className="pn-linea" style={demora(0.8)}>{t.direccion}<br />WhatsApp {t.whatsapp}</p>
    </div>
    <Foto img="foto-frente" />
  </div>
);

const Precios = ({ precios }) => {
  const lista = precios.slice(0, 10);
  const pocos = lista.length <= 5; // con pocos entra la foto al costado; con muchos, dos columnas
  return (
    <div className={`pd ${pocos ? 'pd--foto' : 'pd--ancho'}`}>
      <div className="pd-texto">
        <p className="pn-kicker">Precios del día</p>
        <h2 className="pn-titulo pn-titulo--chico">Hoy en el mostrador</h2>
        <ul className="pd-precios">
          {lista.map((p, i) => {
            const foto = fotoDeCorte(p.nombre);
            return (
              <li key={p.id} style={demora(0.3 + i * 0.18)}>
                <span className="pd-corte">{foto && <img src={IMAGENES[foto]} alt="" />}</span>
                <span className="pd-nombre">{p.nombre}</span><b>{textoPrecio(p.precio)}<small> /kg</small></b>
              </li>
            );
          })}
        </ul>
      </div>
      {pocos && <Foto img="foto-cortes" />}
    </div>
  );
};

const PASOS = [
  ['1', 'Pedís', 'Por WhatsApp, por la página o en el local.'],
  ['2', 'Armamos', 'Cortamos y pesamos tu pedido.'],
  ['3', 'Repartimos', 'Te lo llevamos, o lo retirás.'],
  ['4', 'Recibís tu comprobante', 'Con el detalle de cada corte.'],
];
const Trabajamos = () => (
  <div className="pd pd--ancho">
    <div className="pd-texto">
      <p className="pn-kicker">Cómo trabajamos</p>
      <h2 className="pn-titulo pn-titulo--chico">Cuatro pasos, sin vueltas</h2>
      <ol className="pn-pasos">
        {PASOS.map(([n, t, d], i) => (
          <li key={n} style={demora(0.2 + i * 0.35)}><span className="pn-paso-n">{n}</span><b>{t}</b><span>{d}</span></li>
        ))}
      </ol>
    </div>
  </div>
);

// Una charla como las del bot: el cliente manda un audio, el bot anota (mismas palabras que functions/src/cerebro.js).
const Bot = ({ t }) => (
  <div className="pd pd--bot">
    <div className="pd-texto">
      <p className="pn-kicker">Pedí sin moverte</p>
      <h2 className="pn-titulo">Escribinos o mandá un audio</h2>
      <div className="pd-wa">
        <img src={qrWhatsapp} alt="Código QR del WhatsApp" />
        <p className="pn-linea">Escaneá y se abre el chat<b className="pd-numero">{t.whatsapp}</b></p>
      </div>
    </div>
    <div className="pd-charla" aria-hidden="true">
      <div className="pd-globo pd-globo--mio" style={demora(0.5)}>
        <span className="pd-audio"><i className="pd-play" />{Array.from({ length: 18 }, (_, i) => <i key={i} style={{ height: `${28 + ((i * 37) % 62)}%`, animationDelay: `${(i % 6) * 0.13}s` }} />)}</span>
      </div>
      <div className="pd-globo pd-globo--mio" style={demora(1.3)}>10 kilos de bondiola y 5 de pechito</div>
      <div className="pd-globo" style={demora(2.4)}>Anoté:<br />• 10 kg Bondiola<br />• 5 kg Pechito<br /><br />¿Está completo el pedido?</div>
      <div className="pd-globo pd-globo--mio" style={demora(3.8)}>Sí, está completo</div>
    </div>
  </div>
);

const TIPOS = { bienvenida: Bienvenida, precios: Precios, trabajamos: Trabajamos, bot: Bot };
export default function Diapositiva({ id, precios, t }) {
  const Tipo = TIPOS[id];
  return <Tipo precios={precios} t={t} />;
}
