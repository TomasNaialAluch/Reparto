import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, initializeFirebase } from '../firebase/config';
import { estadoDelRegistro, idDeSesion, registrarAparato, seguirSesion } from '../acciones/aparato';

export const FirebaseContext = createContext();

export const useFirebase = () => {
  const context = useContext(FirebaseContext);
  if (!context) {
    throw new Error('useFirebase debe ser usado dentro de FirebaseProvider');
  }
  return context;
};

/** Lo que puede hacer la persona. Sin proveedor (en pruebas) devuelve "todavía no se sabe" y no se oculta nada. */
const SIN_REVISAR = { esGerente: false, permisos: [], nombre: '', listo: false };

/** ¿Tiene este permiso? El gerente tiene todos. Si no se pudo revisar (sin conexión), sí: la base decide igual. */
export const usePuede = () => {
  const { listo, esGerente, permisos } = useAcceso();
  return (permiso) => !listo || esGerente || permisos.includes(permiso);
};

export const useAcceso = () => useContext(FirebaseContext)?.acceso || SIN_REVISAR;

/** `app`: 'reparto' o 'trinidad'. Va en el aviso de aparato nuevo. */
export const FirebaseProvider = ({ children, app = 'reparto' }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [firebaseInitialized, setFirebaseInitialized] = useState(false);
  const [error, setError] = useState(null);
  // true si la cuenta entró bien a Google pero no está en la lista del equipo (la base le dice que no).
  const [sinAcceso, setSinAcceso] = useState(false);
  // true si un gerente cerró esta sesión desde "Equipo y accesos".
  const [sesionCerrada, setSesionCerrada] = useState(false);
  // Qué puede hacer la persona (lo dicen las reglas de la base, no la página).
  const [acceso, setAcceso] = useState(SIN_REVISAR);
  // Mientras no se sabe quién es, no se monta ninguna pantalla: el inicio completo le pediría a la base cosas que al
  // operario o al chofer les niega, y con varios rechazos juntos la librería de Firestore se cae.
  const [revisandoAcceso, setRevisandoAcceso] = useState(false);

  useEffect(() => {
    let unsubscribe;
    let dejarDeSeguir = () => {};

    const initFirebaseApp = async () => {
      try {
        if (process.env.NODE_ENV !== 'production') console.log('🚀 Inicializando Firebase Provider...');
        setError(null);
        
        // Inicializar Firebase
        const success = await initializeFirebase();
        
        if (success) {
          if (process.env.NODE_ENV !== 'production') console.log('✅ Firebase inicializado correctamente en Provider');
          setFirebaseInitialized(true);
          
          // Configurar listener de autenticación
          unsubscribe = onAuthStateChanged(auth, (user) => {
            dejarDeSeguir();
            dejarDeSeguir = () => {};
            if (user && user.isAnonymous) {
              // Sesiones anónimas que quedaron de antes: ya no se aceptan.
              signOut(auth).catch(() => {});
              setSinAcceso(false);
              setUser(null);
            } else if (user) {
              if (process.env.NODE_ENV !== 'production') console.log('✅ Usuario autenticado en Provider:', user.displayName || user.email);
              setSinAcceso(false);
              setAcceso(SIN_REVISAR); // si cambió de cuenta, los permisos de la anterior no valen
              setRevisandoAcceso(true);
              setUser(user);
              const sigue = () => auth.currentUser?.uid === user.uid;
              // El servidor tiene que anotar este ingreso (y avisar si el aparato es nuevo): hasta entonces la base no contesta.
              const cerrar = () => { if (sigue()) { setSesionCerrada(true); signOut(auth).catch(() => {}); } };
              let anotado = null;
              const anotar = (sesion) => { anotado = registrarAparato(sesion, app).then((r) => { if (r === 'cerrada') cerrar(); return r; }); return anotado; };
              const probar = () => getDoc(doc(db, 'acceso', 'prueba'));
              const entrar = async () => {
                const sesion = await idDeSesion(user).catch(() => null); // sin conexión puede no saberse
                if (!sesion || !sigue()) return probar();
                const { hecho, viejo } = estadoDelRegistro(sesion);
                const abierta = new Promise((alAbrir) => { dejarDeSeguir = seguirSesion(sesion, { alAbrir, alCerrar: cerrar }); });
                if (!hecho) await Promise.race([anotar(sesion), abierta]);
                else if (viejo) anotar(sesion);
                try { return await probar(); } catch (e) {
                  if (e?.code !== 'permission-denied') throw e;
                  // Puede faltar anotar el ingreso, o haber fallado la primera vez.
                  const r = await ((anotado && (await anotado) !== 'fallo') ? anotado : anotar(sesion));
                  if (r === 'fallo') throw Object.assign(new Error('No contestó el servidor'), { code: 'unavailable' });
                  return probar();
                }
              };
              // Una lectura de prueba: si la base la rechaza, esta cuenta no es del equipo.
              entrar()
                .then(async () => {
                  const ficha = await getDoc(doc(db, 'equipo', (user.email || '').toLowerCase())).then((d) => (d.exists() ? d.data() : null), () => null);
                  // Se le pregunta a la base solo si puede ser gerente: cada rechazo de más arriesga que la librería de Firestore se caiga.
                  const puedeSer = !ficha || ficha.permisos?.includes('gerente') || user.providerData.some((p) => p.providerId === 'google.com');
                  const esGerente = puedeSer && await getDoc(doc(db, 'acceso', 'gerente')).then(() => true, () => false);
                  if (sigue()) setSesionCerrada(false);
                  if (sigue()) setAcceso({ esGerente, permisos: ficha?.permisos || [], nombre: ficha?.nombre || user.displayName || '', listo: true });
                })
                .catch((e) => {
                  if (e?.code === 'permission-denied' && sigue()) setSinAcceso(true);
                })
                // Sin conexión no se puede revisar: se sigue como siempre, y la base igual cuida cada dato.
                .finally(() => { if (sigue()) setRevisandoAcceso(false); });
            } else {
              if (process.env.NODE_ENV !== 'production') console.log('❌ Usuario no autenticado en Provider');
              setUser(null);
            }
            setLoading(false);
          });
        } else {
          if (process.env.NODE_ENV !== 'production') console.error('❌ Error al inicializar Firebase en Provider');
          setError('Error al inicializar Firebase');
          setLoading(false);
        }
      } catch (error) {
        if (process.env.NODE_ENV !== 'production') console.error('❌ Error en Firebase Provider:', error);
        setError(error.message);
        setLoading(false);
      }
    };

    initFirebaseApp();

    // Cleanup
    return () => {
      dejarDeSeguir();
      if (unsubscribe) {
        if (process.env.NODE_ENV !== 'production') console.log('🛑 Desconectando listener de autenticación');
        unsubscribe();
      }
    };
  }, [app]);

  const value = {
    user,
    loading,
    firebaseInitialized,
    error,
    sinAcceso,
    acceso,
    revisandoAcceso,
    sesionCerrada,
    auth
  };

  return (
    <FirebaseContext.Provider value={value}>
      {children}
    </FirebaseContext.Provider>
  );
};
