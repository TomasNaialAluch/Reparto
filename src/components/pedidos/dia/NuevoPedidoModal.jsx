// Cargar un pedido a mano (sin pasar por el bot): cliente (Consumidor final por defecto) y los renglones como texto.
// Queda como cualquier pedido: se pesa y se pasa a boleta.
import { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { buscarClientes } from '../../../utils/buscarClientes';
import { consumidorFinalDe } from '../../../utils/consumidorFinal';
import { faltaParaPedido, partirRenglones } from '../../../utils/nuevoPedido';
import './pasarABoleta.css';

export default function NuevoPedidoModal({ clientes, fechaTexto, onCrear, onCerrar }) {
  const [cliente, setCliente] = useState(null); // null = Consumidor final (el que viene por defecto)
  const [buscando, setBuscando] = useState(false);
  const [q, setQ] = useState('');
  const [texto, setTexto] = useState('');
  const [notas, setNotas] = useState('');
  const [error, setError] = useState('');
  const [creando, setCreando] = useState(false);
  const elegido = cliente || consumidorFinalDe(clientes);
  const lista = useMemo(() => buscarClientes(clientes, q, {}, 6), [clientes, q]);
  const renglones = partirRenglones(texto);

  useEffect(() => {
    const tecla = (e) => { if (e.key === 'Escape' && !creando) onCerrar(); };
    document.addEventListener('keydown', tecla);
    return () => document.removeEventListener('keydown', tecla);
  }, [creando, onCerrar]);

  const crear = async () => {
    const falta = faltaParaPedido(elegido, texto);
    if (falta) { setError(falta); return; }
    setCreando(true); setError('');
    try {
      await onCrear({ cliente: elegido.nombre, clienteId: elegido.id || null, renglones, notas: notas.trim() });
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
          {!buscando ? (
            <>
              <div className="pab-cliente">
                <span className="pab-av" aria-hidden="true">{elegido.nombre.split(/\s+/).slice(0, 2).map((x) => x[0]).join('').toUpperCase()}</span>
                <span><b>{elegido.nombre}</b>{!cliente && <><br /><small>Viene por defecto, para ventas a personas sin nombre</small></>}</span>
              </div>
              <button type="button" className="pab-link" onClick={() => setBuscando(true)}>Es otro cliente: buscarlo</button>
            </>
          ) : (
            <div className="pab-buscar">
              <input autoFocus type="search" placeholder="Nombre, CUIT o teléfono del cliente" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Buscar cliente" />
              <ul>{lista.map((c) => (<li key={c.id}><button type="button" onClick={() => { setCliente(c); setBuscando(false); setQ(''); }}>{c.nombre}</button></li>))}
                {lista.length === 0 && <li className="pab-nada">No encontré ese cliente.</li>}</ul>
              <button type="button" className="pab-link" onClick={() => { setBuscando(false); setQ(''); }}>Volver a {elegido.nombre}</button>
            </div>
          )}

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
