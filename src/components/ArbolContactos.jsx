// Vista de árbol de contactos: ramas por etiqueta, por grupo o por tipo; cada rama muestra un resumen y se expande.
import { useMemo, useState } from 'react';
import { Hashtags } from './Etiquetas';
import { telefonosConNombre, textoTelefono } from '../utils/whatsapp';

const AGRUPAR = [['etiquetas', 'Por etiqueta'], ['grupos', 'Por grupo de reparto'], ['tipo', 'Proveedor / Cliente']];
const VISIBLES = 8; // tarjetas que se ven antes de "Ver los N"

/** Arma las ramas [{ clave, titulo, color, contactos }] según el criterio. Un contacto puede estar en varias ramas. */
const armarRamas = (contactos, criterio, grupos = []) => {
  const ramas = new Map();
  const poner = (clave, titulo, color, c) => {
    if (!ramas.has(clave)) ramas.set(clave, { clave, titulo, color, contactos: [] });
    ramas.get(clave).contactos.push(c);
  };
  contactos.forEach((c) => {
    if (criterio === 'etiquetas') {
      const t = c.etiquetas || [];
      if (!t.length) poner('~sin', 'Sin etiqueta', null, c);
      t.forEach((x) => poner(`e:${x.toLowerCase()}`, `#${x}`, null, c));
    } else if (criterio === 'grupos') {
      const g = grupos.filter((x) => (x.miembros || []).includes(c.id));
      if (!g.length) poner('~sin', 'Sin grupo', null, c);
      g.forEach((x) => poner(`g:${x.id}`, x.nombre, x.color, c));
    } else {
      if (c.roles?.proveedor) poner('p', 'Proveedores', null, c);
      if (c.roles?.cliente) poner('c', 'Clientes', null, c);
      if (!c.roles?.proveedor && !c.roles?.cliente) poner('~sin', 'Sin tipo', null, c);
    }
  });
  return [...ramas.values()].sort((a, b) => (a.clave.startsWith('~') - b.clave.startsWith('~')) || b.contactos.length - a.contactos.length || a.titulo.localeCompare(b.titulo, 'es'));
};

function Tarjeta({ c, debo, dinero, onFicha, onEditar, onEtiqueta }) {
  const tel = telefonosConNombre(c).map(textoTelefono)[0];
  return (
    <div className="ct-card">
      <div className="ct-nombre">{c.nombre}</div>
      <div className="ct-roles">
        {c.roles?.proveedor && <span className="fz-etq fz-etq--info">Proveedor</span>}
        {c.roles?.cliente && <span className="fz-etq fz-etq--ok">Cliente</span>}
        {debo > 0 && <span className="fz-etq fz-etq--falta">{dinero(debo)}</span>}
      </div>
      <div className="fz-suave ct-card__dato">{tel || c.contacto?.direccion || '—'}</div>
      {(c.etiquetas || []).length > 0 && <div className="ct-sub"><Hashtags etiquetas={c.etiquetas} onClick={onEtiqueta} /></div>}
      <div className="ct-acciones">
        <button type="button" className="fz-btn" onClick={() => onFicha(c.id)}>Ficha</button>
        <button type="button" className="fz-btn fz-btn--sec" onClick={() => onEditar(c)}>Editar</button>
      </div>
    </div>
  );
}

export default function ArbolContactos({ contactos, grupos, criterio, onCriterio, pendientePorContacto, dinero, onFicha, onEditar, onEtiqueta }) {
  const ramas = useMemo(() => armarRamas(contactos, criterio, grupos), [contactos, criterio, grupos]);
  const [abiertas, setAbiertas] = useState({}); // clave -> 'todo' | 'cerrada'
  const estado = (r) => abiertas[`${criterio}|${r.clave}`] || 'resumen';
  const poner = (r, v) => setAbiertas((a) => ({ ...a, [`${criterio}|${r.clave}`]: v }));

  return (
    <div className="ct-arbol">
      <div className="ct-arbol__barra" role="group" aria-label="Agrupar por">
        {AGRUPAR.map(([k, t]) => <button key={k} type="button" className="fz-btn fz-btn--sec" aria-pressed={criterio === k} onClick={() => onCriterio(k)}>{t}</button>)}
        <button type="button" className="fz-btn fz-btn--sec" onClick={() => setAbiertas(Object.fromEntries(ramas.map((r) => [`${criterio}|${r.clave}`, 'todo'])))}>Abrir todo</button>
        <button type="button" className="fz-btn fz-btn--sec" onClick={() => setAbiertas(Object.fromEntries(ramas.map((r) => [`${criterio}|${r.clave}`, 'cerrada'])))}>Cerrar todo</button>
      </div>
      {ramas.length === 0 && <div className="fz-vacio">No hay contactos en esta vista.</div>}
      {ramas.length > 0 && (
        <div className="ct-arbol__raiz">
          <span className="ct-raiz">Contactos <span className="ct-cuenta">{contactos.length}</span></span>
          <ul className="ct-rama-lista">
            {ramas.map((r) => {
              const e = estado(r);
              const n = r.contactos.length;
              const deuda = r.contactos.reduce((s, c) => s + (pendientePorContacto[c.id]?.pendiente || 0), 0);
              const clientes = r.contactos.filter((c) => c.roles?.cliente).length;
              const muestra = e === 'todo' ? r.contactos : e === 'cerrada' ? [] : r.contactos.slice(0, VISIBLES);
              return (
                <li key={r.clave} className="ct-nodo" style={r.color ? { '--ct-linea': r.color } : undefined}>
                  <button type="button" className="ct-rama__cab" aria-expanded={e !== 'cerrada'} onClick={() => poner(r, e === 'cerrada' ? 'resumen' : 'cerrada')}>
                    <span className="ct-sin__flecha" aria-hidden="true">{e === 'cerrada' ? '▶' : '▼'}</span>
                    <strong>{r.titulo}</strong>
                    <span className="ct-cuenta">{n}</span>
                    <span className="fz-suave">{clientes} {clientes === 1 ? 'cliente' : 'clientes'}{n - clientes > 0 ? ` · ${n - clientes} otros` : ''}{deuda > 0 ? ` · le debo ${dinero(deuda)}` : ''}</span>
                  </button>
                  {e !== 'cerrada' && (
                    <>
                      <ul className="ct-hojas">
                        {muestra.map((c) => (
                          <li key={c.id} className="ct-nodo ct-nodo--hoja">
                            <Tarjeta c={c} debo={pendientePorContacto[c.id]?.pendiente || 0} dinero={dinero} onFicha={onFicha} onEditar={onEditar} onEtiqueta={onEtiqueta} />
                          </li>
                        ))}
                        {n > VISIBLES && (
                          <li className="ct-nodo ct-nodo--hoja">
                            <button type="button" className="fz-btn fz-btn--sec" onClick={() => poner(r, e === 'todo' ? 'resumen' : 'todo')}>
                              {e === 'todo' ? 'Ver menos' : `Ver los ${n} (faltan ${n - VISIBLES})`}
                            </button>
                          </li>
                        )}
                      </ul>
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}
