import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useFirebase } from '../contexts/FirebaseContext';
import { puedeVerRuta } from '../utils/permisosRutas';

// Si la persona no tiene permiso para esta pantalla, en vez de la pantalla ve un aviso.
// (Esto es comodidad: las reglas de la base son las que de verdad bloquean los datos.)
export default function PuertaPermisos({ children }) {
  const { acceso } = useFirebase();
  const { pathname } = useLocation();
  if (!acceso.listo || puedeVerRuta(pathname, acceso)) return children;
  return (
    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
      <div className="card p-4 text-center" style={{ maxWidth: 400 }}>
        <h4>No tenés permiso para esta pantalla</h4>
        <p className="text-muted">Si la necesitás, pedile a un gerente que te la habilite.</p>
        <Link className="btn btn-primary" to="/">Volver al inicio</Link>
      </div>
    </div>
  );
}
