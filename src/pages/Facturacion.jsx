import { useState } from 'react';
import ZonaProtegida from '../components/facturacion/ZonaProtegida';
import { TABS } from '../components/facturacion/Toolbar';
import FacturacionTab from '../components/facturacion/FacturacionTab';
import ClientesTab from '../components/facturacion/ClientesTab';
import ProductosTab from '../components/facturacion/ProductosTab';
import '../components/facturacion/facturacion.css';

export default function Facturacion() {
  const [activeTab, setActiveTab] = useState('facturacion');

  return (
    <div className="fz-pagina">
      <ZonaProtegida />

      <div className="fz-tabs" role="tablist" aria-label="Secciones de Facturación">
        {TABS.map(tab => (
          <button key={tab.key} type="button" role="tab" id={`fz-tab-${tab.key}`}
            aria-selected={activeTab === tab.key} aria-controls="fz-panel"
            className="fz-tab" onClick={() => setActiveTab(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>

      <main className="fz-cuerpo" id="fz-panel" role="tabpanel" aria-labelledby={`fz-tab-${activeTab}`}>
        {activeTab === 'facturacion' && <FacturacionTab />}
        {activeTab === 'clientes' && <ClientesTab />}
        {activeTab === 'productos' && <ProductosTab />}
      </main>

      <footer className="fz-pie">
        <span>Toda acción en esta zona queda registrada con usuario, fecha y hora.</span>
        <span>Las facturas emitidas no se borran: se anulan con nota de crédito.</span>
      </footer>
    </div>
  );
}
