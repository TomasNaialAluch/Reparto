import React, { useCallback, useEffect, useState } from 'react';
import { traerDolar, traerMercados, traerPortal } from './noticiasFuentes';
import './Noticias.css';

const useFuente = (traer, vuelta) => {
  const [estado, setEstado] = useState({ datos: null, error: false, cargando: true });
  useEffect(() => {
    let vigente = true;
    setEstado((e) => ({ ...e, cargando: true }));
    traer()
      .then((datos) => vigente && setEstado({ datos, error: false, cargando: false }))
      // Si falla al actualizar, queda lo que ya se veía.
      .catch(() => vigente && setEstado((e) => ({ datos: e.datos, error: true, cargando: false })));
    return () => { vigente = false; };
  }, [traer, vuelta]);
  return estado;
};

const NO_CARGO = 'No se pudo cargar. Tocá "Actualizar" para probar de nuevo.';

const Aviso = ({ children }) => <p className="noticias__aviso">{children}</p>;

const Bloque = ({ titulo, fuente, origen, children }) => (
  <section className="noticias__bloque" aria-label={titulo} aria-busy={fuente.cargando}>
    <h2>{titulo}</h2>
    {fuente.datos ? children(fuente.datos) : <Aviso>{fuente.error ? NO_CARGO : 'Cargando…'}</Aviso>}
    {fuente.datos && fuente.error && <Aviso>No se pudo actualizar: esto es lo último que llegó.</Aviso>}
    <p className="noticias__origen">Fuente: {origen}</p>
  </section>
);

const EN_AR = { timeZone: 'America/Argentina/Buenos_Aires' };
const dia = (f) =>
  new Date(f).toLocaleDateString('es-AR', { ...EN_AR, weekday: 'long', day: 'numeric', month: 'numeric' });
const hora = (f) =>
  new Date(f).toLocaleTimeString('es-AR', { ...EN_AR, hour: '2-digit', minute: '2-digit', hour12: false });
const numero = (n, decimales = 2) => n.toLocaleString('es-AR', { maximumFractionDigits: decimales });

const Titulares = ({ lista }) => (
  <ul className="noticias__lista">
    {lista.map((n) => (
      <li key={n.link}>
        <a href={n.link} target="_blank" rel="noreferrer">
          {n.titulo}
          <small>
            {n.diario}
            {n.fecha ? ` · ${dia(n.fecha)}, ${hora(n.fecha)}` : ''}
          </small>
        </a>
      </li>
    ))}
  </ul>
);

const Partido = ({ titulo, partido }) => (
  <div className="noticias__partido">
    <small>
      {titulo}
      {partido.fecha ? ` · ${dia(partido.fecha)}, ${hora(partido.fecha)}` : ''}
    </small>
    <strong>
      {partido.estado === 'pre'
        ? `${partido.local.nombre} vs. ${partido.visitante.nombre}`
        : `${partido.local.nombre} ${partido.local.goles ?? '-'} - ${partido.visitante.goles ?? '-'} ${partido.visitante.nombre}`}
    </strong>
  </div>
);

// Los primeros cinco y, si Boca quedó más abajo, también su fila.
const Tabla = ({ tabla }) => (
  <table>
    <caption>Tabla · {tabla.grupo.replace('Group', 'Grupo')}</caption>
    <thead>
      <tr><th>Equipo</th><th>Jugados</th><th>Puntos</th></tr>
    </thead>
    <tbody>
      {tabla.equipos.filter((e) => e.puesto <= 5 || e.boca).map((e) => (
        <tr key={e.nombre} className={e.boca ? 'noticias__boca' : undefined}>
          <td>{e.puesto}. {e.nombre}</td>
          <td>{e.jugados}</td>
          <td>{e.puntos}</td>
        </tr>
      ))}
    </tbody>
  </table>
);

const PuestoDeBoca = ({ tabla }) => {
  const boca = tabla?.equipos.find((e) => e.boca);
  if (!boca) return null;
  return (
    <p className="noticias__destacado">
      Va <strong>{boca.puesto}.º</strong> en el {tabla.grupo.replace('Group', 'Grupo')} con{' '}
      <strong>{boca.puntos} puntos</strong>.
    </p>
  );
};

// Portal del día: noticias, dólar, mercados y Boca.
const Noticias = () => {
  const [vuelta, setVuelta] = useState(0);
  const portal = useFuente(traerPortal, vuelta);
  const dolar = useFuente(traerDolar, vuelta);
  const mercados = useFuente(traerMercados, vuelta);
  const actualizar = useCallback(() => setVuelta((v) => v + 1), []);
  const cargando = portal.cargando || dolar.cargando || mercados.cargando;

  return (
    <div className="noticias">
      <header className="noticias__encabezado">
        <h1>Noticias</h1>
        <button type="button" onClick={actualizar} disabled={cargando}>
          {cargando ? 'Actualizando…' : 'Actualizar'}
        </button>
      </header>

      <Bloque titulo="Las 3 últimas" fuente={portal} origen="Ámbito, La Nación y Clarín">
        {(d) => (d.noticias ? <Titulares lista={d.noticias} /> : <Aviso>{NO_CARGO}</Aviso>)}
      </Bloque>

      <Bloque titulo="Dólar" fuente={dolar} origen="dolarapi.com">
        {(filas) => (
          <table>
            <thead>
              <tr><th>Tipo</th><th>Compra</th><th>Venta</th></tr>
            </thead>
            <tbody>
              {filas.map((f) => (
                <tr key={f.nombre}>
                  <td>{f.nombre}<small>{dia(f.fecha)}, {hora(f.fecha)}</small></td>
                  <td>$ {numero(f.compra)}</td>
                  <td>$ {numero(f.venta)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Bloque>

      <Bloque titulo="Mercados" fuente={mercados} origen="argentinadatos.com y data912.com">
        {({ riesgo, acciones }) => (
          <>
            <p className="noticias__destacado">
              Riesgo país: <strong>{riesgo ? `${numero(riesgo.valor, 0)} puntos` : 'sin dato'}</strong>
            </p>
            {acciones.length > 0 ? (
              <table>
                <caption>Acciones argentinas en Nueva York</caption>
                <thead>
                  <tr><th>Empresa</th><th>Precio</th><th>En el día</th></tr>
                </thead>
                <tbody>
                  {acciones.map((a) => (
                    <tr key={a.nombre}>
                      <td>{a.nombre}</td>
                      <td>US$ {numero(a.precio)}</td>
                      <td className={a.cambio < 0 ? 'noticias__baja' : 'noticias__suba'}>
                        {a.cambio < 0 ? '▼ bajó' : '▲ subió'} {numero(Math.abs(a.cambio), 1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <Aviso>No llegaron las acciones.</Aviso>
            )}
          </>
        )}
      </Bloque>

      <Bloque titulo="Boca Juniors" fuente={portal} origen="ESPN">
        {({ boca }) =>
          boca ? (
            <>
              <PuestoDeBoca tabla={boca.tabla} />
              {boca.enVivo && <Partido titulo="Jugando ahora" partido={boca.enVivo} />}
              {boca.ultimo && <Partido titulo="Último partido" partido={boca.ultimo} />}
              {boca.proximo ? (
                <Partido titulo="Próximo partido" partido={boca.proximo} />
              ) : (
                <Aviso>Todavía no hay próximo partido confirmado.</Aviso>
              )}
              {boca.tabla && <Tabla tabla={boca.tabla} />}
            </>
          ) : (
            <Aviso>{NO_CARGO}</Aviso>
          )
        }
      </Bloque>
    </div>
  );
};

export default Noticias;
