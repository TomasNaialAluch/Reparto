import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconSparkles } from '../components/gestionSemanal/icons';
import { NAV_ITEMS } from '../config/navItems';
import EncabezadoZona from '../components/marca/EncabezadoZona';
import PanelAvisos from '../components/avisos/PanelAvisos';
import MisAccesos from '../components/home/MisAccesos';
import { agruparHome, idDe, CON_CANDADO } from '../config/homeSecciones';
import Tecla from '../components/home/Tecla';
import EditorInicio from '../components/home/EditorInicio';
import Widgets from '../components/home/widgets';
import { normalizarWidgets } from '../config/widgetsHome';
import { useDisenoHome } from '../components/home/useDisenoHome';
import '../components/home/home.css';
import { useAcceso } from '../contexts/FirebaseContext';
import { puedeVerRuta } from '../utils/permisosRutas';

// Cada opción es una tecla grande, azul noche con filo dorado: el ícono arriba y el nombre abajo.
// Si la opción tiene un submenú, la tecla lo abre en un panel debajo del bloque.
// Home AI no está en el menú de arriba, pero en el Inicio es un botón más y se puede mover.
const HOME_AI = { path: '/home-ai', key: 'home-ai', label: 'Home AI', Icon: IconSparkles };
const CATALOGO = [...NAV_ITEMS, HOME_AI];

const Seccion = ({ grupo }) => {
  const [abierta, setAbierta] = useState(null);
  const conSubmenu = grupo.items.find((it) => idDe(it) === abierta);
  return (
    <section className="home-seccion" aria-labelledby={`home-sec-${grupo.clave}`}>
      <h2 id={`home-sec-${grupo.clave}`} className="home-seccion-titulo">{grupo.titulo}</h2>
      <div className="home-teclas">
        {grupo.items.map((item) => item.submenu ? (
          <Tecla key={idDe(item)} Icon={item.Icon} label={item.label}
            abierta={abierta === idDe(item)} controla={`home-sub-${grupo.clave}`}
            onClick={() => setAbierta(abierta === idDe(item) ? null : idDe(item))} />
        ) : (
          <Tecla key={idDe(item)} Icon={item.Icon} label={item.label} to={item.path} candado={CON_CANDADO.includes(item.path)} />
        ))}
      </div>
      <div id={`home-sub-${grupo.clave}`} className="home-submenu" hidden={!conSubmenu}>
        {conSubmenu && (
          <>
            <div className="home-submenu-titulo">{conSubmenu.label}</div>
            {conSubmenu.path && <Link to={conSubmenu.path}>Abrir {conSubmenu.label}</Link>}
            {conSubmenu.submenu.map((sub) => <Link key={sub.path} to={sub.path}>{sub.label}</Link>)}
          </>
        )}
      </div>
    </section>
  );
};

// Celular: una columna, teclas de a tres, y los widgets al final. Compu: avisos y widgets a la izquierda, teclas
// en el medio y los otros widgets a la derecha, así se ve todo junto sin recorrer la pantalla.
// Quien entró con Google puede editar las filas; el diseño se guarda igual para todos.
export const HomeVista = ({ guardado = null, esAdmin = false, guardar, restaurar, editandoInicial = false }) => {
  const [editando, setEditando] = useState(editandoInicial);
  const [aviso, setAviso] = useState(false);
  const acceso = useAcceso();
  const grupos = agruparHome(CATALOGO, guardado);
  const widgets = normalizarWidgets(guardado?.widgets);
  const conDerecha = widgets.derecha.length > 0;
  const cerrarDespues = (fn) => async (...a) => { await fn(...a); setEditando(false); };
  return (
    <div className="rd home-fondo">
      <EncabezadoZona titulo="Mi Reparto" subtitulo="¿Qué necesitás hacer hoy?" textoBuscador={editando ? undefined : 'Buscar qué hacer'} />

      <main className={`home-contenido${conDerecha && !editando ? ' home-contenido-ancho' : ''}`}>
        {!editando && (
          <div className="home-editar-fila">
            <button type="button" className="home-editar" onClick={() => (esAdmin ? setEditando(true) : setAviso(true))}>
              <span aria-hidden="true">✎ </span>Editar inicio
            </button>
            {aviso && !esAdmin && (
              <p role="alert" className="home-editar-aviso">
                Para editar el inicio tenés que entrar con tu cuenta de Google (la de quien administra). Ahora estás como invitado.
              </p>
            )}
          </div>
        )}

        {editando ? (
          <EditorInicio
            catalogo={CATALOGO}
            inicial={guardado}
            alGuardar={cerrarDespues(guardar)}
            alRestaurar={cerrarDespues(restaurar)}
            alCancelar={() => setEditando(false)}
          />
        ) : (
          <div className={`home-cuerpo${conDerecha ? ' home-con-derecha' : ''}`}>
            <div className="home-izquierda">
              <div className="home-avisos"><PanelAvisos /></div>
              <div className="home-widgets-izquierda"><Widgets ids={widgets.izquierda} /></div>
            </div>
            <div className="home-accesos"><MisAccesos /></div>
            <div className="home-secciones">
              {grupos
                .map((g) => ({ ...g, items: g.items.filter((it) => !acceso.listo || !it.path || puedeVerRuta(it.path, acceso)) }))
                .filter((g) => g.items.length)
                .map((g) => <Seccion key={g.clave} grupo={g} />)}
            </div>
            {conDerecha && <div className="home-widgets-derecha"><Widgets ids={widgets.derecha} /></div>}
          </div>
        )}
      </main>
    </div>
  );
};

const Home = () => <HomeVista {...useDisenoHome()} />;

export default Home;
