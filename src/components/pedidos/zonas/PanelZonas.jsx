// Zonas dibujadas en el mapa: nombre, color, días de reparto y forma.
import { Nota } from './ui';
import { boton, caja, entrada, COLORES_ZONA as COLORES, NOMBRES_DIA } from './estilos';



export default function PanelZonas({ zonas, modo, resaltada, hayMapa, onResaltar, onDibujar, onBarrios, barriosElegidos = [], cargandoBarrios, onCrearConBarrios, onEditar, onCancelar, onCambiar, onBorrar }) {
  const quitar = (z) => { if (window.confirm(`¿Borrar la zona "${z.nombre}"? No se puede deshacer.`)) onBorrar(z.id); };
  const alternarDia = (z, d) => onCambiar(z.id, { dias: (z.dias || []).includes(d) ? z.dias.filter((x) => x !== d) : [...(z.dias || []), d].sort() });

  return (
    <section style={caja} aria-labelledby="pz-t">
      <h2 id="pz-t" style={{ fontSize: '1rem', margin: 0 }}>Zonas en el mapa</h2>
      <Nota>Dibujá cada zona sobre el mapa y marcá qué días se reparte. Con eso el sistema sabe si una dirección cae en una zona que se reparte ese día.</Nota>
      {!hayMapa && <Nota error>Para dibujar hace falta la clave de Google Maps (ver el aviso de arriba).</Nota>}
      {modo === 'dibujar' ? (
        <div>
          <Nota>Tocá el mapa para ir marcando los vértices. Para cerrar la zona, tocá el primer punto o el último dos veces.</Nota>
          <button type="button" style={boton(false)} onClick={onCancelar}>Cancelar</button>
        </div>
      ) : modo === 'barrios' ? (
        <div>
          <Nota>Tocá en el mapa los barrios de Capital que forman la zona (tocá de nuevo para sacarlo).</Nota>
          <Nota>{cargandoBarrios ? 'Cargando barrios…' : barriosElegidos.length ? `Elegidos (${barriosElegidos.length}): ${barriosElegidos.join(', ')}` : 'Todavía no elegiste ninguno.'}</Nota>
          <button type="button" style={boton()} onClick={onCrearConBarrios} disabled={!barriosElegidos.length}>Crear zona con estos barrios</button>{' '}
          <button type="button" style={boton(false)} onClick={onCancelar}>Cancelar</button>
        </div>
      ) : modo === 'editar' ? (
        <div>
          <Nota>Arrastrá los puntos para cambiar la forma. Los puntos del medio de cada lado agregan vértices nuevos. Se guarda solo al soltar.</Nota>
          <button type="button" style={boton()} onClick={onCancelar}>Listo</button>
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button type="button" data-ir="zona-dibujar" style={boton()} onClick={onDibujar} disabled={!hayMapa}>Dibujar zona nueva</button>
          <button type="button" style={boton(false)} onClick={onBarrios} disabled={!hayMapa}>Marcar barrios de Capital</button>
        </div>
      )}
      {zonas === null ? <Nota>Cargando…</Nota> : zonas.length === 0 ? <Nota>Todavía no hay zonas dibujadas.</Nota> : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
          {zonas.map((z) => (
            <li key={z.id} style={{ border: `2px solid ${resaltada === z.id ? z.color : '#e3e8ec'}`, borderLeft: `6px solid ${z.color}`, borderRadius: 4, padding: 8, marginBottom: 8, opacity: z.activa === false ? 0.6 : 1 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input aria-label="Nombre de la zona" style={entrada} value={z.nombre || ''} onChange={(e) => onCambiar(z.id, { nombre: e.target.value })} onFocus={() => onResaltar(z.id)} />
                <input type="color" aria-label="Color" value={z.color || COLORES[0]} onChange={(e) => onCambiar(z.id, { color: e.target.value })} style={{ width: 44, height: 38, padding: 0, border: 'none', background: 'none' }} />
              </div>
              <div role="group" aria-label="Días de reparto" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '8px 0' }}>
                {Object.entries(NOMBRES_DIA).map(([n, c]) => {
                  const on = (z.dias || []).includes(Number(n));
                  return (
                    <button key={n} type="button" aria-pressed={on} onClick={() => alternarDia(z, Number(n))}
                      style={{ minHeight: 36, minWidth: 44, borderRadius: 4, fontWeight: 600, fontSize: '0.8125rem', cursor: 'pointer', border: '1px solid #243b53', background: on ? '#243b53' : '#fff', color: on ? '#fff' : '#243b53' }}>{c}</button>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" style={boton(false)} onClick={() => onResaltar(resaltada === z.id ? null : z.id)}>Ver</button>
                <button type="button" style={boton(false)} onClick={() => onEditar(z.id)} disabled={!hayMapa || modo !== 'ver' || z.poligono.includes('MultiPolygon')} title={z.poligono.includes('MultiPolygon') ? 'Una zona hecha con varios barrios no se edita: borrala y armala de nuevo' : undefined}>Editar forma</button>
                <button type="button" style={boton(false)} onClick={() => onCambiar(z.id, { activa: z.activa === false })}>{z.activa === false ? 'Activar' : 'Pausar'}</button>
                <button type="button" style={{ ...boton(false), color: '#991b1b' }} onClick={() => quitar(z)}>Borrar</button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

