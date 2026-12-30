// En el panel de la pantalla: cambiar lo que se ve ahora. Es lo mismo que pedírselo al asistente, para quien está en la compu.
import { useState } from 'react';
import { cambiarPantalla, estaAbierta } from '../../acciones/pantalla';
import { getLocalDateString } from '../../utils/date';

const BOTONES = [['pedidos', 'Pedidos de hoy'], ['repartos', 'Repartos de hoy'], ['publicidad', 'Publicidad'], ['apagada', 'En negro']];

export default function ControlMonitor() {
  const [aviso, setAviso] = useState('');
  const mandar = async (mostrar, nombre) => {
    setAviso('Mandando…');
    try {
      await cambiarPantalla({ mostrar, fecha: getLocalDateString() });
      setAviso((await estaAbierta()) ? `Listo: ${nombre}.` : `Quedó pedido: ${nombre}. La pantalla no está abierta: se va a ver cuando la abras.`);
    } catch (e) {
      console.error(e);
      setAviso('No se pudo mandar. Fijate si hay internet y probá de nuevo.');
    }
  };
  return (
    <section className="pc-caja">
      <h2>Qué se ve ahora</h2>
      <div className="pc-fila" data-ir="pantalla-modo">
        {BOTONES.map(([id, nombre]) => <button key={id} type="button" className="pc-btn pc-btn--sec" onClick={() => mandar(id, nombre)}>{nombre}</button>)}
      </div>
      {aviso && <p className="pc-aviso" role="status">{aviso}</p>}
      <p className="pc-nota" style={{ marginTop: 10 }}>
        También desde el celular, en el asistente: <b>“Mostrame en pantalla los pedidos de hoy”</b>, <b>“Mostrá la última boleta y leela”</b> o <b>“Volvé a publicidad”</b>.
        Con los pedidos a la vista, un toque en la pantalla la pasa a publicidad.
      </p>
      <p className="pc-nota">En la compu del monitor conviene entrar con un usuario que solo tenga el permiso de cargar kilos, y abrir <b>/pantalla</b>.</p>
    </section>
  );
}
