// Cargar un pedido a mano (sin pasar por el bot): cliente (Consumidor final por defecto, o un nombre
// cualquiera para saber para quién es, sin crearle ficha) y los renglones como texto.
// Queda como cualquier pedido: se pesa y se pasa a boleta.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buscarClientes } from '../../../utils/buscarClientes';
import { clienteDeTexto, faltaParaPedido, partirRenglones } from '../../../utils/nuevoPedido';
import './pasarABoleta.css';

export default function NuevoPedidoModal({ clientes, fechaTexto, onCrear, onCerrar }) {
  const [cliente, setCliente] = useState(null); // null = lo que diga el buscador (vacío: Consumidor final)
  const [q, setQ] = useState('');
  const [texto, setTexto] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');
  const [creando, setCreando] = useState(false);
  const elegido = cliente || clienteDeTexto(clientes, q);
  const lista = useMemo(() => buscarClientes(clientes, q, {}, 6), [clientes, q]);
  const renglones = partirRenglones(texto);
  // Con fichas parecidas en la lista hay que decir si es una de esas o un nombre suelto; sin parecidas, el nombre va directo.
  const enDuda = !cliente && !!elegido.sinFicha && lista.length > 0;

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape' && !creando) onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [creando, onCerrar]);

  const crear = async () => {
    if (enDuda) { setError(`Elegí un cliente de la lista, o tocá "Anotar ${elegido.nombre}" si no es ninguno de esos.`); return; }
    const falta = faltaParaPedido(elegido, texto);
    if (falta) { setError(falta); return; }
    setCreando(true); setError('');
    try {
      await onCrear({ cliente: elegido.nombre, clienteId: elegido.id || null, sinFicha: !!elegido.sinFicha, renglones, notas: notas.trim() });
      onCerrar(true);
    } catch (e) {
      console.error(e); setError('No se pudo crear el pedido. Probá de nuevo.'); setCreando(false);
    }
  };

  return createPortal(
    <div className="pab-fondo">
      <div className="pab" role="dialog" aria-modal="true" aria-labelledby="np-titulo" style={{ width: 'min(620px, 100%)' }}>
        <header className="pab-cab">
          <h2 id="np-titulo">Nuevo pedido</h2>
          <p>Para el {fechaTexto}. Queda como cualquier pedido: se pesa y se pasa a boleta.</p>
        </header>
        <div className="pab-cuerpo">
          <h3>Cliente</h3>
          <div className="pab-buscar">
            <input autoFocus type="search" value={q} aria-label="Cliente o nombre"
              placeholder="Buscá un cliente o escribí un nombre (vacío = Consumidor final)"
              onChange={(e) => { setQ(e.target.value); setCliente(null); setError(''); }} />
            {q.trim() && !cliente && lista.length > 0 && (
              <ul>{lista.map((c) => (<li key={c.id}><button type="button" onClick={() => { setCliente(c); setQ(c.nombre); setError(''); }}>{c.nombre}</button></li>))}
                {enDuda && <li><button type="button" onClick={() => { setCliente(elegido); setQ(elegido.nombre); setError(''); }}>Anotar <b>{elegido.nombre}</b>, sin ficha</button></li>}</ul>
            )}
          </div>
          <p className="pab-nota">{enDuda ? 'Elegí uno de la lista, o anotalo con ese nombre.' : (
            <>Pedido para: <b>{elegido.nombre}</b>{elegido.sinFicha && '. No tiene ficha: al pasarlo a boleta te propongo Consumidor final.'}{!q.trim() && ' (el que viene por defecto, para ventas a personas sin nombre)'}</>
          )}</p>

          <h3 style={{ marginTop: 16 }}>¿Qué pidió?</h3>
          <textarea className="np-texto" rows={5} value={texto} onChange={(e) => { setTexto(e.target.value); setError(''); }}
            placeholder={'130 kg de carre\n12 kg de bondiola\n3 pechitos'} aria-label="Renglones del pedido" />
          <p className="pab-nota">Uno por línea, o separados con coma. {renglones.length > 0 && <b>{renglones.length} {renglones.length === 1 ? 'renglón' : 'renglones'}.</b>}</p>
          <input className="np-notas" value={notas} onChange={(e) => setNotas(e.target.value)} placeholder="Nota (opcional), por ejemplo: cortar fino" aria-label="Nota del pedido" />
          {error && <p className="pab-error" role="alert">{error}</p>}
        </div>
        <footer className="pab-pie">
          <button type="button" className="pab-sec" onClick={() => onCerrar()} disabled={creando}>Cancelar</button>
          <button type="button" className="pab-ok" onClick={crear} disabled={creando}>{creando ? 'Creando…' : 'Crear pedido'}</button>
        </footer>
      </div>
    </div>,
    document.body
  );
}
