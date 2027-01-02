// Editor del Inicio: se arrastran los botones y las filas directo sobre el Inicio.
// Mouse y dedo (mantener apretado un momento) arrastran; con teclado: Tab hasta el botón o la
// manija de la fila, Espacio para agarrar, flechas para moverlo y Espacio para soltarlo.
import { useRef, useState } from 'react';
import {
  DndContext, DragOverlay, KeyboardSensor, MouseSensor, TouchSensor, closestCenter, pointerWithin,
  useDroppable, useSensor, useSensors,
} from '@dnd-kit/core';
import {
  SortableContext, arrayMove, rectSortingStrategy, sortableKeyboardCoordinates,
  useSortable, verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import Tecla from './Tecla';
import EditorWidgets from './EditorWidgets';
import { normalizarWidgets } from '../../config/widgetsHome';
import {
  CON_CANDADO, idDe, normalizar, moverTecla, dondeEsta, ocultar, renombrarBloque, agregarBloque, borrarBloque,
} from '../../config/homeSecciones';
import './editor.css';

const T = (id) => `t:${id}`;
const F = (clave) => `f:${clave}`;
const sin = (id) => String(id).slice(2);
const esTecla = (id) => String(id).startsWith('t:');

const TeclaArrastrable = ({ id, item, alOcultar, enBandeja }) => {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: T(id) });
  return (
    <div
      ref={setNodeRef}
      className={`editor-tecla${isDragging ? ' editor-tecla-agarrada' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      {...attributes}
      {...listeners}
      aria-label={`${item.label}. Botón del inicio, se puede mover.`}
    >
      <Tecla Icon={item.Icon} label={item.label} candado={CON_CANDADO.includes(item.path)} soloVista />
      {!enBandeja && (
        <button type="button" className="editor-quitar" aria-label={`Ocultar ${item.label}`} onClick={alOcultar}>×</button>
      )}
    </div>
  );
};

const Bandeja = ({ ids, porId }) => {
  const { setNodeRef, isOver } = useDroppable({ id: F('ocultos') });
  return (
    <section className={`editor-bandeja${isOver ? ' editor-sobre' : ''}`} aria-label="Botones ocultos">
      <h3>Botones ocultos</h3>
      <p>Arrastrá acá lo que no querés mostrar. Para volver a mostrarlo, arrastralo de vuelta a una fila.</p>
      <SortableContext items={ids.map(T)} strategy={rectSortingStrategy}>
        <div ref={setNodeRef} className="home-teclas editor-teclas">
          {ids.map((id) => <TeclaArrastrable key={id} id={id} item={porId(id)} enBandeja />)}
          {ids.length === 0 && <span className="editor-vacia">No hay botones ocultos.</span>}
        </div>
      </SortableContext>
    </section>
  );
};

const FilaArrastrable = ({ bloque, porId, alRenombrar, alBorrar, alOcultar }) => {
  const { attributes, listeners, setNodeRef, setActivatorNodeRef, transform, transition, isDragging, isOver } = useSortable({ id: F(bloque.clave) });
  return (
    <section
      ref={setNodeRef}
      className={`editor-fila-viva${isDragging ? ' editor-fila-agarrada' : ''}${isOver ? ' editor-sobre' : ''}`}
      style={{ transform: CSS.Transform.toString(transform), transition }}
    >
      <div className="editor-fila-cabecera">
        <button
          type="button" ref={setActivatorNodeRef} className="editor-manija" {...attributes} {...listeners}
          aria-label={`Mover la fila ${bloque.titulo || 'sin nombre'}`}
        >⠿</button>
        <input
          type="text" value={bloque.titulo} maxLength={40} placeholder="Nombre de la fila"
          aria-label="Nombre de la fila" onChange={(e) => alRenombrar(e.target.value)}
        />
        <button type="button" className="editor-borrar" onClick={alBorrar}>Borrar fila</button>
      </div>
      <SortableContext items={bloque.ids.map(T)} strategy={rectSortingStrategy}>
        <div className="home-teclas editor-teclas">
          {bloque.ids.map((id) => <TeclaArrastrable key={id} id={id} item={porId(id)} alOcultar={() => alOcultar(id)} />)}
          {bloque.ids.length === 0 && <span className="editor-vacia">Fila vacía: arrastrá botones hasta acá (no se muestra en el inicio hasta que tenga alguno).</span>}
        </div>
      </SortableContext>
    </section>
  );
};

const EditorInicio = ({ catalogo, inicial, alGuardar, alCancelar, alRestaurar }) => {
  const [d, setD] = useState(() => normalizar(inicial, catalogo));
  const [widgets, setWidgets] = useState(() => normalizarWidgets(inicial?.widgets));
  const [agarrado, setAgarrado] = useState(null);
  const [estado, setEstado] = useState(null); // null | 'guardando' | 'error'
  const [confirmando, setConfirmando] = useState(false);
  const previo = useRef(null);
  const porId = (id) => catalogo.find((it) => idDe(it) === id);
  const clavesFilas = d.bloques.map((b) => b.clave);

  const sensores = useSensors(
    useSensor(MouseSensor, { activationConstraint: { distance: 6 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 180, tolerance: 8 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  // Para un botón: lo que esté bajo el dedo; para una fila: la fila más cercana.
  const colision = (args) => {
    if (esTecla(args.active.id)) {
      const bajoElPuntero = pointerWithin(args);
      return bajoElPuntero.length ? bajoElPuntero : closestCenter(args);
    }
    return closestCenter({ ...args, droppableContainers: args.droppableContainers.filter((c) => clavesFilas.includes(sin(c.id))) });
  };

  const destinoDe = (over) => {
    if (!over) return null;
    return esTecla(over.id) ? dondeEsta(d, sin(over.id)) : sin(over.id);
  };

  const alEmpezar = ({ active }) => { previo.current = d; setAgarrado(String(active.id)); };
  const alPasarPor = ({ active, over }) => {
    if (!over || !esTecla(active.id)) return;
    const id = sin(active.id);
    const desde = dondeEsta(d, id);
    const hacia = destinoDe(over);
    if (!hacia || desde === hacia) return;
    const lista = hacia === 'ocultos' ? d.ocultos : d.bloques.find((b) => b.clave === hacia)?.ids;
    if (!lista) return;
    let indice = lista.length;
    if (esTecla(over.id)) {
      const i = lista.indexOf(sin(over.id));
      const abajo = active.rect.current.translated && active.rect.current.translated.left > over.rect.left;
      indice = i + (abajo ? 1 : 0);
    }
    setD((actual) => moverTecla(actual, id, hacia, indice));
  };
  const alSoltar = ({ active, over }) => {
    setAgarrado(null);
    if (!over) return;
    if (esTecla(active.id)) {
      const id = sin(active.id);
      const sitio = dondeEsta(d, id);
      if (esTecla(over.id) && sitio === dondeEsta(d, sin(over.id)) && over.id !== active.id) {
        const lista = sitio === 'ocultos' ? d.ocultos : d.bloques.find((b) => b.clave === sitio).ids;
        const nueva = arrayMove(lista, lista.indexOf(id), lista.indexOf(sin(over.id)));
        setD((a) => (sitio === 'ocultos'
          ? { ...a, ocultos: nueva }
          : { ...a, bloques: a.bloques.map((b) => (b.clave === sitio ? { ...b, ids: nueva } : b)) }));
      }
    } else if (active.id !== over.id && clavesFilas.includes(sin(over.id))) {
      setD((a) => {
        const de = a.bloques.findIndex((b) => b.clave === sin(active.id));
        const a2 = a.bloques.findIndex((b) => b.clave === sin(over.id));
        return { ...a, bloques: arrayMove(a.bloques, de, a2) };
      });
    }
  };
  const alCancelarArrastre = () => { setAgarrado(null); if (previo.current) setD(previo.current); };

  const guardar = async () => {
    setEstado('guardando');
    try { await alGuardar({ ...d, widgets }); } catch { setEstado('error'); }
  };
  const restaurar = async () => {
    setEstado('guardando');
    try { await alRestaurar(); } catch { setEstado('error'); }
  };
  const nuevaClave = () => `fila-${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;

  const nombre = (id) => porId(sin(id))?.label ?? 'fila';
  const anuncios = {
    onDragStart: ({ active }) => (esTecla(active.id) ? `Agarraste ${nombre(active.id)}.` : 'Agarraste una fila.'),
    onDragOver: ({ over }) => (over ? 'Podés soltarlo acá.' : undefined),
    onDragEnd: ({ active, over }) => (over ? `Soltaste ${esTecla(active.id) ? nombre(active.id) : 'la fila'}.` : 'Lo soltaste fuera de lugar, quedó como estaba.'),
    onDragCancel: () => 'Cancelaste el movimiento.',
  };
  const instrucciones = 'Para mover, apretá Espacio, usá las flechas para elegir el lugar y apretá Espacio de nuevo para soltar. Escape cancela.';

  return (
    <div className="editor-inicio">
      <div className="editor-barra">
        <h2>Editar inicio</h2>
        <p>Arrastrá los botones para cambiarlos de lugar o de fila. Arrastrá el ⠿ de una fila para subirla o bajarla. En el celular, mantené apretado un botón un instante y arrastralo.</p>
        <div className="editor-barra-botones">
          <button type="button" className="editor-primario" onClick={guardar} disabled={estado === 'guardando'}>
            {estado === 'guardando' ? 'Guardando…' : 'Guardar'}
          </button>
          <button type="button" onClick={alCancelar} disabled={estado === 'guardando'}>Cancelar</button>
          <button type="button" onClick={() => setD((a) => agregarBloque(a, nuevaClave()))}>+ Agregar fila</button>
          {!confirmando ? (
            <button type="button" onClick={() => setConfirmando(true)}>Volver a lo original</button>
          ) : (
            <span role="alert" className="editor-confirmar">
              ¿Borrar tus cambios y dejar el inicio como venía?
              <button type="button" className="editor-peligro" onClick={restaurar}>Sí, volver</button>
              <button type="button" onClick={() => setConfirmando(false)}>No</button>
            </span>
          )}
        </div>
        {estado === 'error' && <p role="alert" className="editor-error">No se pudo guardar. Revisá la conexión y probá de nuevo.</p>}
      </div>

      <EditorWidgets widgets={widgets} alCambiar={setWidgets} />

      <DndContext
        sensors={sensores} collisionDetection={colision}
        onDragStart={alEmpezar} onDragOver={alPasarPor} onDragEnd={alSoltar} onDragCancel={alCancelarArrastre}
        accessibility={{ announcements: anuncios, screenReaderInstructions: { draggable: instrucciones }, restoreFocus: true }}
      >
        <SortableContext items={clavesFilas.map(F)} strategy={verticalListSortingStrategy}>
          <div className="editor-filas">
            {d.bloques.map((b) => (
              <FilaArrastrable
                key={b.clave} bloque={b} porId={porId}
                alRenombrar={(t) => setD((a) => renombrarBloque(a, b.clave, t))}
                alBorrar={() => setD((a) => borrarBloque(a, b.clave))}
                alOcultar={(id) => setD((a) => ocultar(a, id))}
              />
            ))}
          </div>
        </SortableContext>
        <Bandeja ids={d.ocultos} porId={porId} />
        <DragOverlay>
          {agarrado && esTecla(agarrado) && (
            <div className="editor-tecla editor-tecla-flotante">
              <Tecla Icon={porId(sin(agarrado)).Icon} label={porId(sin(agarrado)).label} candado={CON_CANDADO.includes(porId(sin(agarrado)).path)} soloVista />
            </div>
          )}
          {agarrado && !esTecla(agarrado) && (
            <div className="editor-fila-flotante">{d.bloques.find((b) => b.clave === sin(agarrado))?.titulo || 'Fila'}</div>
          )}
        </DragOverlay>
      </DndContext>
    </div>
  );
};

export default EditorInicio;
