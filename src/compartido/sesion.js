// Lo que la página de La Trinidad (repo Latrinidadcortes) usa de acá. La lógica vive en un solo lugar, este repo: allá se
// instala como paquete (`mireparto-react`, fijado a un commit) y se importa solo por src/compartido. Si se cambia algo de lo
// que se exporta en esta carpeta, allá hay que correr `npm run compartido` y adaptar las pantallas.
import { signOut } from 'firebase/auth';
import { auth, ES_PRUEBA } from '../firebase/config';

export { FirebaseProvider, useFirebase } from '../contexts/FirebaseContext';
export { ES_PRUEBA };
export const salir = () => signOut(auth);
