// Los widgets de un lado del Inicio. Cada uno pide sus datos recién cuando se muestra.
import WidgetClima from './WidgetClima';
import WidgetNoticias from './WidgetNoticias';
import './widgets.css';

const COMPONENTES = { clima: WidgetClima, noticias: WidgetNoticias };

const Widgets = ({ ids }) => ids.map((id) => { const W = COMPONENTES[id]; return W ? <W key={id} /> : null; });
export default Widgets;
