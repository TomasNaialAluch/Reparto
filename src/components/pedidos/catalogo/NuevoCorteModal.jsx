// Alta de un corte nuevo desde Precios del bot. Va al catálogo único de cortes
// (el mismo de Pedidos, Mercadería y Facturación); después se le pone el precio en la grilla.
import { useEffect, useState } from 'react';
import { normalizarNombre } from '../../../utils/nombres';
import { COLORES } from '../colores';
import { BotonGhost, BotonPrimario } from '../ui';
import { INPUT, ETIQUETA_CAMPO } from './estilosCatalogo';

/** Busca un corte que ya use ese texto como nombre o como alias. */
const buscarCorteExistente = (cortes, texto) => {
  const clave = normalizarNombre(texto);
  if (!clave) return null;
  return cortes.find((c) => c.nombreNormalizado === clave
    || (c.alias || []).some((a) => normalizarNombre(a) === clave)) || null;
};

const NuevoCorteModal = ({ cortes, categorias, crearCorte, onClose, onCreado }) => {
  const [nombre, setNombre] = useState('');
  const [categoria, setCategoria] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  const existente = buscarCorteExistente(cortes, nombre);
  const archivado = existente && existente.activo === false;
  const duplicado = existente && !archivado;
  const mensajeDuplicado = duplicado
    ? (normalizarNombre(existente.nombre) === normalizarNombre(nombre)
      ? `Ya existe un corte llamado "${existente.nombre}".`
      : `"${nombre.trim()}" ya es otro nombre del corte "${existente.nombre}".`)
    : '';

  const guardar = async (e) => {
    e.preventDefault();
    if (!nombre.trim()) { setError('Poné el nombre del corte.'); return; }
    if (duplicado) return;
    setGuardando(true);
    setError('');
    try {
      const r = await crearCorte(archivado ? existente.nombre : nombre, categoria);
      onCreado?.(r);
      onClose();
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar. Probá de nuevo.');
      setGuardando(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Nuevo corte"
      onClick={onClose}
      style={{
        position: 'fixed', inset: 0, background: 'rgba(15,35,54,0.55)', zIndex: 1000,
        display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 16,
      }}
    >
      <form
        onClick={(e) => e.stopPropagation()}
        onSubmit={guardar}
        style={{
          background: '#fff', borderRadius: 6, width: '100%', maxWidth: 400, padding: 18,
          display: 'flex', flexDirection: 'column', gap: 12,
        }}
      >
        <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 800, color: COLORES.texto }}>Nuevo corte</h2>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={ETIQUETA_CAMPO}>Nombre del corte</span>
          <input
            autoFocus
            style={INPUT}
            value={nombre}
            placeholder="Por ejemplo: Vacío"
            onChange={(e) => { setNombre(e.target.value); setError(''); }}
          />
        </label>
        <label style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <span style={ETIQUETA_CAMPO}>Categoría (opcional)</span>
          <input
            style={INPUT}
            list="categorias-cortes"
            value={categoria}
            placeholder="Cerdo, Embutidos, Menudencias…"
            onChange={(e) => setCategoria(e.target.value)}
          />
          <datalist id="categorias-cortes">
            {categorias.map((c) => <option key={c} value={c} />)}
          </datalist>
        </label>
        {mensajeDuplicado && <div style={{ color: '#8b1c26', fontSize: '0.85rem' }}>{mensajeDuplicado}</div>}
        {archivado && (
          <div style={{ color: COLORES.muted, fontSize: '0.85rem' }}>
            "{existente.nombre}" estaba archivado. Al guardar vuelve a la lista.
          </div>
        )}
        {error && <div style={{ color: '#8b1c26', fontSize: '0.85rem' }}>{error}</div>}
        <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
          <BotonGhost onClick={onClose}>Cancelar</BotonGhost>
          <BotonPrimario onClick={guardar} disabled={guardando || !!duplicado || !nombre.trim()}>
            {archivado ? 'Volver a la lista' : 'Agregar corte'}
          </BotonPrimario>
        </div>
      </form>
    </div>
  );
};

export default NuevoCorteModal;
