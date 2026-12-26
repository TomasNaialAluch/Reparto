// Lista de paradas: se reordena arrastrando (o con el teclado: espacio, flechas, espacio) y se quita con la cruz.
import {
  DndContext, KeyboardSensor, PointerSensor, closestCenter, useSensor, useSensors,
} from '@dnd-kit/core';
import { SortableContext, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { IconX } from '../../gestionSemanal/icons';
import { AZUL, BORDE } from './estilos';

const ETIQ = { cliente: 'Cliente', barrio: 'Barrio', direccion: 'Dirección', mapa: 'Punto en el mapa' };

function Fila({ p, i, hora, onQuitar }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: p.id });
  return (
    <li ref={setNodeRef} style={{ transform: CSS.Transform.toString(transform), transition, display: 'flex', alignItems: 'center', gap: 8, padding: '6px 0', borderBottom: '1px solid #eef1f3', background: isDragging ? '#eef2f5' : 'transparent', position: 'relative', zIndex: isDragging ? 2 : 1 }}>
      <button type="button" aria-label={`Mover ${p.nombre}`} {...attributes} {...listeners}
        style={{ cursor: 'grab', touchAction: 'none', border: 0, background: 'none', color: '#566069', minWidth: 44, minHeight: 44 }}>
        <svg width="14" height="18" viewBox="0 0 14 18" fill="currentColor" aria-hidden="true">{[3, 9, 15].flatMap((y) => [3.5, 10.5].map((x) => <circle key={`${x}-${y}`} cx={x} cy={y} r="1.6" />))}</svg>
      </button>
      <span aria-hidden style={{ background: AZUL, color: '#e3c27a', borderRadius: 999, minWidth: 24, height: 24, display: 'grid', placeItems: 'center', fontWeight: 700, fontSize: '0.75rem' }}>{i + 1}</span>
      <span style={{ flex: 1, minWidth: 0, fontSize: '0.875rem' }}>
        <strong style={{ display: 'block', overflowWrap: 'anywhere' }}>{p.nombre}</strong>
        <span style={{ color: '#566069', fontSize: '0.8125rem', overflowWrap: 'anywhere' }}>{ETIQ[p.tipo] || ''}{p.detalle ? ` · ${p.detalle}` : ''}</span>
        {p.soloEstaSemana && <span style={{ display: 'inline-block', marginTop: 2, fontSize: '0.75rem', fontWeight: 700, color: '#92400e', background: '#faf3e2', border: '1px solid #e3c27a', borderRadius: 3, padding: '0 6px' }}>Solo esta semana</span>}
      </span>
      {hora && <span className="pedidos-mono" style={{ fontSize: '0.875rem', color: AZUL }}>{hora}</span>}
      <button type="button" aria-label={`Quitar ${p.nombre}`} onClick={() => onQuitar(p.id)}
        style={{ border: `1px solid ${BORDE}`, background: '#fff', color: '#566069', borderRadius: 4, minWidth: 44, minHeight: 44, display: 'grid', placeItems: 'center', cursor: 'pointer' }}><IconX size={14} /></button>
    </li>
  );
}

export default function ListaParadas({ paradas, horas, onOrden, onQuitar }) {
  const sensores = useSensors(useSensor(PointerSensor, { activationConstraint: { distance: 5 } }), useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }));
  const alSoltar = ({ active, over }) => {
    if (!over || active.id === over.id) return;
    const ids = paradas.map((p) => p.id);
    const de = ids.indexOf(active.id);
    const a = ids.indexOf(over.id);
    ids.splice(a, 0, ids.splice(de, 1)[0]);
    onOrden(ids);
  };
  return (
    <DndContext sensors={sensores} collisionDetection={closestCenter} onDragEnd={alSoltar}>
      <SortableContext items={paradas.map((p) => p.id)} strategy={verticalListSortingStrategy}>
        <ol style={{ listStyle: 'none', margin: 0, padding: 0 }}>
          {paradas.map((p, i) => <Fila key={p.id} p={p} i={i} hora={horas?.[i]} onQuitar={onQuitar} />)}
        </ol>
      </SortableContext>
    </DndContext>
  );
}

