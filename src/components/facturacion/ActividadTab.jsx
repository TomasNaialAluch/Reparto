import Paginador, { usePaginas } from './Paginador';
import { useActividadFacturacion } from '../../hooks/useActividadFacturacion';
import { textoAccion } from '../../utils/anulacion';

/** Registro de actividad: quién hizo qué y cuándo en Facturación. Solo lectura. */
export default function ActividadTab() {
  const { entradas, loading, hayMas, verMas } = useActividadFacturacion();
  const pag = usePaginas({ cantidad: entradas.length, porPagina: 25, hayMas, pedirMas: verMas });
  const enPantalla = entradas.slice(pag.desde, pag.hasta);
  return (
    <div>
      <p className="fz-suave" style={{ marginTop: 0 }}>Cada boleta creada, factura emitida y anulación queda acá con la persona, el día y la hora. No se puede editar ni borrar.</p>
      {loading ? <div className="fz-vacio">Cargando…</div> : entradas.length === 0 ? (
        <div className="fz-vacio">Todavía no hay actividad registrada.</div>
      ) : (
        <table className="fz-tabla">
          <caption className="visually-hidden">Registro de actividad de Facturación</caption>
          <thead><tr><th scope="col">Fecha y hora</th><th scope="col">Quién</th><th scope="col">Qué hizo</th><th scope="col">Detalle</th></tr></thead>
          <tbody>
            {enPantalla.map((e) => (
              <tr key={e.id}>
                <td className="fz-suave" style={{ whiteSpace: 'nowrap' }}>{new Date(e.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                <td>{e.usuario}</td>
                <td><span className={`fz-etq ${e.accion === 'factura_anulada' ? 'fz-etq--falta' : 'fz-etq--info'}`}>{textoAccion(e.accion)}</span></td>
                <td className="fz-suave">{e.detalle}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {!loading && <Paginador pag={pag} cantidad={entradas.length} nombre="entradas" />}
    </div>
  );
}
