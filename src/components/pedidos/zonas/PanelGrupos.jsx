// Grupos de clientes: se arman a mano, por zona dibujada o tocando clientes en el mapa. Se ven con el color del grupo.
import { useMemo, useState } from 'react';
import { puntoEnPoligono, tienePunto } from '../../../utils/mapaReparto';
import { Nota } from './ui';
import { boton, caja, entrada, COLORES_ZONA as COLORES } from './estilos';

const TIPOS_GRUPO = [
  ['zona', 'Zona'], ['empresa', 'Misma empresa'], ['barrio', 'Rubro en un barrio'], ['otro', 'Otro'],
];

export default function PanelGrupos({ grupos, clientes, zonas, activo, onActivar, onCrear, onCambiar, onBorrar, hayMapa }) {
  const [busca, setBusca] = useState('');
  const [aviso, setAviso] = useState('');
  const g = grupos?.find((x) => x.id === activo) || null;
  const miembros = useMemo(() => new Set(g?.miembros || []), [g]);
  const lista = useMemo(() => {
    const q = busca.trim().toLowerCase();
    return clientes.filter((c) => !q || c.nombre.toLowerCase().includes(q) || (c.direccion || '').toLowerCase().includes(q));
  }, [clientes, busca]);

  // Panorama: cuántos clientes hay por grupo, por zona dibujada, sin grupo y sin ubicar.
  const resumen = useMemo(() => {
    const ids = new Set(clientes.map((c) => c.id));
    const porGrupo = (grupos || []).map((x) => ({ ...x, n: (x.miembros || []).filter((m) => ids.has(m)).length }));
    const porZona = (zonas || []).filter((z) => z.activa !== false).map((z) => ({ id: z.id, nombre: z.nombre, color: z.color, n: clientes.filter((c) => tienePunto(c.ubicacion) && puntoEnPoligono(c.ubicacion, z.poligono)).length }));
    const enGrupo = new Set((grupos || []).flatMap((x) => x.miembros || []));
    const conPunto = clientes.filter((c) => tienePunto(c.ubicacion));
    return {
      porGrupo, porZona, sinGrupo: clientes.filter((c) => !enGrupo.has(c.id)).length, sinUbicar: clientes.length - conPunto.length,
      sinZona: conPunto.filter((c) => !(zonas || []).some((z) => z.activa !== false && puntoEnPoligono(c.ubicacion, z.poligono))).length,
    };
  }, [clientes, grupos, zonas]);
  const Fila = ({ color, nombre, n, onClick }) => (
    <tr onClick={onClick} style={{ cursor: onClick ? 'pointer' : 'default' }}>
      <td style={{ padding: '3px 0' }}><span style={{ display: 'inline-block', width: 10, height: 10, borderRadius: 5, background: color, marginRight: 6 }} />{nombre}</td>
      <td style={{ textAlign: 'right', fontWeight: 700 }}>{n}</td>
    </tr>
  );

  const gruposDe = (id) => (grupos || []).filter((x) => (x.miembros || []).includes(id));
  const alternar = (id) => onCambiar(g.id, { miembros: miembros.has(id) ? g.miembros.filter((x) => x !== id) : [...(g.miembros || []), id] });
  const nuevo = () => {
    const n = grupos?.length || 0;
    onCrear({ nombre: `Grupo ${n + 1}`, color: COLORES[n % COLORES.length] }).then((r) => onActivar(r.id)).catch(() => setAviso('No se pudo crear el grupo.'));
  };
  const sumarZona = (z) => {
    const dentro = clientes.filter((c) => tienePunto(c.ubicacion) && puntoEnPoligono(c.ubicacion, z.poligono)).map((c) => c.id);
    onCambiar(g.id, { miembros: [...new Set([...(g.miembros || []), ...dentro])] });
    setAviso(`${dentro.length} cliente(s) ubicados dentro de "${z.nombre}" sumados al grupo.`);
  };
  const quitar = () => { if (window.confirm(`¿Borrar el grupo "${g.nombre}"? Los clientes no se borran.`)) { onBorrar(g.id); onActivar(null); } };

  return (
    <section style={caja} aria-labelledby="pg-t">
      <h2 id="pg-t" style={{ fontSize: '1rem', margin: 0 }}>Grupos de clientes</h2>
      <Nota>Agrupá clientes que van juntos: una zona, los locales de una misma empresa, las carnicerías de un barrio. Cada grupo tiene su color en el mapa, para ver la asociación y después ponerles los mismos precios.</Nota>
      <div style={{ background: '#f4f6f8', borderRadius: 4, padding: 10, margin: '8px 0', fontSize: '0.875rem' }}>
        <strong>Panorama: {clientes.length} clientes</strong>
        <table style={{ width: '100%', borderCollapse: 'collapse', marginTop: 4 }}>
          <tbody>
            {resumen.porGrupo.length > 0 && <tr><td colSpan={2} style={{ color: '#566069', paddingTop: 6 }}>Por grupo</td></tr>}
            {resumen.porGrupo.map((x) => <Fila key={x.id} color={x.color} nombre={x.nombre} n={x.n} onClick={() => onActivar(x.id)} />)}
            {resumen.porZona.length > 0 && <tr><td colSpan={2} style={{ color: '#566069', paddingTop: 6 }}>Por zona del mapa</td></tr>}
            {resumen.porZona.map((z) => <Fila key={z.id} color={z.color} nombre={z.nombre} n={z.n} />)}
            <tr><td colSpan={2} style={{ color: '#566069', paddingTop: 6 }}>Pendientes</td></tr>
            <Fila color="#b5bec6" nombre="Sin ningún grupo" n={resumen.sinGrupo} />
            <Fila color="#b5bec6" nombre="Ubicados fuera de toda zona" n={resumen.sinZona} />
            <Fila color="#b5bec6" nombre="Sin ubicar en el mapa" n={resumen.sinUbicar} />
          </tbody>
        </table>
      </div>
      <button type="button" style={boton()} onClick={nuevo}>Crear grupo nuevo</button>
      {aviso && <Nota>{aviso}</Nota>}
      {grupos === null ? <Nota>Cargando…</Nota> : grupos.length === 0 ? <Nota>Todavía no hay grupos.</Nota> : (
        <ul style={{ listStyle: 'none', padding: 0, margin: '12px 0 0' }}>
          {grupos.map((x) => (
            <li key={x.id} style={{ border: `2px solid ${activo === x.id ? x.color : '#e3e8ec'}`, borderLeft: `6px solid ${x.color}`, borderRadius: 4, padding: 8, marginBottom: 8 }}>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <strong style={{ flex: 1 }}>{x.nombre}</strong>
                <span style={{ fontSize: '0.8125rem', color: '#566069' }}>{(x.miembros || []).length} cliente(s) · {TIPOS_GRUPO.find(([k]) => k === x.tipo)?.[1] || 'Otro'}</span>
                <button type="button" style={boton(false)} onClick={() => onActivar(activo === x.id ? null : x.id)}>{activo === x.id ? 'Cerrar' : 'Editar'}</button>
              </div>
              {x.descripcion && activo !== x.id && <Nota>{x.descripcion}</Nota>}
            </li>
          ))}
        </ul>
      )}
      {g && (
        <div style={{ borderTop: '1px solid #e3e8ec', marginTop: 8, paddingTop: 10 }}>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <input aria-label="Nombre del grupo" style={entrada} value={g.nombre || ''} onChange={(e) => onCambiar(g.id, { nombre: e.target.value })} />
            <input type="color" aria-label="Color" value={g.color || COLORES[0]} onChange={(e) => onCambiar(g.id, { color: e.target.value })} style={{ width: 44, height: 38, padding: 0, border: 'none', background: 'none' }} />
          </div>
          <div role="group" aria-label="Tipo de grupo" style={{ display: 'flex', gap: 4, flexWrap: 'wrap', margin: '8px 0' }}>
            {TIPOS_GRUPO.map(([k, t]) => (
              <button key={k} type="button" aria-pressed={g.tipo === k} onClick={() => onCambiar(g.id, { tipo: k })}
                style={{ minHeight: 36, borderRadius: 4, padding: '0 10px', fontWeight: 600, fontSize: '0.8125rem', cursor: 'pointer', border: '1px solid #3a5060', background: g.tipo === k ? '#3a5060' : '#fff', color: g.tipo === k ? '#fff' : '#3a5060' }}>{t}</button>
            ))}
          </div>
          <input aria-label="Descripción" placeholder="Descripción (opcional): por ejemplo, 'Carnicerías de Morón'" style={entrada} value={g.descripcion || ''} onChange={(e) => onCambiar(g.id, { descripcion: e.target.value })} />
          {zonas?.length > 0 && (
            <details style={{ margin: '8px 0' }}>
              <summary style={{ cursor: 'pointer', fontWeight: 600, fontSize: '0.875rem' }}>Sumar los clientes de una zona</summary>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                {zonas.map((z) => <button key={z.id} type="button" style={boton(false)} onClick={() => sumarZona(z)}>{z.nombre}</button>)}
              </div>
            </details>
          )}
          <Nota>{hayMapa ? 'Tocá los clientes en el mapa o tildalos acá para sumarlos o sacarlos del grupo.' : 'Tildá los clientes para sumarlos o sacarlos del grupo.'}</Nota>
          <input aria-label="Buscar cliente" placeholder="Buscar cliente o dirección" style={entrada} value={busca} onChange={(e) => setBusca(e.target.value)} />
          <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0', maxHeight: 280, overflowY: 'auto' }}>
            {lista.map((c) => {
              const otros = gruposDe(c.id).filter((o) => o.id !== g.id);
              return (
                <li key={c.id} style={{ padding: '4px 0', borderBottom: '1px solid #eef1f3', fontSize: '0.875rem' }}>
                  <label style={{ display: 'flex', gap: 8, alignItems: 'center', minHeight: 36, cursor: 'pointer' }}>
                    <input type="checkbox" checked={miembros.has(c.id)} onChange={() => alternar(c.id)} />
                    <span style={{ flex: 1 }}><strong>{c.nombre}</strong> <span style={{ color: '#566069' }}>{c.direccion}</span>
                      {!tienePunto(c.ubicacion) && <span style={{ color: '#92400e' }}> · sin ubicar en el mapa</span>}
                      {otros.map((o) => <span key={o.id} style={{ marginLeft: 6, padding: '0 6px', borderRadius: 8, background: o.color, color: '#fff', fontSize: '0.75rem' }}>{o.nombre}</span>)}
                    </span>
                  </label>
                </li>
              );
            })}
          </ul>
          <button type="button" style={{ ...boton(false), color: '#991b1b' }} onClick={quitar}>Borrar grupo</button>
        </div>
      )}
    </section>
  );
}
