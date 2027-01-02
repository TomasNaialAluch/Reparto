// En "Editar inicio": de qué lado va cada widget, o si no se muestra.
import { LADOS, WIDGETS, ladoDe, ponerWidget, subirWidget } from '../../config/widgetsHome';

const EditorWidgets = ({ widgets, alCambiar }) => (
  <section className="editor-bandeja editor-widgets" aria-label="Widgets">
    <h3>Widgets</h3>
    <p>Elegí de qué lado del inicio va cada uno, o si no querés verlo.</p>
    {LADOS.flatMap(({ clave }) => widgets[clave].map((id, i) => {
      const { nombre } = WIDGETS.find((w) => w.id === id);
      return (
        <div key={id} className="editor-widget" role="group" aria-label={nombre}>
          <strong>{nombre}</strong>
          {LADOS.map((l) => (
            <button key={l.clave} type="button" aria-pressed={ladoDe(widgets, id) === l.clave} onClick={() => alCambiar(ponerWidget(widgets, id, l.clave))}>{l.nombre}</button>
          ))}
          {clave !== 'ocultos' && i > 0 && <button type="button" onClick={() => alCambiar(subirWidget(widgets, id))}>Subir</button>}
        </div>
      );
    }))}
  </section>
);
export default EditorWidgets;
