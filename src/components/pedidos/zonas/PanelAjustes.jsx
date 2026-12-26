// Valores del reparto que usan el recorrido y el "¿entra?". Quedan en pedidos_config/mapa_reparto.
import { useEffect, useState } from 'react';
import { ubicarDireccion } from '../../../utils/cargarGoogleMaps';
import { Nota } from './ui';
import { boton, caja, entrada } from './estilos';

const CAMPOS = [
  ['horaSalida', 'Hora de salida', 'time'], ['horaCorte', 'Hora de corte (pedidos después de esta hora van al día siguiente)', 'time'],
  ['minutosParada', 'Minutos por parada', 'number'], ['maxParadas', 'Máximo de paradas', 'number'],
  ['maxHorasJornada', 'Máximo de horas de jornada', 'number'], ['maxKmJornada', 'Máximo de km por jornada', 'number'],
  ['desvioMaximoMin', 'Desvío (minutos) a partir del cual decide una persona', 'number'],
];

export default function PanelAjustes({ config, hayMapa, onGuardar }) {
  const [f, setF] = useState(config);
  const [msg, setMsg] = useState('');
  useEffect(() => { setF(config); }, [config]);
  const cambiarSalida = (id, cambios) => setF((x) => ({ ...x, depositos: x.depositos.map((d) => (d.id === id ? { ...d, ...cambios } : d)) }));
  const agregarSalida = () => setF((x) => ({ ...x, depositos: [...x.depositos, { id: `salida-${Date.now()}`, nombre: '', direccion: '' }] }));
  const quitarSalida = (id) => setF((x) => { const lista = x.depositos.filter((d) => d.id !== id); return { ...x, depositos: lista, depositoActivo: x.depositoActivo === id ? lista[0].id : x.depositoActivo }; });

  const grabar = async () => {
    setMsg('Guardando…');
    try {
      const previas = new Map(config.depositos.map((d) => [d.id, d]));
      const depositos = [];
      for (const d of f.depositos) {
        const direccion = String(d.direccion || '').trim();
        const base = { id: d.id, nombre: String(d.nombre || '').trim() || 'Punto de salida', direccion };
        const antes = previas.get(d.id);
        if (antes && antes.direccion === direccion && antes.lat != null) { depositos.push({ ...base, lat: antes.lat, lng: antes.lng }); continue; }
        if (!direccion || !hayMapa) { depositos.push(base); continue; }
        const r = await ubicarDireccion(direccion);
        if (!r) { setMsg(`No se pudo ubicar «${direccion}». Revisá cómo está escrita.`); return; }
        depositos.push({ ...base, lat: r.lat, lng: r.lng });
      }
      const n = (k) => Number(f[k]);
      await onGuardar({ depositos, depositoActivo: f.depositoActivo, horaSalida: f.horaSalida, horaCorte: f.horaCorte, minutosParada: n('minutosParada'), maxParadas: n('maxParadas'), maxHorasJornada: n('maxHorasJornada'), maxKmJornada: n('maxKmJornada'), desvioMaximoMin: n('desvioMaximoMin') });
      setMsg('Guardado.');
    } catch (e) { console.error(e); setMsg('No se pudo guardar.'); }
  };

  return (
    <section style={caja} aria-labelledby="pa-t">
      <h2 id="pa-t" style={{ fontSize: '1rem', margin: 0 }}>Ajustes del reparto</h2>
      <Nota>Son valores de partida: cambialos cuando sepas los reales.</Nota>
      <fieldset style={{ border: '1px solid #d3d9de', borderRadius: 4, padding: 10, margin: '0 0 12px' }}>
        <legend style={{ fontSize: '0.875rem', fontWeight: 600, padding: '0 6px' }}>De dónde sale y adónde vuelve el reparto</legend>
        {f.depositos.map((d) => (
          <div key={d.id} style={{ display: 'grid', gap: 6, marginBottom: 10 }}>
            <label style={{ display: 'flex', gap: 8, alignItems: 'center', fontSize: '0.875rem', minHeight: 44 }}>
              <input type="radio" name="salida-activa" checked={f.depositoActivo === d.id} onChange={() => setF({ ...f, depositoActivo: d.id })} />
              Usar este punto
              {d.lat != null ? <span style={{ color: '#166534', fontWeight: 600 }}>· ubicado en el mapa</span> : <span style={{ color: '#92400e', fontWeight: 600 }}>· sin ubicar todavía</span>}
            </label>
            <input style={entrada} aria-label="Nombre del punto de salida" value={d.nombre} onChange={(e) => cambiarSalida(d.id, { nombre: e.target.value })} placeholder="Nombre, ej.: El negocio…" name="salida-nombre" autoComplete="off" />
            <input style={entrada} aria-label="Dirección del punto de salida" value={d.direccion} onChange={(e) => cambiarSalida(d.id, { direccion: e.target.value })} placeholder="Ej.: C. José E. Rodó 6341, CABA…" name="salida-direccion" autoComplete="off" />
            {f.depositos.length > 1 && <button type="button" style={{ ...boton(false), justifySelf: 'start', color: '#991b1b' }} onClick={() => quitarSalida(d.id)}>Quitar este punto</button>}
          </div>
        ))}
        <button type="button" style={boton(false)} onClick={agregarSalida}>Agregar otro punto de salida</button>
        {!hayMapa && <Nota>Se ubican en el mapa cuando esté la clave de Google Maps.</Nota>}
      </fieldset>
      {CAMPOS.map(([k, t, tipo]) => (
        <label key={k} style={{ display: 'block', fontWeight: 600, fontSize: '0.875rem', marginBottom: 8 }}>{t}
          <input type={tipo} style={entrada} value={f[k] ?? ''} onChange={(e) => setF({ ...f, [k]: e.target.value })} />
        </label>
      ))}
      <button type="button" style={boton()} onClick={grabar}>Guardar</button>
      {msg && <span role="status" style={{ marginLeft: 10, fontSize: '0.8125rem' }}>{msg}</span>}
    </section>
  );
}
