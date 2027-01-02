// Vista de árbol de contactos: ramas por etiqueta, por grupo o por tipo; cada rama muestra un resumen y se expande.
import { useMemo, useState } from 'react';
import { Hashtags } from './Etiquetas';
import { telefonosConNombre, textoTelefono } from '../utils/whatsapp';

const AGRUPAR = [['etiquetas', 'Por etiqueta'], ['grupos', 'Por grupo de reparto'], ['tipo', 'Proveedor / Cliente']];
const VISTA_PREVIA = 3; // contactos que cuelgan de cada rama antes de abrirla

/** Arma las ramas [{ clave, titulo, color, contactos }] según el criterio. Un contacto puede estar en varias ramas. */
const armarRamas = (contactos, criterio, grupos = [], etiquetasExtra = []) => {
  const ramas = new Map();
  // `valor` es el nombre real de la etiqueta o el id del grupo (para poder mover contactos entre ramas)
  const rama = (clave, titulo, color, valor) => {
    if (!ramas.has(clave)) ramas.set(clave, { clave, titulo, color, valor, contactos: [] });
    return ramas.get(clave);
  };
  const poner = (clave, titulo, color, c, valor) => { rama(clave, titulo, color, valor).contactos.push(c); };
  if (criterio === 'etiquetas') etiquetasExtra.forEach((x) => rama(`e:${x.toLowerCase()}`, `#${x}`, null, x));
  if (criterio === 'grupos') grupos.forEach((g) => rama(`g:${g.id}`, g.nombre, g.color, g.id));
  contactos.forEach((c) => {
    if (criterio === 'etiquetas') {
      const t = c.etiquetas || [];
      if (!t.length) poner('~sin', 'Sin etiqueta', null, c);
      t.forEach((x) => poner(`e:${x.toLowerCase()}`, `#${x}`, null, c, x));
    } else if (criterio === 'grupos') {
      const g = grupos.filter((x) => (x.miembros || []).includes(c.id));
      if (!g.length) poner('~sin', 'Sin grupo', null, c);
      g.forEach((x) => poner(`g:${x.id}`, x.nombre, x.color, c, x.id));
    } else {
      if (c.roles?.proveedor) poner('p', 'Proveedores', null, c);
      if (c.roles?.cliente) poner('c', 'Clientes', null, c);
      if (!c.roles?.proveedor && !c.roles?.cliente) poner('~sin', 'Sin tipo', null, c);
    }
  });
  return [...ramas.values()].sort((a, b) => (a.clave.startsWith('~') - b.clave.startsWith('~')) || b.contactos.length - a.contactos.length || a.titulo.localeCompare(b.titulo, 'es'));
};

function Tarjeta({ c, debo, dinero, onFicha, onEditar, onEtiqueta, arrastre }) {
  const tel = telefonosConNombre(c).map(textoTelefono)[0];
  return (
    <div className="ct-card" onDoubleClick={() => onEditar(c)} title="Doble clic para editar" {...arrastre}>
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

const filas = (lista, n) => Array.from({ length: Math.ceil(lista.length / n) }, (_, k) => lista.slice(k * n, k * n + n));

function Mini({ c, debo, dinero, arrastre, onEditar }) {
  return (
    <div className="ct-mini" onDoubleClick={() => onEditar(c)} title="Doble clic para editar" {...arrastre}>
      <strong>{c.nombre}</strong>
      <span className="fz-suave">{c.roles?.cliente && c.roles?.proveedor ? 'Cliente y proveedor' : c.roles?.proveedor ? 'Proveedor' : 'Cliente'}{debo > 0 ? ` · ${dinero(debo)}` : ''}</span>
    </div>
  );
}

export default function ArbolContactos({ contactos, grupos, etiquetasExtra = [], criterio, onCriterio, pendientePorContacto, dinero, onFicha, onEditar, onEtiqueta, onMover, onCrearRama, onNuevoEn }) {
  const ramas = useMemo(() => armarRamas(contactos, criterio, grupos, etiquetasExtra), [contactos, criterio, grupos, etiquetasExtra]);
  const [nueva, setNueva] = useState(null); // null = cerrado, texto = creando
  const [sobre, setSobre] = useState(null); // clave de la rama sobre la que se arrastra
  const puedeMover = criterio !== 'tipo' && !!onMover;
  const sinRama = (r) => r.clave === '~sin';
  const origen = (r) => (sinRama(r) ? null : r.valor);
  // Arrastrar un contacto de una rama a otra le cambia la etiqueta (o el grupo). Con Alt lo deja también en la rama de origen.
  const arrastre = (c, r) => (puedeMover ? {
    draggable: true,
    onDragStart: (e) => { e.dataTransfer.setData('text/plain', JSON.stringify({ id: c.id, de: origen(r) })); e.dataTransfer.effectAllowed = 'copyMove'; },
  } : {});
  const destino = (r) => (puedeMover ? {
    onDragOver: (e) => { e.preventDefault(); setSobre(r.clave); },
    onDragLeave: () => setSobre((v) => (v === r.clave ? null : v)),
    onDrop: (e) => {
      e.preventDefault(); setSobre(null);
      try { const d = JSON.parse(e.dataTransfer.getData('text/plain')); if (d.de !== origen(r)) onMover({ id: d.id, de: d.de, a: origen(r), copiar: e.altKey }); } catch { /* no era un contacto */ }
    },
  } : {});
  const crear = () => { const n = (nueva || '').trim().replace(/^#+/, ''); if (n) onCrearRama?.(n); setNueva(null); };
  const [abierta, setAbierta] = useState(null); // clave de la rama abierta a lo ancho
  const actual = ramas.find((r) => `${criterio}|${r.clave}` === abierta) || null;
  const debo = (c) => pendientePorContacto[c.id]?.pendiente || 0;
  const resumen = (r) => {
    const clientes = r.contactos.filter((c) => c.roles?.cliente).length;
    const deuda = r.contactos.reduce((t, c) => t + debo(c), 0);
    return `${clientes} ${clientes === 1 ? 'cliente' : 'clientes'}${r.contactos.length - clientes > 0 ? ` · ${r.contactos.length - clientes} otros` : ''}${deuda > 0 ? ` · a pagar ${dinero(deuda)}` : ''}`;
  };

  return (
    <div className="ct-arbol">
      <div className="ct-arbol__barra" role="group" aria-label="Agrupar por">
        {onCrearRama && criterio !== 'tipo' && (nueva === null
          ? <button type="button" data-ir="arbol-nueva" className="fz-btn" onClick={() => setNueva('')}>{criterio === 'etiquetas' ? '+ Nueva etiqueta' : '+ Nuevo grupo'}</button>
          : <span className="ct-arbol__nueva"><input className="fz-input" autoFocus aria-label="Nombre" value={nueva} placeholder={criterio === 'etiquetas' ? 'Ej: Saavedra' : 'Nombre del grupo'} onChange={(e) => setNueva(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') crear(); if (e.key === 'Escape') setNueva(null); }} /><button type="button" className="fz-btn" onClick={crear}>Crear</button><button type="button" className="fz-btn fz-btn--sec" onClick={() => setNueva(null)}>Cancelar</button></span>)}
        {AGRUPAR.map(([k, t]) => <button key={k} data-ir={`arbol-${k}`} type="button" className="fz-btn fz-btn--sec" aria-pressed={criterio === k} onClick={() => { onCriterio(k); setAbierta(null); }}>{t}</button>)}
      </div>
      {ramas.length === 0 ? <div className="fz-vacio">No hay contactos en esta vista.</div> : (
        <div className="ct-t">
          <div className="ct-t__raiz"><span className="ct-raiz">Contactos <span className="ct-cuenta">{contactos.length}</span></span></div>
          <ul className="ct-t__hijos">
            {ramas.map((r) => {
              const clave = `${criterio}|${r.clave}`;
              const sel = clave === abierta;
              return (
                <li key={r.clave} className={`ct-t__col${sobre === r.clave ? ' ct-sobre' : ''}`} {...destino(r)} style={r.color ? { '--ct-linea': r.color } : undefined}>
                  <button type="button" className="ct-t__rama" aria-pressed={sel} onClick={() => setAbierta(sel ? null : clave)} title="Abrir esta rama a lo ancho">
                    <strong>{r.titulo}</strong>
                    <span className="ct-cuenta">{r.contactos.length}</span>
                    <span className="fz-suave">{resumen(r)}</span>
                  </button>
                  <div className="ct-t__pila">
                    {r.contactos.slice(0, VISTA_PREVIA).map((c) => <Mini key={c.id} c={c} debo={debo(c)} dinero={dinero} arrastre={arrastre(c, r)} onEditar={onEditar} />)}
                    {onNuevoEn && criterio !== 'tipo' && !sinRama(r) && (
                      <button type="button" className="ct-t__nuevo" onClick={() => onNuevoEn(r)} aria-label={`Crear contacto en ${r.titulo}`} title={`Crear un cliente o proveedor ya con ${r.titulo}`}>+</button>
                    )}
                    {r.contactos.length === 0 && puedeMover && <div className="ct-t__vacia">Arrastrá contactos acá</div>}
                    {r.contactos.length > VISTA_PREVIA && (
                      <button type="button" className="ct-t__mas" onClick={() => setAbierta(clave)}>+{r.contactos.length - VISTA_PREVIA} más · abrir</button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
          {actual && (
            <section className={`ct-ab${sobre === actual.clave ? ' ct-sobre' : ''}`} {...destino(actual)} style={actual.color ? { '--ct-linea': actual.color } : undefined} aria-label={`Rama ${actual.titulo}`}>
              <div className="ct-ab__nodo">
                <strong>{actual.titulo}</strong> <span className="ct-cuenta">{actual.contactos.length}</span>
                <span className="ct-ab__res">{resumen(actual)}</span>
                <button type="button" className="fz-btn fz-btn--sec" onClick={() => setAbierta(null)}>Cerrar</button>
              </div>
              <div className="ct-ab__tronco">
                {filas(actual.contactos, 5).map((fila, k) => (
                  <ul key={k} className="ct-ab__fila">
                    {fila.map((c) => (
                      <li key={c.id} className="ct-ab__hoja">
                        <Tarjeta c={c} debo={debo(c)} dinero={dinero} onFicha={onFicha} onEditar={onEditar} onEtiqueta={onEtiqueta} arrastre={arrastre(c, actual)} />
                      </li>
                    ))}
                  </ul>
                ))}
                {onNuevoEn && criterio !== 'tipo' && !sinRama(actual) && (
                  <div className="ct-ab__fila ct-ab__fila--nuevo">
                    <div className="ct-ab__hoja">
                      <button type="button" className="ct-card ct-card--nuevo" onClick={() => onNuevoEn(actual)}>
                        <span aria-hidden="true">+</span>
                        <span>Crear cliente o proveedor en {actual.titulo}</span>
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
