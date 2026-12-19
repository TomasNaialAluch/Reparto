import { IconReceipt, IconX } from '../../gestionSemanal/icons';

export default function FacturasTaskbar({ minimizadas, getLabel, onRestaurar, onCerrar }) {
  if (minimizadas.length === 0) return null;

  return (
    <div style={{
      // bottom deja lugar para la FloatingNavbar (fixed, abajo) sin superponerse.
      position: 'fixed', bottom: '86px', left: '50%', transform: 'translateX(-50%)',
      display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center',
      maxWidth: '92vw', zIndex: 990,
    }}>
      {minimizadas.map(v => (
        <div key={v.key}
          onClick={() => onRestaurar(v.key)}
          className="d-inline-flex align-items-center gap-2"
          style={{
            padding: '8px 10px 8px 12px', borderRadius: '4px',
            border: '1px solid #c3ccd5', background: 'white',
            boxShadow: '0 4px 14px rgba(0,0,0,0.14)', cursor: 'pointer',
            fontSize: '0.9rem', fontWeight: 600, color: '#14212b',
          }}
        >
          <span style={{ display: 'flex', color: '#0f2336' }}><IconReceipt size={13} /></span>
          {getLabel(v)}
          <button
            onClick={(e) => { e.stopPropagation(); onCerrar(v.key); }}
            title="Cerrar"
            className="d-inline-flex align-items-center justify-content-center"
            style={{ width: '20px', height: '20px', border: 'none', borderRadius: '4px', background: 'rgba(180,35,24,0.1)', color: '#b42318', cursor: 'pointer' }}
          >
            <IconX size={10} />
          </button>
        </div>
      ))}
    </div>
  );
}
