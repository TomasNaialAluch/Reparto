// Encabezado de Pedidos, igual al de Hoy: línea chica en mayúsculas y título grande.
// Escritorio: solo el título (el estado de WhatsApp va en la barra de arriba). Celular: hamburguesa a la izquierda y alta de cliente a la derecha.
import { IconMenu, IconPlus, IconUserPlus } from '../gestionSemanal/icons';
import { COLORES } from './colores';
import { Eyebrow } from './ui';

const titulo = (extra) => ({
  margin: '2px 0 0', fontWeight: 800, color: '#212529', lineHeight: 1.15, wordBreak: 'break-word', ...extra,
});

const BotonCircular = ({ children, onClick, etiqueta, primario }) => (
  <button
    type="button"
    onClick={onClick}
    aria-label={etiqueta}
    style={{
      width: 40, height: 40, borderRadius: '50%', flexShrink: 0, cursor: 'pointer',
      display: 'flex', alignItems: 'center', justifyContent: 'center',
      border: primario ? 'none' : `1px solid ${COLORES.borde}`,
      background: primario ? COLORES.acero : '#fff',
      color: primario ? '#fff' : COLORES.aceroOscuro,
    }}
  >
    {children}
  </button>
);

const PedidosEncabezado = ({ titulo: texto, onMenu, onNuevo, etiquetaNuevo = 'Nuevo cliente', zona = 'entra' }) => (
  <>
    <div
      className="pedidos-solo-escritorio"
      style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 12, marginBottom: 14 }}
    >
      <div style={{ minWidth: 0 }}>
        <h2 style={titulo({ fontSize: '1.6rem' })}>{texto}</h2>
      </div>
    </div>

    <div className="pedidos-solo-celular" style={{ alignItems: 'center', gap: 10, marginBottom: 12 }}>
      <BotonCircular etiqueta={zona === 'sale' ? 'Abrir el menú del bot' : 'Abrir el menú de Pedidos'} onClick={onMenu}><IconMenu size={18} /></BotonCircular>
      <div style={{ flex: 1, minWidth: 0 }}>
        <Eyebrow>{zona === 'sale' ? 'Bot de WhatsApp · lo que sale' : 'Pedidos · lo que entra'}</Eyebrow>
        <h1 style={titulo({ fontSize: '1.3rem' })}>{texto}</h1>
      </div>
      <BotonCircular etiqueta={etiquetaNuevo} onClick={onNuevo} primario>{etiquetaNuevo === 'Nuevo corte' ? <IconPlus size={18} /> : <IconUserPlus size={18} />}</BotonCircular>
    </div>
  </>
);

export default PedidosEncabezado;
