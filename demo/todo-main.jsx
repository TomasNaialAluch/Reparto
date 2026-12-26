// Pedidos y Mi Reparto en la misma página, para ver cómo la lista armada llega a Mi Reparto (los datos de la demo viven en la página).
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { MemoryRouter } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/pages/Pedidos.css';
import { DecisionesProvider } from '../src/contexts/DecisionesProvider';
import PedidosDiaTab from '../src/components/pedidos/dia/PedidosDiaTab.jsx';
import MiReparto from '../src/pages/MiReparto.jsx';

const App = () => {
  const [v, setV] = useState('pedidos');
  return (
    <MemoryRouter><DecisionesProvider>
      <div style={{ background: '#e9edf1', minHeight: '100vh' }}>
        <div style={{ background: '#fff8e1', padding: '6px 20px', fontSize: 14, display: 'flex', gap: 12 }}>
          MODO DEMO: datos de ejemplo. No toca la base real.
          <button id="ir-pedidos" onClick={() => setV('pedidos')}>Pedidos</button><button id="ir-reparto" onClick={() => setV('reparto')}>Mi Reparto</button>
        </div>
        {v === 'pedidos' ? <div className="pedidos-page"><PedidosDiaTab /></div> : <MiReparto />}
      </div>
    </DecisionesProvider></MemoryRouter>
  );
};
createRoot(document.getElementById('root')).render(<App />);
