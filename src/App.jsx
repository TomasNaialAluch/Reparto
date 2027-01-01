import React, { Fragment } from 'react';
import { BrowserRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import 'bootstrap/dist/css/bootstrap.min.css';

// Components
import EncabezadoZona from './components/marca/EncabezadoZona';
import './styles-rediseno.css';
import NavbarAI from './components/NavbarAI';
import Login from './components/Login';
import { signOut } from 'firebase/auth';
import PuertaPermisos from './components/PuertaPermisos';
import FabAsistente from './components/asistente/FabAsistente';
import { FloatingNavbar } from './components/floatingNavbar';
import BuscadorAcciones from './components/buscador/BuscadorAcciones';

import { AvisosProvider } from './contexts/AvisosProvider';
import { DecisionesProvider } from './contexts/DecisionesProvider';
import VentanaDecision from './components/decisiones/VentanaDecision';
import AlertaAviso from './components/avisos/AlertaAviso';

// Pages
import Home from './pages/Home';
import HomeAI from './pages/HomeAI';
import MiReparto from './pages/MiReparto';
import SaldoClientes from './pages/SaldoClientes';
import Transferencias from './pages/Transferencias';
import Asistente from './pages/Asistente';
import EnLaTrinidad from './pages/EnLaTrinidad';
import GestionSemanal from './pages/GestionSemanal';
import Balance from './pages/Balance';
import Ganancias from './pages/Ganancias';
import Contador from './pages/Contador';
import ListaPrecios from './pages/ListaPrecios';
import PreciosClientes from './pages/PreciosClientes';
import DolarHoy from './pages/DolarHoy';
import GestionDeudas from './pages/GestionDeudas';
import LibroCheques from './pages/LibroCheques';
import Facturacion from './pages/Facturacion';
import TablasPrecios from './pages/TablasPrecios';
import Contactos from './pages/Contactos';
import Equipo from './pages/Equipo';
import CuentasClientes from './pages/CuentasClientes';
import Hoy from './pages/Hoy';
import Pedidos from './pages/Pedidos';
import ZonasReparto from './pages/ZonasReparto';
import Bot from './pages/Bot';
import Entregas from './pages/Entregas';
import { AvisosContext } from './contexts/avisosContext';
import { inicioPara, puedeVerRuta } from './utils/permisosRutas';
import { ES_PRUEBA } from './firebase/config';
import Monitor from './pages/Monitor';
import PantallaControl from './pages/PantallaControl';

// Firebase Provider
import { FirebaseProvider, useFirebase } from './contexts/FirebaseContext';
import { PagosProveedoresProvider } from './contexts/PagosProveedoresContext';

// Espacio libre abajo para que el contenido no quede tapado por la FloatingNavbar
// (que es fixed + bottom). Ver src/components/floatingNavbar/.
const PAGE_BOTTOM_PADDING = '96px';

// Quien no atiende al bot: no le suenan sus avisos ni baja esos pedidos.
const SIN_AVISOS = { avisos: [], docs: [], loading: false, error: null, marcarVisto: () => {}, alertas: [], cerrarAlertas: () => {} };
const SinAvisos = ({ children }) => <AvisosContext.Provider value={SIN_AVISOS}>{children}</AvisosContext.Provider>;
// Oculta lo de la barra, avisos y ventanas cuando se muestra el monitor del negocio.
const SoloFueraDePantalla = ({ children }) => (/^\/pantalla\/?$/.test(useLocation().pathname) ? null : children);

// Componente interno que usa el contexto
const AppContent = () => {
  const { user, loading, error, sinAcceso, auth, acceso, revisandoAcceso } = useFirebase();
  const inicio = acceso?.listo ? inicioPara(acceso) : null; // el operario y el chofer caen directo en lo suyo

  // El monitor del negocio lee solo lo que muestra: ni avisos ni la semana.
  const esMonitor = /^\/pantalla\/?$/.test(window.location.pathname);
  // Los avisos del bot llevan a Pedidos: a quien no la puede abrir no le suenan.
  const Avisos = esMonitor || (acceso?.listo && !puedeVerRuta('/pedidos', acceso)) ? SinAvisos : AvisosProvider;
  // El asistente es para quien tiene algún permiso. Lo que ve y hace cada uno lo decide el servidor (functions/src/asistente.js).
  const conAsistente = acceso?.listo && (acceso.esGerente || acceso.permisos.length > 0);
  // La semana de proveedores la lee solo un gerente (Saldo Proveedores): a los demás la base se la niega.
  const PagosProveedores = !esMonitor && (!acceso?.listo || acceso.esGerente) ? PagosProveedoresProvider : Fragment;

  // Mostrar loading mientras se verifica la autenticación
  if (loading || (user && revisandoAcceso)) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
        <div className="text-center">
          <div className="spinner-border text-primary mb-3" role="status">
            <span className="visually-hidden">Cargando...</span>
          </div>
          <p>Cargando aplicación...</p>
        </div>
      </div>
    );
  }

  // Si hay error, mostrarlo
  if (error) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
        <div className="card p-4 text-center">
          <div className="text-danger mb-3">
            <i className="fas fa-exclamation-triangle fa-3x"></i>
          </div>
          <h4>Error de Conexión</h4>
          <p className="text-muted">{error}</p>
          <button
            className="btn btn-primary"
            onClick={() => window.location.reload()}
          >
            Reintentar
          </button>
        </div>
      </div>
    );
  }

  // Cuenta de Google que no está en la lista del equipo
  if (user && sinAcceso) {
    return (
      <div className="d-flex justify-content-center align-items-center" style={{ minHeight: '100vh', backgroundColor: '#FAFBFF' }}>
        <div className="card p-4 text-center" style={{ maxWidth: 400 }}>
          <h4>Esta cuenta no tiene acceso</h4>
          <p className="text-muted">
            {user.email} no está autorizada para entrar a Mi Reparto. Pedile a un gerente que la habilite, o ingresá con otra cuenta.
          </p>
          <button className="btn btn-primary" onClick={() => signOut(auth)}>Salir y probar con otra cuenta</button>
        </div>
      </div>
    );
  }

  // Si no está autenticado, mostrar login
  if (!user) {
    return <Login />;
  }

  // Si está autenticado, mostrar la aplicación
  return (
    <PagosProveedores>
      <Avisos>
      <DecisionesProvider>
      <Router>
        <div className="App">
          <PuertaPermisos>
          <Routes>
            <Route path="/" element={inicio ? <Navigate to={inicio} replace /> : <Home />} />
            <Route path="/home-clasico" element={<Home />} />
            <Route path="/home-ai" element={<HomeAI />} />
            <Route path="/hoy" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <Hoy />
              </div>
            } />
            <Route path="/pedidos" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <Pedidos />
              </div>
            } />
            <Route path="/zonas" element={
              <div style={{ backgroundColor: '#e9edf1', minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <ZonasReparto />
              </div>
            } />
            {/* Se mudaron a la página de La Trinidad: queda el aviso con el enlace */}
            <Route path="/operario" element={<EnLaTrinidad />} />
            <Route path="/chofer" element={<EnLaTrinidad />} />
            <Route path="/entregas" element={<Entregas />} />
            <Route path="/pedidos/zonas" element={<Navigate to="/zonas" replace />} />
            <Route path="/bot" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <Bot />
              </div>
            } />
            <Route path="/mi-reparto" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <MiReparto />
              </div>
            } />
            <Route path="/reparto" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <MiReparto />
              </div>
            } />
            {/* Ruta anterior: se mantiene redirigiendo para no romper marcadores ni enlaces guardados */}
            <Route path="/saldo-clientes" element={<Navigate to="/saldo-proveedores" replace />} />
            <Route path="/saldo-proveedores" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <EncabezadoZona titulo="SALDO PROVEEDORES" />
                <SaldoClientes />
              </div>
            } />
          <Route path="/dolar" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="DÓLAR HOY" />
              <DolarHoy />
            </div>
          } />
          <Route path="/transferencias" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="TRANSFERENCIAS" />
              <Transferencias />
            </div>
          } />
          <Route path="/asistente" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="ASISTENTE" />
              <Asistente />
            </div>
          } />
          <Route path="/gestion-semanal" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="GESTIÓN SEMANAL" />
              <GestionSemanal />
            </div>
          } />
          <Route path="/ganancias" element={
            <div style={{ backgroundColor: '#f5f7f9', minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <Navbar />
              <Ganancias />
            </div>
          } />
          <Route path="/balance" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="BALANCE" />
              <Balance />
            </div>
          } />
          <Route path="/contador" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="CONTADOR" />
              <Contador />
            </div>
          } />
          <Route path="/lista-precios" element={
            <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
              <EncabezadoZona titulo="LISTA DE PRECIOS" />
              <ListaPrecios />
            </div>
          } />
          <Route path="/precios-clientes" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <EncabezadoZona titulo="PRECIOS DE CLIENTES" />
                <PreciosClientes />
              </div>
            } />
          <Route path="/gestion-deudas" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <EncabezadoZona titulo="GESTIÓN DE DEUDAS" />
                <GestionDeudas />
              </div>
            } />
          <Route path="/libro-cheques" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <EncabezadoZona titulo="LIBRO DE CHEQUES" />
                <LibroCheques />
              </div>
            } />
          <Route path="/facturacion" element={
              <div style={{ backgroundColor: '#e9edf1', minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <Facturacion />
              </div>
            } />
          <Route path="/equipo" element={<Equipo />} />
          <Route path="/celu" element={<EnLaTrinidad />} />
          <Route path="/cuentas-clientes" element={<CuentasClientes />} />
          <Route path="/pantalla" element={<Monitor />} />
          <Route path="/pantalla-control" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <PantallaControl />
              </div>
            } />
          <Route path="/contactos" element={
              <div style={{ backgroundColor: '#e9edf1', minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <Contactos />
              </div>
            } />
          <Route path="/tablas-precios" element={
              <div className="rd" style={{ minHeight: '100vh', paddingBottom: PAGE_BOTTOM_PADDING }}>
                <EncabezadoZona titulo="TABLAS DE PRECIOS" />
                <TablasPrecios />
              </div>
            } />
        </Routes>
          </PuertaPermisos>
        {/* El monitor va limpio: sin barra, avisos ni ventanas de decisión */}
        <SoloFueraDePantalla>
        {ES_PRUEBA && <div className="cinta-prueba" role="note">Prueba: datos de mentira</div>}
        {/* Corriendo en esta compu pero contra la base de verdad: que se vea, para no confundirla con la de prueba */}
        {!ES_PRUEBA && import.meta.env.DEV && <div className="cinta-prueba cinta-real" role="note">Base real: lo que cargues queda</div>}
        <FloatingNavbar />
        <BuscadorAcciones />
        {/* Usa la función chatAsistente: se publican las funciones primero y después la página */}
        {conAsistente && <FabAsistente />}
        <AlertaAviso />
        <VentanaDecision />
        </SoloFueraDePantalla>
        </div>
      </Router>
      </DecisionesProvider>
      </Avisos>
    </PagosProveedores>
  );
};

// El FAB de Boca (pelota + arco) se sacó a pedido: el código queda en components/fab por si vuelve.

// Componente principal que envuelve todo con el provider
function App() {
  return (
    <FirebaseProvider>
      <AppContent />
    </FirebaseProvider>
  );
}

export default App;
