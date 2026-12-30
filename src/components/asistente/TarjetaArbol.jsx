import React, { useRef, useState } from 'react';
import { ejecutarAccion } from '../../acciones/ejecutores';
import { buscarAccion } from '../../utils/arbolApp';
import { formatCurrency } from '../../utils/money';
import { formatearComprobante } from '../facturacion/constants';
import { Aviso, Dato, Fila, Producto, Productos, Tarjeta, Totales } from './cajas';
import { Botones, ErrorAccion, Final } from './piezasTarjeta';
import { abierta, vistaAccion } from './vistaArbol';

// La tarjeta de cualquier acción del árbol (src/utils/arbolApp.js): muestra en cajitas lo que se entendió, con el antes y el
// después, y no guarda nada hasta "Confirmar". Si no se puede deshacer lo dice en rojo y pide un tilde.

const TarjetaArbol = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos, antes, avisos = [], resultado } = accion;
  const def = buscarAccion(accion.accion); // siempre existe: si la página no la conoce, TarjetaAccionApp lo avisa antes
  const [reviso, setReviso] = useState(false);
  const enCurso = useRef(false); // dos toques seguidos no guardan dos veces

  const confirmar = async () => {
    if (enCurso.current) return;
    enCurso.current = true;
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      alCambiar(accion.id, { estado: 'ejecutada', resultado: await ejecutarAccion(def.id, datos) });
    } catch (e) {
      console.error(e);
      setReviso(false);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'Probá de nuevo.' });
    } finally { enCurso.current = false; }
  };

  const { cajas, listas } = vistaAccion(def, datos, antes);
  const viva = abierta(estado);
  // El nombre ya va arriba, en dorado: abajo va solo sobre qué es ("Carnicería Don Julio").
  const sobre = String(accion.resumen || '').replace(`${def.nombre}: `, '');
  return (
    <Tarjeta tipo={sobre === def.nombre ? '' : def.nombre} resumen={sobre} estado={estado}>
      {cajas.length > 0 && (
        <Fila>
          {cajas.map((c) => (
            <Dato key={c.etiqueta} etiqueta={c.etiqueta} ancho={String(c.valor).length + String(c.antes || '').length > 26}>
              {c.antes === undefined ? c.valor : <><s className="as-antes">{c.antes}</s> <span aria-hidden="true">→</span> <b>{c.valor}</b></>}
            </Dato>
          ))}
        </Fila>
      )}
      {listas.map((l) => (
        <React.Fragment key={l.nombre}>
          <Productos>
            {l.filas.map((f, i) => <Producto key={i} nombre={f.nombre} chips={f.chips} subtotal={f.total === null ? undefined : formatCurrency(f.total)} />)}
          </Productos>
          {l.total !== null && <Totales filas={[{ etiqueta: 'Total', valor: formatCurrency(l.total), fuerte: true }]} />}
        </React.Fragment>
      ))}
      {viva && def.aviso && <Aviso>{def.aviso}</Aviso>}
      {viva && avisos.map((a) => <Aviso key={a}>{a}</Aviso>)}
      {viva && def.irreversible && (
        <>
          <Aviso rojo><b>No se puede deshacer.</b> {def.irreversible}</Aviso>
          <label className="as-revise">
            <input type="checkbox" checked={reviso} onChange={(e) => setReviso(e.target.checked)} />
            <span><b>Tocá acá cuando lo hayas revisado.</b></span>
          </label>
        </>
      )}
      <ErrorAccion estado={estado} error={accion.error} />
      {estado === 'ejecutada' && resultado?.aviso && <Aviso>{resultado.aviso}</Aviso>}
      {viva
        ? <Botones estado={estado} puede={!def.irreversible || reviso} onConfirmar={confirmar} onCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })} />
        : <Final texto={estado === 'ejecutada' ? (resultado?.numero ? `✔ ${formatearComprobante(resultado.tipo, resultado.numero)} emitida` : `✔ Listo: ${def.nombre.toLowerCase()}`) : 'Cancelado'} />}
    </Tarjeta>
  );
};

export default TarjetaArbol;
