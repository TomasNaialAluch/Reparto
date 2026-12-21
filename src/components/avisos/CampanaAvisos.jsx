import { useEffect, useRef, useState } from 'react';
import { useAvisos } from '../../contexts/avisosContext';
import IconCampana from './IconCampana';
import ListaAvisos from './ListaAvisos';
import './avisos.css';

const CampanaAvisos = ({ className = '' }) => {
  const { avisos } = useAvisos();
  const [abierta, setAbierta] = useState(false);
  const caja = useRef(null);
  const nuevas = avisos.filter((a) => a.estado === 'nueva').length;

  useEffect(() => {
    if (!abierta) return undefined;
    const fuera = (e) => { if (!caja.current?.contains(e.target)) setAbierta(false); };
    const escape = (e) => { if (e.key === 'Escape') setAbierta(false); };
    document.addEventListener('pointerdown', fuera);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', fuera);
      document.removeEventListener('keydown', escape);
    };
  }, [abierta]);

  return (
    <div ref={caja} className={`avisos-campana ${className}`}>
      <button
        type="button"
        className={`avisos-campana-boton${nuevas > 0 && !abierta ? ' avisos-campana-boton--titila' : ''}`}
        aria-expanded={abierta}
        aria-label={`Avisos: ${avisos.length} sin resolver, ${nuevas} sin ver`}
        onClick={() => setAbierta((v) => !v)}
      >
        <IconCampana />
        {avisos.length > 0 && (
          <span className={nuevas ? 'avisos-contador avisos-contador-nuevo' : 'avisos-contador'}>{avisos.length}</span>
        )}
      </button>
      {abierta && (
        <div className="avisos-desplegable">
          <div className="avisos-titulo">Sin resolver ({avisos.length})</div>
          <ListaAvisos alAbrir={() => setAbierta(false)} />
        </div>
      )}
    </div>
  );
};

export default CampanaAvisos;
