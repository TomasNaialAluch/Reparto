// Vista de árbol de contactos: ramas por etiqueta, por grupo o por tipo; cada rama muestra un resumen y se expande.
import { useMemo, useState } from 'react';
import { Hashtags } from './Etiquetas';
import { telefonosConNombre, textoTelefono } from '../utils/whatsapp';

const AGRUPAR = [['etiquetas', 'Por etiqueta'], ['grupos', 'Por grupo de reparto'], ['tipo', 'Proveedor / Cliente']];
const VISTA_PREVIA = 3; // contactos que cuelgan de cada rama antes de abrirla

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

function Mini({ c, debo, dinero }) {
  return (
    <div className="ct-mini">
      <strong>{c.nombre}</strong>
      <span className="fz-suave">{c.roles?.cliente && c.roles?.proveedor ? 'Cliente y proveedor' : c.roles?.proveedor ? 'Proveedor' : 'Cliente'}{debo > 0 ? ` · ${dinero(debo)}` : ''}</span>
    </div>
  );
}

export default function ArbolContactos({ contactos, grupos, criterio, onCriterio, pendientePorContacto, dinero, onFicha, onEditar, onEtiqueta }) {
  const ramas = useMemo(() => armarRamas(contactos, criterio, grupos), [contactos, criterio, grupos]);
  const [abierta, setAbierta] = useState(null); // clave de la rama abierta a lo ancho
  const actual = ramas.find((r) => `${criterio}|${r.clave}` === abierta) || null;
  const debo = (c) => pendientePorContacto[c.id]?.pendiente || 0;
  const resumen = (r) => {
    const clientes = r.contactos.filter((c) => c.roles?.cliente).length;
    const deuda = r.contactos.reduce((t, c) => t + debo(c), 0);
    return `${clientes} ${clientes === 1 ? 'cliente' : 'clientes'}${r.contactos.length - clientes > 0 ? ` · ${r.contactos.length - clientes} otros` : ''}${deuda > 0 ? ` · le debo ${dinero(deuda)}` : ''}`;
  };

  return (
    <div className="ct-arbol">
      <div className="ct-arbol__barra" role="group" aria-label="Agrupar por">
        {AGRUPAR.map(([k, t]) => <button key={k} type="button" className="fz-btn fz-btn--sec" aria-pressed={criterio === k} onClick={() => { onCriterio(k); setAbierta(null); }}>{t}</button>)}
      </div>
      {ramas.length === 0 ? <div className="fz-vacio">No hay contactos en esta vista.</div> : (
        <div className="ct-t">
          <div className="ct-t__raiz"><span className="ct-raiz">Contactos <span className="ct-cuenta">{contactos.length}</span></span></div>
          <ul className="ct-t__hijos">
            {ramas.map((r) => {
              const clave = `${criterio}|${r.clave}`;
              const sel = clave === abierta;
              return (
                <li key={r.clave} className="ct-t__col" style={r.color ? { '--ct-linea': r.color } : undefined}>
                  <button type="button" className="ct-t__rama" aria-pressed={sel} onClick={() => setAbierta(sel ? null : clave)} title="Abrir esta rama a lo ancho">
                    <strong>{r.titulo}</strong>
                    <span className="ct-cuenta">{r.contactos.length}</span>
                    <span className="fz-suave">{resumen(r)}</span>
                  </button>
                  <div className="ct-t__pila">
                    {r.contactos.slice(0, VISTA_PREVIA).map((c) => <Mini key={c.id} c={c} debo={debo(c)} dinero={dinero} />)}
                    {r.contactos.length > VISTA_PREVIA && (
                      <button type="button" className="ct-t__mas" onClick={() => setAbierta(clave)}>+{r.contactos.length - VISTA_PREVIA} más · abrir</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {actual && (
            <section className="ct-abierta" style={actual.color ? { borderTopColor: actual.color } : undefined} aria-label={`Rama ${actual.titulo}`}>
              <div className="ct-abierta__cab">
                <strong>{actual.titulo}</strong> <span className="ct-cuenta">{actual.contactos.length}</span>
                <span className="fz-suave">{resumen(actual)}</span>
                <span className="fz-zona__sp" />
                <button type="button" className="fz-btn fz-btn--sec" onClick={() => setAbierta(null)}>Cerrar</button>
              </div>
              <div className="ct-cards">
                {actual.contactos.map((c) => <Tarjeta key={c.id} c={c} debo={debo(c)} dinero={dinero} onFicha={onFicha} onEditar={onEditar} onEtiqueta={onEtiqueta} />)}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
