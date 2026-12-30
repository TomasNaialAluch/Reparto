import { useState } from 'react';
import ZonaProtegida from '../components/facturacion/ZonaProtegida';
import { TABS } from '../components/facturacion/tabs';
import BoletasTab from '../components/facturacion/boletas/BoletasTab';
import FacturacionTab from '../components/facturacion/FacturacionTab';
import ClientesTab from '../components/facturacion/ClientesTab';
import ProductosTab from '../components/facturacion/ProductosTab';
import ActividadTab from '../components/facturacion/ActividadTab';
import AsistenteLateral from '../components/facturacion/AsistenteLateral';
import '../components/facturacion/facturacion.css';

export default function Facturacion() {
  const [activeTab, setActiveTab] = useState('boletas');

  return (
    <div className="fz-pagina">
      <ZonaProtegida />

      <div className="fz-tabs" role="tablist" aria-label="Secciones de Facturación">
        {TABS.map(tab => (
          <button key={tab.key} data-ir={`fz-${tab.key}`} type="button" role="tab" id={`fz-tab-${tab.key}`}
            aria-selected={activeTab === tab.key} aria-controls="fz-panel"
            className="fz-tab" onClick={() => setActiveTab(tab.key)}>
            {tab.label}
          </button>
        ))}
      </div>

      <div className="fz-layout">
      <main className="fz-cuerpo" id="fz-panel" role="tabpanel" aria-labelledby={`fz-tab-${activeTab}`}>
        {/* Todas montadas y solo una visible: así las ventanas abiertas (boletas/facturas) sobreviven al cambiar de solapa. */}
        <div hidden={activeTab !== 'boletas'}><BoletasTab /></div>
        <div hidden={activeTab !== 'facturacion'}><FacturacionTab /></div>
        <div hidden={activeTab !== 'clientes'}><ClientesTab /></div>
        <div hidden={activeTab !== 'productos'} className="fz-ancho"><ProductosTab /></div>
        <div hidden={activeTab !== 'actividad'} className="fz-ancho"><ActividadTab /></div>
      </main>
      <AsistenteLateral />
      </div>

      <footer className="fz-pie">
        <span>Toda acción en esta zona queda registrada con usuario, fecha y hora.</span>
        <span>Las facturas emitidas no se borran: se anulan con nota de crédito.</span>
      </footer>
    </div>
  );
}
