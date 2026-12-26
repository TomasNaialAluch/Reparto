// Direcciones de los clientes fijos en el mapa: se ubica cada una UNA vez, se ajusta el punto y se guarda en la ficha.
import { useState } from 'react';
import { ubicarDireccion } from '../../../utils/cargarGoogleMaps';
import { Nota } from './ui';
import { boton, caja } from './estilos';

export default function PanelDirecciones({ fijos, hayMapa, editandoId, onAjustar, onTerminarAjuste, onGuardar }) {
  const [ocupado, setOcupado] = useState(false);
  const [msg, setMsg] = useState('');
  const conDir = fijos.filter((c) => c.direccion);
  const sinDir = fijos.filter((c) => !c.direccion);
  const sinPunto = conDir.filter((c) => !c.ubicacion);

  const ubicar = async (lista) => {
    setOcupado(true); setMsg('');
    let mal = 0;
    for (const c of lista) {
      try {
        const r = await ubicarDireccion(c.direccion);
        if (r) await onGuardar(c.id, { lat: r.lat, lng: r.lng, verificada: false }); else mal += 1;
      } catch (e) { console.error(e); mal += 1; }
    }
    setMsg(mal ? `${mal} dirección(es) no se pudieron ubicar. Revisá cómo están escritas.` : 'Listo.');
    setOcupado(false);
  };

  return (
    <section style={caja} aria-labelledby="pdr-t">
      <h2 id="pdr-t" style={{ fontSize: '1rem', margin: 0 }}>Direcciones de clientes fijos</h2>
      <Nota>La dirección se carga en la ficha del cliente (Proveedores y Clientes). Acá se ubica en el mapa; si Google la puso mal, arrastrá el punto y confirmalo.</Nota>
      {sinPunto.length > 0 && (
        <button type="button" style={boton()} disabled={!hayMapa || ocupado} onClick={() => ubicar(sinPunto)}>
          {ocupado ? 'Ubicando…' : `Ubicar las ${sinPunto.length} que faltan`}
        </button>
      )}
      {msg && <Nota>{msg}</Nota>}
      <ul style={{ listStyle: 'none', padding: 0, margin: '10px 0 0' }}>
        {conDir.map((c) => (
          <li key={c.id} style={{ padding: '6px 0', borderBottom: '1px solid #eef1f3', fontSize: '0.875rem' }}>
            <strong>{c.nombre}</strong> <span style={{ color: '#566069' }}>{c.direccion}</span>
            <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap' }}>
              <span style={{ fontWeight: 600, color: !c.ubicacion ? '#92400e' : c.ubicacion.verificada ? '#166534' : '#566069' }}>
                {!c.ubicacion ? 'Sin ubicar' : c.ubicacion.verificada ? 'Punto confirmado' : 'Punto sin confirmar'}
              </span>
              {c.ubicacion && editandoId !== c.id && <button type="button" style={boton(false)} onClick={() => onAjustar(c.id)}>Ver y ajustar</button>}
              {editandoId === c.id && <button type="button" style={boton()} onClick={() => onTerminarAjuste(true)}>Confirmar punto</button>}
              {editandoId === c.id && <button type="button" style={boton(false)} onClick={() => onTerminarAjuste(false)}>Cerrar</button>}
              {!c.ubicacion && <button type="button" style={boton(false)} disabled={!hayMapa || ocupado} onClick={() => ubicar([c])}>Ubicar</button>}
            </div>
          </li>
        ))}
      </ul>
      {sinDir.length > 0 && (
        <details style={{ marginTop: 10 }}>
          <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Faltan direcciones ({sinDir.length})</summary>
          <ul style={{ margin: '6px 0 0', paddingLeft: 18, fontSize: '0.875rem' }}>{sinDir.map((c) => <li key={c.id}>{c.nombre}</li>)}</ul>
        </details>
      )}
    </section>
  );
}
