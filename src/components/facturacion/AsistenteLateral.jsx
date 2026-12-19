import { useState } from 'react';

const CLAVE = 'fz-asistente-cerrado';

/** Panel lateral derecho reservado para el asistente de IA. Colapsable; recuerda si quedó cerrado. */
export default function AsistenteLateral() {
  const [cerrado, setCerrado] = useState(() => { try { return localStorage.getItem(CLAVE) === '1'; } catch { return false; } });
  const alternar = () => setCerrado((c) => { const n = !c; try { localStorage.setItem(CLAVE, n ? '1' : '0'); } catch { /* sin almacenamiento */ } return n; });

  if (cerrado) {
    return (
      <aside className="fz-asistente fz-asistente--cerrado" aria-label="Asistente">
        <button type="button" className="fz-asistente__vertical" onClick={alternar} aria-expanded="false">Abrir asistente</button>
      </aside>
    );
  }
  return (
    <aside className="fz-asistente" aria-label="Asistente">
      <div className="fz-asistente__cab">
        <span>Asistente</span>
        <button type="button" className="fz-btn fz-btn--sec" onClick={alternar} aria-expanded="true">Ocultar</button>
      </div>
      <div className="fz-asistente__cuerpo">
        <div className="fz-aviso" style={{ marginTop: 0 }}>Este espacio queda reservado para el asistente de IA. Todavía no está conectado.</div>
        <p className="fz-suave" style={{ margin: 0 }}>Más adelante vas a poder preguntarle cosas como "qué boletas faltan facturar" mientras trabajás en el resto de la pantalla.</p>
        <label htmlFor="fz-asistente-msg" className="visually-hidden">Mensaje para el asistente</label>
        <input id="fz-asistente-msg" className="fz-input" style={{ minWidth: 0 }} disabled placeholder="Escribí tu pregunta…" />
      </div>
    </aside>
  );
}
