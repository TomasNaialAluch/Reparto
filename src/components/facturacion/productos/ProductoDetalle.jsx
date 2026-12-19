import { useState } from 'react';
import { IconEdit, IconChart } from '../../gestionSemanal/icons';
import FormSection from '../clientes/FormSection';
import VentasProductoModal from './VentasProductoModal';

const ReadField = ({ label, value, flex = 1 }) => (
  <div style={{ flex, minWidth: '160px' }}>
    <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#3e4c59', textTransform: 'uppercase', letterSpacing: '0.03em', marginBottom: '4px' }}>
      {label}
    </div>
    <div style={{ fontSize: '0.86rem', color: value ? '#14212b' : '#52606d' }}>
      {value || '<no informado>'}
    </div>
  </div>
);

export default function ProductoDetalle({ producto, onEdit }) {
  const [showVentas, setShowVentas] = useState(false);

  if (!producto) return null;

  return (
    <div>
      {/* Header con nombre + acciones */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '18px', gap: '10px', flexWrap: 'wrap' }}>
        <div>
          <div style={{ fontSize: '0.8rem', fontWeight: 600, color: '#3e4c59', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '2px' }}>
            Código {producto.codigo}
          </div>
          <div style={{ fontWeight: 700, fontSize: '1.05rem', color: '#14212b' }}>
            {producto.descripcion}
          </div>
        </div>
        <div style={{ display: 'flex', gap: '8px', flexShrink: 0 }}>
          <button onClick={() => setShowVentas(true)}
            className="d-inline-flex align-items-center gap-2"
            style={{
              border: '1px solid #7b8794', borderRadius: '4px', padding: '8px 16px',
              background: 'transparent', color: '#1b3a56', fontWeight: 600, fontSize: '0.9rem',
              cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = 'rgba(15,35,54,0.08)'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = 'transparent'; }}
          >
            <IconChart size={13} /> Ventas
          </button>
          <button onClick={onEdit}
            className="d-inline-flex align-items-center gap-2"
            style={{
              border: 'none', borderRadius: '4px', padding: '8px 16px',
              background: '#0f2336', color: 'white', fontWeight: 600, fontSize: '0.9rem',
              cursor: 'pointer', whiteSpace: 'nowrap', transition: 'background 0.15s',
            }}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#1b3a56'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#0f2336'; }}
          >
            <IconEdit size={13} /> Editar
          </button>
        </div>
      </div>

      <FormSection label="Identificación">
        <ReadField label="Descripción" value={producto.descripcion} />
      </FormSection>

      {showVentas && (
        <VentasProductoModal producto={producto} onClose={() => setShowVentas(false)} />
      )}
    </div>
  );
}
