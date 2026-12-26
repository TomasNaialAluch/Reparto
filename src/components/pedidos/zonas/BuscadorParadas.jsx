// Caja de búsqueda para sumar paradas: clientes, barrios de Capital y direcciones (Google Places).
import { useEffect, useMemo, useRef, useState } from 'react';
import { buscarLugares, nuevoTokenBusqueda, puntoDeLugar } from '../../../utils/cargarGoogleMaps';
import { centroDeBarrio, tienePunto } from '../../../utils/mapaReparto';
import { IconSearch } from '../../gestionSemanal/icons';
import { AZUL, BORDE, DORADO, entrada } from './estilos';

const sinTildes = (t) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const ETIQUETA = { cliente: 'Cliente', barrio: 'Barrio', direccion: 'Dirección' };

export default function BuscadorParadas({ clientes, barrios, centro, hayMapa, onElegir }) {
  const [texto, setTexto] = useState('');
  const [lugares, setLugares] = useState([]);
  const [activo, setActivo] = useState(0);
  const [abierto, setAbierto] = useState(false);
  const [aviso, setAviso] = useState('');
  const token = useRef(null);

  const buscado = sinTildes(texto).trim();
  const locales = useMemo(() => {
    if (buscado.length < 2) return [];
    const cl = clientes.filter((c) => sinTildes(c.nombre).includes(buscado) || sinTildes(c.direccion).includes(buscado)).slice(0, 4).map((c) => ({
      clave: `c${c.id}`, tipo: 'cliente', texto: c.nombre, detalle: tienePunto(c.ubicacion) ? c.direccion : 'falta ubicar su dirección (solapa Clientes)',
      bloqueada: !tienePunto(c.ubicacion), parada: { id: c.id, tipo: 'cliente', nombre: c.nombre, detalle: c.direccion, ...c.ubicacion },
    }));
    const ba = (barrios || []).filter((b) => sinTildes(b.properties.nombre).includes(buscado)).slice(0, 3).map((b) => {
      const p = centroDeBarrio(b);
      return { clave: `b${b.properties.nombre}`, tipo: 'barrio', texto: b.properties.nombre, detalle: 'Capital, se agrega su centro', parada: { tipo: 'barrio', nombre: b.properties.nombre, detalle: 'Barrio (centro)', ...p } };
    });
    return [...cl, ...ba];
  }, [buscado, clientes, barrios]);

  // Direcciones de Google: se piden con una pausa para no gastar una consulta por tecla
  useEffect(() => {
    if (!hayMapa || buscado.length < 3) { setLugares([]); return undefined; }
    let vivo = true;
    const t = setTimeout(async () => {
      try {
        if (!token.current) token.current = await nuevoTokenBusqueda();
        const r = await buscarLugares(texto.trim(), token.current, centro);
        if (vivo) { setLugares(r.map((l) => ({ clave: `g${l.texto}${l.detalle}`, tipo: 'direccion', texto: l.texto, detalle: l.detalle, prediccion: l.prediccion }))); setAviso(''); }
      } catch (e) { console.error(e); if (vivo) { setLugares([]); setAviso('No se pudo buscar direcciones. ¿Está activada la API Places (New)?'); } }
    }, 300);
    return () => { vivo = false; clearTimeout(t); };
  }, [texto, buscado, hayMapa, centro]);

  const opciones = [...locales, ...lugares];

  const elegir = async (o) => {
    if (!o || o.bloqueada) return;
    try {
      let parada = o.parada;
      if (o.tipo === 'direccion') {
        const p = await puntoDeLugar(o.prediccion);
        parada = { tipo: 'direccion', nombre: o.texto, detalle: p.direccion || o.detalle, lat: p.lat, lng: p.lng };
        token.current = null; // cada búsqueda terminada cierra su sesión
      }
      await onElegir(parada);
      setTexto(''); setLugares([]); setAbierto(false); setAviso('');
    } catch (e) { console.error(e); setAviso('No se pudo agregar esa parada.'); }
  };

  const tecla = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setAbierto(true); setActivo((a) => Math.min(a + 1, opciones.length - 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setActivo((a) => Math.max(a - 1, 0)); }
    else if (e.key === 'Enter' && abierto && opciones[activo]) { e.preventDefault(); elegir(opciones[activo]); }
    else if (e.key === 'Escape') setAbierto(false);
  };

  return (
    <div style={{ position: 'relative' }}>
      <div style={{ position: 'relative' }}>
        <span aria-hidden style={{ position: 'absolute', left: 10, top: 0, bottom: 0, display: 'flex', alignItems: 'center', pointerEvents: 'none', color: '#566069' }}><IconSearch size={16} /></span>
        <input
          type="search" role="combobox" aria-expanded={abierto && opciones.length > 0} aria-controls="bp-lista" aria-autocomplete="list"
          aria-activedescendant={abierto && opciones[activo] ? `bp-${activo}` : undefined} aria-label="Buscar una parada"
          name="buscar-parada" autoComplete="off" spellCheck={false} style={{ ...entrada, paddingLeft: 34 }}
          placeholder="Dirección, barrio o cliente…" value={texto}
          onChange={(e) => { setTexto(e.target.value); setAbierto(true); setActivo(0); }} onFocus={() => setAbierto(true)} onKeyDown={tecla}
          onBlur={() => setTimeout(() => setAbierto(false), 150)}
        />
      </div>
      {abierto && opciones.length > 0 && (
        <ul id="bp-lista" role="listbox" style={{ position: 'absolute', zIndex: 20, left: 0, right: 0, margin: '2px 0 0', padding: 0, listStyle: 'none', background: '#fff', border: `1px solid ${BORDE}`, borderTop: `3px solid ${DORADO}`, boxShadow: '0 10px 24px rgba(0,0,0,.15)', maxHeight: 320, overflowY: 'auto' }}>
          {opciones.map((o, i) => (
            <li key={o.clave} id={`bp-${i}`} role="option" aria-selected={i === activo} aria-disabled={o.bloqueada || undefined}
              onMouseDown={(e) => { e.preventDefault(); elegir(o); }} onMouseEnter={() => setActivo(i)}
              style={{ padding: '8px 10px', minHeight: 44, cursor: o.bloqueada ? 'not-allowed' : 'pointer', background: i === activo ? '#eef2f5' : '#fff', opacity: o.bloqueada ? 0.6 : 1, borderBottom: '1px solid #eef1f3' }}>
              <span style={{ fontSize: '0.75rem', fontWeight: 700, color: '#7a5a14', textTransform: 'uppercase', letterSpacing: '.04em' }}>{ETIQUETA[o.tipo]}</span>
              <div style={{ fontWeight: 600, color: AZUL, fontSize: '0.875rem' }}>{o.texto}</div>
              <div style={{ fontSize: '0.8125rem', color: '#566069' }}>{o.detalle}</div>
            </li>
          ))}
        </ul>
      )}
      {aviso && <p role="alert" style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: '#991b1b' }}>{aviso}</p>}
      {!hayMapa && <p style={{ margin: '4px 0 0', fontSize: '0.8125rem', color: '#566069' }}>Las direcciones se buscan cuando esté la clave de Google Maps. Clientes y barrios ya se encuentran.</p>}
    </div>
  );
}

