import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import { AvisosProvider } from '../src/contexts/AvisosProvider';
import { DecisionesProvider } from '../src/contexts/DecisionesProvider';
import { FirebaseProvider } from '../src/contexts/FirebaseContext';
import { MemoryRouter } from 'react-router-dom';
import Facturacion from '../src/pages/Facturacion.jsx';

createRoot(document.getElementById('root')).render(
  <div style={{ background: '#e9edf1', minHeight: '100vh' }}>
    <div style={{ background: '#fff8e1', borderBottom: '1px solid #e0b43c', padding: '6px 20px', fontSize: 14, color: '#4a3300' }}>
      MODO DEMO: datos de ejemplo en tu navegador. No toca la base real. Al recargar vuelve todo a cero.
    </div>
    <MemoryRouter><FirebaseProvider><AvisosProvider><DecisionesProvider><Facturacion /></DecisionesProvider></AvisosProvider></FirebaseProvider></MemoryRouter>
  </div>
);
