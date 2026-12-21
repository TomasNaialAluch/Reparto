import { useState } from 'react';
import { leerTextoBoleta } from '../../../../utils/textoBoleta';
import RevisarTextoModal from './RevisarTextoModal';

/**
 * "Ingresar como texto": escribís "130 kg de carre, 12 kg de bondiola", se lee con el lector del bot
 * y se abre un cuadro para revisar. Solo al aceptar se suma a la boleta (onAceptar recibe [{ productoId, kg }]).
 */
export default function IngresarComoTexto({ productos, cliente, yaEnBoleta, onAceptar }) {
  const [abierto, setAbierto] = useState(false);
  const [texto, setTexto] = useState('');
  const [leidas, setLeidas] = useState(null);

  const leer = () => { if (texto.trim()) setLeidas(leerTextoBoleta(texto, productos)); };
  const aceptar = (nuevos) => { onAceptar(nuevos); setLeidas(null); setTexto(''); setAbierto(false); };

  if (!abierto) {
    return (
      <button type="button" className="nb-btn-texto" onClick={() => setAbierto(true)}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="M2 4h12M2 8h12M2 12h7" stroke="currentColor" strokeWidth="1.6" /></svg>
        Ingresar como texto
        <span className="nb-gris">· ej.: 130 kg de carre, 12 kg de bondiola</span>
      </button>
    );
  }
  return (
    <div className="nb-texto">
      <div className="nb-texto-titulo">
        <label htmlFor="nb-texto" className="nb-lbl">Escribí o pegá lo que se llevó</label>
        <button type="button" className="nb-link" onClick={() => setAbierto(false)}>Cerrar</button>
      </div>
      <div className="nb-texto-fila">
        <textarea id="nb-texto" className="nb-texto-area" rows={2} value={texto} autoFocus
          placeholder="Ej.: 130 kg de carre, 12 kg de bondiola, pechito 30 kg"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); leer(); } }} />
        <button type="button" className="fz-btn nb-texto-leer" disabled={!texto.trim()} onClick={leer}>Leer y revisar</button>
      </div>
      <div className="nb-teclas">Entiende lo mismo que el bot. Antes de agregar, te muestra lo que entendió para que lo aceptes. <kbd>Ctrl</kbd>+<kbd>Enter</kbd> para leer.</div>
      {leidas && (
        <RevisarTextoModal filas={leidas} productos={productos} cliente={cliente} yaEnBoleta={yaEnBoleta}
          onAceptar={aceptar} onCancelar={() => setLeidas(null)} />
      )}
    </div>
  );
}
