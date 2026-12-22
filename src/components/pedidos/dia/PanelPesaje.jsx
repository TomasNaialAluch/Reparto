// Preparar y pesar un pedido: se tilda lo preparado y se cargan los kilos reales de cada renglón.
// Al cargar kilos el renglón se tilda solo. Cada cambio se guarda al instante (lo ven todos los que miran).
import { useEffect, useRef, useState } from 'react';
import { avance, kgDe, renglonesDe } from '../../../utils/avancePedido';
import IconoImpresora from './IconoImpresora';

const miles = (n) => Number(n).toLocaleString('es-AR', { maximumFractionDigits: 2 });
const nombreCliente = (c) => String(c || '').split(' · ')[0];

function Kilos({ renglon, onGuardar }) {
  const [texto, setTexto] = useState(renglon.kg || '');
  useEffect(() => setTexto(renglon.kg || ''), [renglon.kg]);
  const guardar = () => { if (texto.trim() !== String(renglon.kg || '').trim()) onGuardar(texto); };
  return (
    <input className="pesaje-kg" inputMode="decimal" placeholder="kilos…" value={texto} aria-label={`Kilos de ${renglon.texto}`}
      onChange={(e) => setTexto(e.target.value)} onBlur={guardar}
      onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} />
  );
}

export default function PanelPesaje({ pedido, acciones, onImprimir, onPasarABoleta, puedePasar, faltan, onCerrar }) {
  const a = avance(pedido);
  const rs = renglonesDe(pedido);
  // Los kilos se guardan al salir del campo. Al tocar "Pasar a boleta" el campo se suelta y su guardado puede estar
  // todavía en camino: se espera a que termine, así la boleta nunca sale sin los últimos kilos cargados.
  const pendientes = useRef(new Set());
  const [guardando, setGuardando] = useState(false);
  const guardarKg = (renglonId, kg) => {
    const promesa = Promise.resolve(acciones.pesarRenglon(pedido.id, renglonId, kg)).catch(console.error);
    pendientes.current.add(promesa);
    setGuardando(true);
    promesa.finally(() => { pendientes.current.delete(promesa); if (pendientes.current.size === 0) setGuardando(false); });
  };
  const pasar = async () => {
    await Promise.allSettled([...pendientes.current]);
    onPasarABoleta();
  };
  return (
    <section className="pedidos-card pesaje" aria-label={`Preparar el pedido de ${nombreCliente(pedido.cliente)}`}>
      <div className="pedidos-h2-fila">
        <h2 className="pedidos-h2">{nombreCliente(pedido.cliente)}</h2>
        <button type="button" className="pedidos-boton" onClick={onCerrar}>Cerrar</button>
      </div>
      {pedido.notas && <p className="pedidos-sub">{pedido.notas}</p>}
      <div className="pesaje-resumen">
        <span>Preparado: <b>{a.hechos} de {a.total}</b> renglones</span>
        <span className="pedidos-mono">{miles(a.kg)} kg pesados</span>
      </div>
      <div className="pesaje-barra" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={a.pct}><i style={{ width: `${a.pct}%` }} /></div>
      <ul className="pesaje-lista">
        {rs.map((r) => (
          <li key={r.id} className={r.hecha ? 'hecho' : ''}>
            <input type="checkbox" checked={!!r.hecha} aria-label={`Preparado: ${r.texto}`} onChange={() => acciones.alternarRenglon(pedido.id, r.id)} />
            <span className="pesaje-texto">{r.texto}</span>
            <Kilos renglon={r} onGuardar={(kg) => guardarKg(r.id, kg)} />
            <span className="pesaje-estado">{kgDe(r) > 0 ? 'pesado' : 'falta pesar'}</span>
          </li>
        ))}
        {rs.length === 0 && <li className="pedidos-vacio">Este pedido no tiene renglones.</li>}
      </ul>
      <p className="pedidos-sub">Tildá lo que ya está preparado y cargá los kilos reales a medida que se pesan. Al cargar kilos, el renglón se tilda solo.</p>
      <div className="pesaje-botones">
        <button type="button" className="pedidos-boton" onClick={onImprimir}><IconoImpresora /> Imprimir ticket</button>
        {pedido.boletaId
          ? <span className="pedidos-tag ent">Ya tiene boleta</span>
          : <button type="button" className="pedidos-boton pedidos-boton--principal" disabled={!puedePasar || guardando} onClick={pasar}
            title={puedePasar ? '' : 'Cargá los kilos de al menos un renglón'}>
            {puedePasar ? (faltan ? `Pasar a boleta · sin ${faltan} ${faltan === 1 ? 'renglón' : 'renglones'}` : 'Pasar a boleta') : 'Pasar a boleta · faltan kilos'}
          </button>}
      </div>
    </section>
  );
}
