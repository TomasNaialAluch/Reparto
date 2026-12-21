// Logo de WhatsApp y el estado real del número del bot (lo confirma Meta, ver useEstadoWhatsApp).
import { haceCuanto } from '../../utils/avisos';

const COLOR_NIVEL = {
  ok: '#25D366', aviso: '#f5b301', error: '#e5484d', desconocido: '#9aa5ae', verificando: '#9aa5ae',
};

export const LogoWhatsApp = ({ size = 16, color = '#25D366' }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
    <path fill={color} d="M12 2a10 10 0 0 0-8.66 15l-1.3 4.76 4.88-1.28A10 10 0 1 0 12 2z" />
    <path fill="#fff" d="M17.2 14.4c-.28-.14-1.65-.81-1.9-.9-.26-.1-.44-.14-.63.14-.19.28-.72.9-.88 1.08-.16.19-.32.21-.6.07-.28-.14-1.18-.43-2.24-1.38a8.4 8.4 0 0 1-1.55-1.93c-.16-.28 0-.43.12-.57.13-.13.28-.33.42-.5.14-.16.19-.28.28-.46.1-.19.05-.35-.02-.5-.07-.13-.63-1.51-.86-2.07-.23-.54-.46-.47-.63-.48h-.54a1.04 1.04 0 0 0-.75.35 3.15 3.15 0 0 0-.98 2.34c0 1.38 1 2.72 1.15 2.9.14.19 1.98 3.02 4.8 4.24 2.36 1.02 2.84.81 3.35.76.51-.05 1.65-.67 1.88-1.32.23-.65.23-1.2.16-1.32-.07-.11-.26-.18-.54-.32z" />
  </svg>
);

const nivelDe = (estado, verificando) => (verificando && !estado ? 'verificando' : estado?.nivel || 'desconocido');

/** Punto de color con halo, según el nivel. */
export const PuntoEstado = ({ nivel }) => (
  <span
    aria-hidden
    style={{
      width: 8, height: 8, borderRadius: '50%', display: 'inline-block', flexShrink: 0,
      background: COLOR_NIVEL[nivel], boxShadow: `0 0 0 3px ${COLOR_NIVEL[nivel]}33`,
    }}
  />
);

/** Recuadro de la barra oscura: logo, punto y "Conectado" (o lo que diga Meta). */
export const ChipWhatsApp = ({ estado, verificando, onClick }) => {
  const nivel = nivelDe(estado, verificando);
  const texto = nivel === 'verificando' ? 'Verificando…' : estado?.titulo || 'No se pudo verificar';
  return (
    <button type="button" className="pedidos-tchip" onClick={onClick} title={estado?.detalle || 'Estado del WhatsApp del bot'}>
      <LogoWhatsApp size={16} />
      <span>WhatsApp</span>
      <PuntoEstado nivel={nivel} />
      <span>{texto}</span>
    </button>
  );
};

/** Ficha completa para "Conexión con WhatsApp". */
export const FichaWhatsApp = ({ estado, verificando, onActualizar, ultimoAnotado }) => {
  const nivel = nivelDe(estado, verificando);
  return (
    <div className="pedidos-card" style={{ display: 'flex', flexDirection: 'column', gap: 10, maxWidth: 640 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
        <LogoWhatsApp size={30} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 800, fontSize: '1.05rem', display: 'flex', alignItems: 'center', gap: 8 }}>
            <PuntoEstado nivel={nivel} />
            {nivel === 'verificando' ? 'Verificando con Meta…' : estado?.titulo}
          </div>
          <div style={{ color: '#495057', fontSize: '0.9rem' }}>{estado?.detalle}</div>
        </div>
      </div>
      <dl className="pedidos-datos">
        <div><dt>Calidad según Meta</dt><dd className="pedidos-mono">{estado?.calidad ? estado.calidad.toUpperCase() : '—'}</dd></div>
        <div><dt>Último mensaje de un cliente</dt><dd className="pedidos-mono">{estado?.ultimoMensaje ? haceCuanto(new Date(estado.ultimoMensaje).getTime()) : '—'}</dd></div>
        <div><dt>Último pedido anotado por el bot</dt><dd className="pedidos-mono">{ultimoAnotado ? haceCuanto(ultimoAnotado) : '—'}</dd></div>
        <div><dt>Verificado</dt><dd className="pedidos-mono">{estado?.verificado ? haceCuanto(new Date(estado.verificado).getTime()) : '—'}</dd></div>
      </dl>
      <div>
        <button type="button" className="pedidos-boton" disabled={verificando} onClick={() => onActualizar(true)}>
          {verificando ? 'Verificando…' : 'Verificar ahora'}
        </button>
      </div>
      <div style={{ fontSize: '0.85rem', color: '#495057' }}>
        El bot atiende el chat de la web y el WhatsApp del negocio. Lo que anota aparece en <strong>Entrantes</strong> y en <strong>Pedidos del día</strong>.
      </div>
    </div>
  );
};
