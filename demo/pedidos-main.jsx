import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/pages/Pedidos.css';
import { DecisionesProvider } from '../src/contexts/DecisionesProvider';
import PedidosDiaTab from '../src/components/pedidos/dia/PedidosDiaTab.jsx';

createRoot(document.getElementById('root')).render(
  <MemoryRouter>
    <DecisionesProvider>
      <div className="pedidos-page" style={{ background: '#e9edf1', minHeight: '100vh' }}>
        <div style={{ background: '#fff8e1', padding: '6px 20px', fontSize: 14 }}>MODO DEMO: datos de ejemplo en tu navegador. No toca la base real.</div>
        <PedidosDiaTab />
      </div>
    </DecisionesProvider>
  </MemoryRouter>
);
