import { HORA, traerClima } from './datos';
import { useCadaTanto } from './useCadaTanto';
import { diaArgentina } from '../../../utils/clima';

const NUBE = 'M7 18h10a4 4 0 0 0 .6-7.95A6 6 0 0 0 6.1 11.1 3.5 3.5 0 0 0 7 18Z';
const DIBUJOS = {
  sol: <><circle cx="12" cy="12" r="4.2" /><path d="M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.5 1.5M17.2 17.2l1.5 1.5M18.7 5.3l-1.5 1.5M6.8 17.2l-1.5 1.5" /></>,
  nublado: <path d={NUBE} />,
  lluvia: <><path d={NUBE} transform="translate(0 -3.5)" /><path d="M8.5 17.5l-1 3M12.5 17.5l-1 3M16.5 17.5l-1 3" /></>,
};
const NOMBRES = { sol: 'Sol', nublado: 'Nublado', lluvia: 'Lluvia' };
const Icono = ({ estado }) => (
  <svg className={`widget-cielo widget-cielo-${estado}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{DIBUJOS[estado]}</svg>
);
const nombreDia = (fecha, hoy) => {
  if (fecha === hoy) return 'Hoy';
  const t = new Date(`${fecha}T12:00:00Z`).toLocaleDateString('es-AR', { weekday: 'long', timeZone: 'UTC' });
  return t[0].toUpperCase() + t.slice(1);
};

export const ClimaVista = ({ dato, estado, hoy }) => {
  const dias = (dato?.dias || []).filter((d) => d.fecha >= hoy);
  return (
    <section className="widget" aria-label="Clima de la semana">
      <div className="widget-titulo">Clima de la semana</div>
      {!dias.length ? (
        <p className="widget-nota" role="status">{estado === 'cargando' ? 'Cargando el clima…' : 'No se pudo traer el clima. Se vuelve a probar solo.'}</p>
      ) : (
        <>
          <div className="widget-ahora">
            {Number.isFinite(dato.actual) && <strong>{dato.actual}°</strong>}
            <span>Buenos Aires{Number.isFinite(dato.actual) && <small>Ahora</small>}</span>
          </div>
          <ul className="widget-dias">
            {dias.map((d) => (
              <li key={d.fecha}>
                <b>{nombreDia(d.fecha, hoy)}</b>
                <Icono estado={d.estado} />
                <span className="widget-estado">{NOMBRES[d.estado]}</span>
                <span className="widget-temp"><strong aria-label={`Máxima ${d.max} grados`}>{d.max}°</strong> <span aria-label={`mínima ${d.min} grados`}>{d.min}°</span></span>
              </li>
            ))}
          </ul>
          <p className="widget-fuente">Pronóstico: <a href="https://www.met.no/en" target="_blank" rel="noreferrer">MET Norway</a> (CC BY 4.0)</p>
        </>
      )}
    </section>
  );
};

const WidgetClima = () => <ClimaVista {...useCadaTanto(traerClima, HORA)} hoy={diaArgentina(Date.now())} />;
export default WidgetClima;
