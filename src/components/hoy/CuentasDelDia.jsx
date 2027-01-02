// Las dos columnas de abajo de la hoja: a quién cobrarle y a quién pagarle.
import { useMemo, useState } from 'react';
import { esDeCuentas, leerCuenta } from '../../utils/cuentasDia';
import { calcularDeudores } from '../../utils/deudores';
import { useDeudores } from '../../hooks/useDeudores';
import { normalizarNombre } from '../../utils/nombres';
import { formatCurrency } from '../../utils/money';
import { fechaCorta } from '../../utils/agenda';
import { IconTrash } from '../gestionSemanal/icons';

const TITULOS = {
  cobrar: { titulo: 'A cobrar', ejemplo: 'Nombre y monto (ej. Kevin 60000)', vacio: 'No hay cobros previstos.' },
  pagar: { titulo: 'A pagar', ejemplo: 'Nombre y monto (ej. Flete 60000)', vacio: 'No hay pagos previstos.' },
};

const Lista = ({ tipo, agenda, esHoy, deudaDe, conocidos }) => {
  const { titulo, ejemplo, vacio } = TITULOS[tipo];
  const [linea, setLinea] = useState('');
  const [error, setError] = useState('');
  const [aBorrar, setABorrar] = useState(null);

  const filas = useMemo(() => {
    const viejas = esHoy ? agenda.pendientesAnteriores : [];
    return [...viejas, ...agenda.tareas]
      .filter(esDeCuentas)
      .map((t) => {
        const cuenta = leerCuenta(t.texto, tipo, conocidos);
        if (!cuenta) return null;
        const monto = cuenta.monto ?? (tipo === 'cobrar' ? deudaDe(cuenta.nombre) : null);
        return { tarea: t, nombre: cuenta.nombre, monto, vieja: viejas.includes(t) };
      })
      .filter(Boolean);
  }, [agenda.tareas, agenda.pendientesAnteriores, esHoy, tipo, deudaDe, conocidos]);

  const total = filas.reduce((s, f) => s + (f.tarea.hecha ? 0 : f.monto || 0), 0);

  const agregar = async () => {
    const limpio = linea.trim().replace(new RegExp(`^${tipo}(\\s+a)?\\s+`, 'i'), '');
    if (!limpio) return;
    setLinea('');
    try {
      await agenda.agregarTarea({ texto: `${tipo} a ${limpio}` });
      setError('');
    } catch (err) {
      console.error(err);
      setLinea(limpio);
      setError('No se pudo guardar. Probá de nuevo');
    }
  };

  return (
    <section className="hoy-zona" data-ir={`hoy-${tipo}`}>
      <div className="hoy-titulo">
        <span>{titulo}</span>
        {total > 0 && <small>{formatCurrency(total)}</small>}
      </div>

      {agenda.loading && <div className="hoy-vacio">Cargando…</div>}
      {!agenda.loading && filas.length === 0 && <div className="hoy-vacio">{vacio}</div>}

      {filas.map(({ tarea, nombre, monto, vieja }) => (
        <div key={tarea.id} className={tarea.hecha ? 'hoy-cuenta hoy-cuenta--hecha' : 'hoy-cuenta'}>
          {aBorrar === tarea.id ? (
            <>
              <span className="hoy-cuenta__nombre">¿Borrar {nombre}?</span>
              <button type="button" className="hoy-mini hoy-mini--rojo" onClick={() => agenda.eliminarTarea(tarea.id)}>Borrar</button>
              <button type="button" className="hoy-mini" onClick={() => setABorrar(null)}>No</button>
            </>
          ) : (
            <>
              <button
                type="button"
                className="hoy-cuenta__nombre"
                title={tarea.hecha ? 'Destachar' : 'Tachar'}
                onClick={() => agenda.alternarHecha(tarea.id, !tarea.hecha)}
              >
                <mark>{nombre}</mark>
                {vieja && <small> del {fechaCorta(tarea.fecha)}</small>}
              </button>
              <span className="hoy-cuenta__monto">{monto ? formatCurrency(monto) : ''}</span>
              <button type="button" className="hoy-mini hoy-mini--icono" aria-label={`Borrar ${nombre}`} title="Borrar" onClick={() => setABorrar(tarea.id)}>
                <IconTrash size={12} />
              </button>
            </>
          )}
        </div>
      ))}

      <input
        type="text"
        className="hoy-sumar"
        value={linea}
        placeholder={ejemplo}
        autoComplete="off"
        aria-label={`Sumar en ${titulo}`}
        onChange={(e) => setLinea(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }}
      />
      {error && <div style={{ color: '#b45309', fontSize: '0.8rem' }}>{error}</div>}
    </section>
  );
};

const CuentasDelDia = ({ agenda, esHoy, buscarExacto }) => {
  const fuentes = useDeudores();
  const { deudaDe, conocidos } = useMemo(() => {
    const deudores = fuentes.loading ? [] : calcularDeudores(fuentes, buscarExacto);
    const totales = new Map(deudores.map((d) => [normalizarNombre(d.nombre), d.total]));
    return { deudaDe: (nombre) => totales.get(normalizarNombre(nombre)) || null, conocidos: new Set(totales.keys()) };
  }, [fuentes, buscarExacto]);

  return (
    <div className="hoy-cuentas">
      <Lista tipo="cobrar" agenda={agenda} esHoy={esHoy} deudaDe={deudaDe} conocidos={conocidos} />
      <Lista tipo="pagar" agenda={agenda} esHoy={esHoy} deudaDe={deudaDe} conocidos={conocidos} />
    </div>
  );
};

export default CuentasDelDia;
