// "Probar un pedido nuevo": ¿se puede llevar ese día? Mira la zona, el día de reparto y cuánto alarga el recorrido.
import { useState } from 'react';
import { ubicarDireccion } from '../../../utils/cargarGoogleMaps';
import { evaluarViabilidad, tienePunto } from '../../../utils/mapaReparto';
import { Nota } from './ui';
import { AZUL, DIAS_LARGO, DORADO, boton, entrada } from './estilos';

const COLOR = { viable: '#166534', desvio: '#92400e', no_viable: '#991b1b', revisar: '#566069' };
const TITULO = { viable: 'Se puede llevar', desvio: 'Se puede, pero que decida una persona', no_viable: 'No se puede ese día', revisar: 'Hay que revisarlo a mano' };

export default function PanelEntra({ fecha, fijos, paradas, zonas, config, hayMapa, onNuevo }) {
  const [clienteId, setClienteId] = useState('');
  const [direccion, setDireccion] = useState('');
  const [res, setRes] = useState(null);
  const [ocupado, setOcupado] = useState(false);
  const dia = new Date(`${fecha}T12:00:00`).getDay();

  const evaluar = async () => {
    setOcupado(true); setRes(null);
    try {
      let nuevo = null;
      const c = fijos.find((x) => x.id === clienteId);
      if (c && tienePunto(c.ubicacion)) nuevo = c.ubicacion;
      else if (direccion.trim() && hayMapa) { const r = await ubicarDireccion(direccion.trim()); if (r) nuevo = { lat: r.lat, lng: r.lng }; }
      const r = evaluarViabilidad({ paradas: paradas.filter((p) => p.id !== clienteId), nuevo, zonas: zonas || [], diaSemana: dia, cfg: config });
      setRes(r);
      onNuevo(nuevo && r.estado !== 'revisar' ? { ...nuevo, etiqueta: '+', color: COLOR[r.estado], id: '_nuevo', titulo: 'Pedido nuevo' } : null);
    } catch (e) { console.error(e); setRes({ estado: 'revisar', motivo: 'No se pudo ubicar la dirección.' }); }
    setOcupado(false);
  };

  return (
    <details style={{ marginTop: 18, borderTop: `1px solid #c3ccd5`, paddingTop: 10 }}>
      <summary style={{ cursor: 'pointer', fontWeight: 700, color: AZUL, minHeight: 44, display: 'flex', alignItems: 'center' }}>Probar un pedido nuevo</summary>
      <Nota>Se prueba contra el recorrido del {DIAS_LARGO[dia] || 'domingo'} {fecha.split('-').reverse().join('/')}. Primero mira si esa zona se reparte ese día; después, cuánto alarga el recorrido.</Nota>
      <label style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem' }}>Cliente fijo
        <select aria-label="Cliente fijo" style={entrada} value={clienteId} onChange={(e) => setClienteId(e.target.value)}>
          <option value="">Otro: escribo la dirección</option>
          {fijos.filter((c) => tienePunto(c.ubicacion)).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
        </select>
      </label>
      {!clienteId && (
        <label style={{ display: 'block', marginTop: 8, fontWeight: 600, fontSize: '0.875rem' }}>Dirección
          <input aria-label="Dirección del pedido nuevo" style={entrada} value={direccion} onChange={(e) => setDireccion(e.target.value)} placeholder="Ej.: Av. Rivadavia 1234, Morón…" name="direccion" autoComplete="off" />
        </label>
      )}
      <div style={{ marginTop: 10 }}>
        <button type="button" style={boton()} disabled={ocupado || (!clienteId && !direccion.trim())} onClick={evaluar}>{ocupado ? 'Calculando…' : 'Ver si se puede llevar'}</button>
      </div>
      {res && (
        <div role="status" style={{ marginTop: 10, borderLeft: `4px solid ${COLOR[res.estado]}`, padding: '8px 12px', background: '#faf3e2', border: '1px solid #c3ccd5', borderLeftWidth: 4, borderLeftColor: COLOR[res.estado] }}>
          <strong style={{ color: COLOR[res.estado] }}>{TITULO[res.estado]}</strong>
          <div style={{ fontSize: '0.875rem' }}>{res.motivo}</div>
          {res.zonas?.length > 0 && <div style={{ fontSize: '0.8125rem' }}>Zona: {res.zonas.map((z) => z.nombre).join(', ')}</div>}
          {res.proximosDias?.length > 0 && <div style={{ fontSize: '0.8125rem' }}>Esa zona se reparte: {res.proximosDias.map((d) => DIAS_LARGO[d]).join(', ')}.</div>}
          {res.totalKm != null && <div style={{ fontSize: '0.8125rem', color: DORADO }}>Con este pedido: {res.totalKm.toFixed(1)} km, {(res.totalMin / 60).toFixed(1)} h en total.</div>}
        </div>
      )}
    </details>
  );
}

