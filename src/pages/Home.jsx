import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { IconSparkles } from '../components/gestionSemanal/icons';
import { NAV_ITEMS } from '../config/navItems';
import BotonBuscador from '../components/buscador/BotonBuscador';
import PanelAvisos from '../components/avisos/PanelAvisos';
import MisAccesos from '../components/home/MisAccesos';
import { agruparHome, idDe, CON_CANDADO } from '../config/homeSecciones';
import Tecla from '../components/home/Tecla';
import EditorInicio from '../components/home/EditorInicio';
import { useDisenoHome } from '../components/home/useDisenoHome';
import '../components/home/home.css';
import { useAcceso } from '../contexts/FirebaseContext';
import { puedeVerRuta } from '../utils/permisosRutas';

// Cada opción es una tecla grande, de goma: el ícono arriba y el nombre abajo.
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

// Celular: una columna, teclas de a tres. Compu: los avisos quedan a la izquierda y las teclas
// a la derecha, así se ve todo junto sin recorrer la pantalla.
// Quien entró con Google puede editar las filas; el diseño se guarda igual para todos.
export const HomeVista = ({ guardado = null, esAdmin = false, guardar, restaurar, editandoInicial = false }) => {
  const [editando, setEditando] = useState(editandoInicial);
  const [aviso, setAviso] = useState(false);
  const acceso = useAcceso();
  const grupos = agruparHome(CATALOGO, guardado);
  const cerrarDespues = (fn) => async (...a) => { await fn(...a); setEditando(false); };
  return (
    <div className="home-fondo" style={{
      fontFamily: "'Montserrat', sans-serif",
      backgroundImage: 'url(/fondo.jpg)',
      backgroundSize: 'cover',
      backgroundPosition: 'center',
      backgroundRepeat: 'no-repeat',
      minHeight: '100vh',
      margin: 0,
      display: 'flex',
      flexDirection: 'column',
      justifyContent: 'center',
      alignItems: 'center',
      position: 'relative',
      padding: '40px 20px 96px',
    }}>
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(15, 24, 32, 0.58)', backdropFilter: 'blur(1.5px)' }} />

      {!editando && <BotonBuscador className="buscador-en-inicio" texto="Buscar qué hacer" />}

      <main className="home-contenido" style={{ position: 'relative', zIndex: 1, width: '100%' }}>
        <div style={{ textAlign: 'center', marginBottom: '36px' }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: 'rgba(255,255,255,0.75)', textTransform: 'uppercase', letterSpacing: '0.18em', marginBottom: '8px' }}>
            Panel de control
          </div>
          <h1 style={{ fontSize: '2rem', fontWeight: 800, color: 'white', letterSpacing: '-0.02em', lineHeight: 1.1, margin: 0 }}>
            Mi Reparto
          </h1>
          <div style={{ fontSize: '0.8rem', color: 'rgba(255,255,255,0.75)', marginTop: '6px', fontWeight: 400 }}>
            ¿Qué necesitás hacer hoy?
          </div>
          {!editando && (
            <>
              <button type="button" className="home-editar" onClick={() => (esAdmin ? setEditando(true) : setAviso(true))}>
                <span aria-hidden="true">✎ </span>Editar inicio
              </button>
              {aviso && !esAdmin && (
                <p role="alert" className="home-editar-aviso">
                  Para editar el inicio tenés que entrar con tu cuenta de Google (la de quien administra). Ahora estás como invitado.
                </p>
              )}
            </>
          )}
        </div>

        {editando ? (
          <EditorInicio
            catalogo={CATALOGO}
            inicial={guardado}
            alGuardar={cerrarDespues(guardar)}
            alRestaurar={cerrarDespues(restaurar)}
            alCancelar={() => setEditando(false)}
          />
        ) : (
          <div className="home-cuerpo">
            <div className="home-avisos"><PanelAvisos /></div>
            <div className="home-accesos"><MisAccesos /></div>
            <div className="home-secciones">
              {grupos
                .map((g) => ({ ...g, items: g.items.filter((it) => !acceso.listo || !it.path || puedeVerRuta(it.path, acceso)) }))
                .filter((g) => g.items.length)
                .map((g) => <Seccion key={g.clave} grupo={g} />)}
              {acceso.esGerente && <Link className="home-enlace-equipo" to="/equipo" style={{ display: 'block', margin: '16px 4px', fontWeight: 600 }}>Equipo y accesos</Link>}
              {acceso.esGerente && <Link className="home-enlace-equipo" to="/cuentas-clientes" style={{ display: 'block', margin: '16px 4px', fontWeight: 600 }}>Cuentas de clientes</Link>}
            </div>
          </div>
        )}
      </main>
    </div>
  );
};

const Home = () => <HomeVista {...useDisenoHome()} />;

export default Home;
