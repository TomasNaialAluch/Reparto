// Precios por kilo que el bot manda cuando el cliente pide "precios" (opción 3 del menú).
// Los cortes salen del catálogo de Mercadería; acá solo se les pone precio y si están disponibles.
// Se guarda solo, al salir del campo o al apretar Enter.
import { useEffect, useMemo, useState } from 'react';
import { normalizarNombre } from '../../../utils/nombres';
import { parsearPrecio, textoPrecios } from '../../../utils/pedidosBot';
import { IconSearch } from '../../gestionSemanal/icons';
import { COLORES } from '../colores';
import { Eyebrow, Pill, VacioEstado } from '../ui';
import { INPUT, card } from './estilosCatalogo';
import { Interruptor, Nota, VistaPrevia } from './piezas';

const fechaCorta = (f) => {
  const [, m, d] = String(f || '').split('-');
  return m && d ? `${Number(d)}/${Number(m)}` : '';
};

const SIN_CATEGORIA = 'Sin categoría';

const BOTON_CHICO = {
  border: '1px solid #d3d9de', borderRadius: 8, background: 'transparent', color: COLORES.muted,
  padding: '5px 10px', fontSize: '0.75rem', fontWeight: 600, cursor: 'pointer',
};

const FilaPrecio = ({ corte, guardado, onGuardar, onOcultar }) => {
  const [texto, setTexto] = useState(guardado?.precioKg ? String(guardado.precioKg) : '');
  const [error, setError] = useState('');
  const [estado, setEstado] = useState(''); // '' | 'guardando' | 'guardado'
  const disponible = guardado ? guardado.disponible !== false : true;

  // Si el precio cambia desde otro lado (otra pestaña o persona), el campo lo refleja.
  useEffect(() => { setTexto(guardado?.precioKg ? String(guardado.precioKg) : ''); }, [guardado?.precioKg]);

  const guardar = async (nuevoTexto, nuevoDisponible) => {
    const precio = parsearPrecio(nuevoTexto);
    if (Number.isNaN(precio)) { setError('Poné un precio válido, por ejemplo 12500.'); return; }
    setError('');
    setEstado('guardando');
    try {
      await onGuardar(corte.id, { corte: corte.nombre, precioKg: precio, disponible: nuevoDisponible });
      setEstado('guardado');
      setTimeout(() => setEstado(''), 1500);
    } catch (e) {
      console.error(e);
      setError('No se pudo guardar. Probá de nuevo.');
      setEstado('');
    }
  };

  const alSalir = () => {
    if (!texto.trim()) { setError(''); return; } // vacío = sin precio, no se guarda nada
    if (parsearPrecio(texto) === guardado?.precioKg) return;
    guardar(texto, disponible);
  };

  const sinPrecio = !guardado?.precioKg;

  const quitar = async () => {
    setError('');
    try {
      await onOcultar(corte.id, corte.nombre, true);
    } catch (e) {
      console.error(e);
      setError('No se pudo quitar. Probá de nuevo.');
    }
  };

  const color = sinPrecio ? '#c9d3da' : disponible ? '#25D366' : '#adb5bd';
  return (
    <div className="precio-tile" style={{ borderTopColor: color }}>
      <div className="precio-tile-cab">
        <div className="precio-tile-nombre" title={corte.nombre}>{corte.nombre}</div>
        <button type="button" className="precio-tile-quitar" onClick={quitar} aria-label={`Quitar ${corte.nombre} de la lista`} title="Quitar de la lista">×</button>
      </div>
      <div className="precio-tile-precio">
        <span>$</span>
        <input
          type="text"
          inputMode="decimal"
          aria-label={`Precio por kilo de ${corte.nombre}`}
          value={texto}
          placeholder="por kg"
          onChange={(e) => { setTexto(e.target.value); setError(''); }}
          onBlur={alSalir}
          onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        />
      </div>
      <div className="precio-tile-pie">
        <Interruptor
          activo={disponible}
          etiqueta={`${corte.nombre} disponible`}
          deshabilitado={sinPrecio}
          onCambiar={(v) => guardar(String(guardado.precioKg), v)}
        />
        <span className="precio-tile-estado">
          {estado === 'guardando' ? 'Guardando…' : estado === 'guardado' ? 'Listo ✓' : sinPrecio ? 'Sin precio' : disponible ? `Al ${fechaCorta(guardado.actualizado)}` : 'Sin stock'}
        </span>
      </div>
      {error && <div className="precio-tile-error">{error}</div>}
    </div>
  );
};

const PreciosPanel = ({ cortes, cargandoCortes, precios, actualizado, onGuardar, onOcultar }) => {
  const [buscar, setBuscar] = useState('');
  const [verQuitados, setVerQuitados] = useState(false);
  const [categoria, setCategoria] = useState('todas');
  const [estadoFiltro, setEstadoFiltro] = useState('todos');
  const porCorte = useMemo(() => Object.fromEntries(precios.map((p) => [p.id, p])), [precios]);

  const enLista = cortes.filter((c) => !porCorte[c.id]?.oculto);
  const quitados = cortes.filter((c) => porCorte[c.id]?.oculto);
  const q = normalizarNombre(buscar);
  const conPrecio = enLista.filter((c) => porCorte[c.id]?.precioKg > 0).length;
  const categorias = [...new Set(enLista.map((c) => c.categoria || SIN_CATEGORIA))]
    .sort((a, b) => (a === SIN_CATEGORIA) - (b === SIN_CATEGORIA) || a.localeCompare(b, 'es'));
  const pasaEstado = (c) => {
    const g = porCorte[c.id];
    if (estadoFiltro === 'sinPrecio') return !(g?.precioKg > 0);
    if (estadoFiltro === 'sinStock') return g?.precioKg > 0 && g.disponible === false;
    return true;
  };
  const visibles = enLista.filter((c) => (!q || normalizarNombre(c.nombre).includes(q))
    && (categoria === 'todas' || (c.categoria || SIN_CATEGORIA) === categoria)
    && pasaEstado(c));
  const grupos = categorias
    .map((cat) => ({ cat, cortes: visibles.filter((c) => (c.categoria || SIN_CATEGORIA) === cat) }))
    .filter((g) => g.cortes.length > 0);
  const sinPrecioTotal = enLista.length - conPrecio;
  const sinStockTotal = enLista.filter((c) => porCorte[c.id]?.precioKg > 0 && porCorte[c.id].disponible === false).length;

  // Mientras carga no se muestra "0 de 0" ni "no tenemos la lista de precios": parecería que el bot no tiene precios.
  if (cargandoCortes) return <div style={{ color: COLORES.muted, padding: 12 }}>Cargando precios…</div>;

  if (cortes.length === 0) {
    return (
      <VacioEstado
        titulo="Todavía no hay cortes"
        detalle="Los cortes se cargan desde Mercadería. Cuando existan, acá les ponés el precio."
      />
    );
  }

  return (
    <div className="pedidos-hoy-grid precios-grid">
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: 1, minWidth: 160 }}>
            <span style={{ position: 'absolute', left: 10, top: 8, color: COLORES.muted }}><IconSearch size={14} /></span>
            <input
              type="search"
              value={buscar}
              placeholder="Buscar un corte"
              aria-label="Buscar un corte"
              onChange={(e) => setBuscar(e.target.value)}
              style={{ ...INPUT, paddingLeft: 30 }}
            />
          </div>
          <Pill fondo="rgba(106,136,153,0.12)" color={COLORES.aceroOscuro}>{conPrecio} de {enLista.length} con precio</Pill>
        </div>

        <div className="precio-filtros" role="group" aria-label="Filtrar por categoría">
          <button type="button" className={`pedidos-chip${categoria === 'todas' ? ' on' : ''}`} onClick={() => setCategoria('todas')}>Todas</button>
          {categorias.map((cat) => (
            <button key={cat} type="button" className={`pedidos-chip${categoria === cat ? ' on' : ''}`} onClick={() => setCategoria(cat)}>
              {cat} <span className="pedidos-mono">{enLista.filter((c) => (c.categoria || SIN_CATEGORIA) === cat).length}</span>
            </button>
          ))}
          <span className="precio-filtros-sep" />
          <button type="button" className={`pedidos-chip${estadoFiltro === 'sinPrecio' ? ' on' : ''}`} onClick={() => setEstadoFiltro(estadoFiltro === 'sinPrecio' ? 'todos' : 'sinPrecio')}>
            Sin precio <span className="pedidos-mono">{sinPrecioTotal}</span>
          </button>
          <button type="button" className={`pedidos-chip${estadoFiltro === 'sinStock' ? ' on' : ''}`} onClick={() => setEstadoFiltro(estadoFiltro === 'sinStock' ? 'todos' : 'sinStock')}>
            Sin stock <span className="pedidos-mono">{sinStockTotal}</span>
          </button>
        </div>

        {grupos.map((g) => (
          <section key={g.cat} aria-label={g.cat}>
            <h3 className="precio-grupo">{g.cat} <span className="pedidos-mono">{g.cortes.length}</span></h3>
            <div className="precio-grilla">
              {g.cortes.map((c) => (
                <FilaPrecio key={c.id} corte={c} guardado={porCorte[c.id]} onGuardar={onGuardar} onOcultar={onOcultar} />
              ))}
            </div>
          </section>
        ))}
        {visibles.length === 0 && !cargandoCortes && (
          <VacioEstado titulo="Ningún corte coincide" detalle="Probá con otra palabra." />
        )}

        {quitados.length > 0 && (
          <button type="button" onClick={() => setVerQuitados((v) => !v)} style={{ ...BOTON_CHICO, alignSelf: 'flex-start' }}>
            {verQuitados ? 'Ocultar los quitados' : `Ver quitados (${quitados.length})`}
          </button>
        )}
        {verQuitados && quitados.map((c) => (
          <div key={c.id} style={{ ...card('#adb5bd'), display: 'flex', alignItems: 'center', gap: 12 }}>
            <span style={{ flex: 1, color: COLORES.muted, fontSize: '0.88rem' }}>{c.nombre}</span>
            <button type="button" onClick={() => onOcultar(c.id, c.nombre, false)} style={BOTON_CHICO}>Volver a la lista</button>
          </div>
        ))}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10, alignSelf: 'start' }}>
        <VistaPrevia texto={textoPrecios(precios, actualizado)} titulo="Así se manda por WhatsApp" />
        <Nota>
          <Eyebrow style={{ marginBottom: 4 }}>Cómo funciona</Eyebrow>
          El bot manda solo los cortes con precio y disponibles, ordenados por nombre, con la fecha de la última actualización.
        </Nota>
      </div>
    </div>
  );
};

export default PreciosPanel;
