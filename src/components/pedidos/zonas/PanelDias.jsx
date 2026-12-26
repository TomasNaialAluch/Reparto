// La tabla de días y zonas (texto): la lee el bot para decirle al cliente qué día le llega.
import { useEffect, useState } from 'react';
import { useZonasReparto } from '../../../hooks/useZonasReparto';
import { Nota } from './ui';
import { boton, caja, entrada, DIAS_LARGO } from './estilos';

export default function PanelDias() {
  const { dias, error: errorCarga, guardar } = useZonasReparto();
  const [texto, setTexto] = useState(null);
  const [estado, setEstado] = useState('');
  useEffect(() => { if (dias && texto === null) setTexto(dias); }, [dias, texto]);

  const grabar = async () => {
    setEstado('Guardando…');
    try {
      await guardar(Object.fromEntries(Object.entries(texto).map(([n, v]) => [n, String(v || '').trim()]).filter(([, v]) => v)));
      setEstado('Guardado.');
    } catch (e) { console.error(e); setEstado('No se pudo guardar. Probá de nuevo.'); }
  };

  return (
    <section style={caja} aria-labelledby="pd-t">
      <h2 id="pd-t" style={{ fontSize: '1rem', margin: 0 }}>Días y zonas de reparto</h2>
      <Nota>Escribí las zonas o localidades de cada día, separadas por coma. Cuando un cliente pide envío y dice su dirección, el bot le avisa qué día se reparte a su zona.</Nota>
      {texto === null ? <Nota error={!!errorCarga}>{errorCarga ? 'No se pudo cargar.' : 'Cargando…'}</Nota> : Object.entries(DIAS_LARGO).map(([n, largo]) => (
        <label key={n} style={{ display: 'block', marginBottom: 8, fontWeight: 600, fontSize: '0.875rem' }}>{largo}
          <input style={entrada} value={texto[n] || ''} onChange={(e) => setTexto({ ...texto, [n]: e.target.value })} placeholder="Ej.: Morón, Ituzaingó, Castelar…" autoComplete="off" />
        </label>
      ))}
      <Nota>Un día en blanco = ese día no se reparte. Una zona puede estar en más de un día.</Nota>
      <button type="button" style={boton()} onClick={grabar} disabled={texto === null}>Guardar</button>
      {estado && <span role="status" style={{ marginLeft: 10, fontSize: '0.8125rem' }}>{estado}</span>}
    </section>
  );
}
