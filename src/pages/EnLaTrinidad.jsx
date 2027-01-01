// /operario, /chofer y /celu se mudaron a la página de La Trinidad (repo Latrinidadcortes, carpeta src/equipo).
// Quien entra acá con uno de esos trabajos ve a dónde tiene que ir. Se deja para que los enlaces guardados no se rompan.
import { Link } from 'react-router-dom';
import Placa from '../components/marca/Placa';
import { useAcceso } from '../contexts/FirebaseContext';
import { direccionEquipo } from '../utils/direccionEquipo';
import { puedeVerRuta } from '../utils/permisosRutas';

export default function EnLaTrinidad() {
  const acceso = useAcceso();
  return (
    <Placa>
      <h1>Esta pantalla está en la página de La Trinidad</h1>
      <p>Abrila en el celular y entrá con el mismo usuario y la misma clave.</p>
      <a className="placa__btn" href={direccionEquipo()}>Abrir mi pantalla</a>
      {puedeVerRuta('/hoy', acceso) && <Link className="placa__btn placa__btn--sec" to="/hoy">Ver la Hoja del día</Link>}
    </Placa>
  );
}
