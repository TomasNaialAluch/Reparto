// /operario, /chofer y /celu se mudaron a la página de La Trinidad (repo Latrinidadcortes, carpeta src/equipo).
// Quien entra acá con uno de esos trabajos ve a dónde tiene que ir. Se deja para que los enlaces guardados no se rompan.
import { Link } from 'react-router-dom';
import { useAcceso } from '../contexts/FirebaseContext';
import { direccionEquipo } from '../utils/direccionEquipo';
import { puedeVerRuta } from '../utils/permisosRutas';

export default function EnLaTrinidad() {
  const acceso = useAcceso();
  return (
    <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
      <div className="card p-4 text-center" style={{ maxWidth: 420 }}>
        <h4>Esta pantalla está en la página de La Trinidad</h4>
        <p className="text-muted">Abrila en el celular y entrá con el mismo usuario y la misma clave.</p>
        <a className="btn btn-primary mb-2" href={direccionEquipo()}>Abrir mi pantalla</a>
        {puedeVerRuta('/hoy', acceso) && <Link className="btn btn-outline-secondary" to="/hoy">Ver la Hoja del día</Link>}
      </div>
    </div>
  );
}
