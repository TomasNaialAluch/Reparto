import React from 'react';
import { useLocation, Link } from 'react-router-dom';
import { useFirebase } from '../contexts/FirebaseContext';
import Placa from './marca/Placa';
import { puedeVerRuta } from '../utils/permisosRutas';

// Si la persona no tiene permiso para esta pantalla, en vez de la pantalla ve un aviso.
// (Esto es comodidad: las reglas de la base son las que de verdad bloquean los datos.)
export default function PuertaPermisos({ children }) {
  const { acceso } = useFirebase();
  const { pathname } = useLocation();
  if (!acceso.listo || puedeVerRuta(pathname, acceso)) return children;
  return (
    <Placa>
      <h1>No tenés permiso para esta pantalla</h1>
      <p>Si la necesitás, pedile a un gerente que te la habilite.</p>
      <Link className="placa__btn" to="/">Volver al inicio</Link>
    </Placa>
  );
}
