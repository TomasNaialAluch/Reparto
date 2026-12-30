import React, { createContext, useContext, useState, useEffect } from 'react';
import { onAuthStateChanged, signOut } from 'firebase/auth';
import { doc, getDoc } from 'firebase/firestore';
import { auth, db, initializeFirebase } from '../firebase/config';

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

export const FirebaseProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  const [firebaseInitialized, setFirebaseInitialized] = useState(false);
  const [error, setError] = useState(null);
  // true si la cuenta entró bien a Google pero no está en la lista del equipo (la base le dice que no).
  const [sinAcceso, setSinAcceso] = useState(false);
  // Qué puede hacer la persona (lo dicen las reglas de la base, no la página).
  const [acceso, setAcceso] = useState(SIN_REVISAR);
  // Mientras no se sabe quién es, no se monta ninguna pantalla: el inicio completo le pediría a la base cosas que al
  // operario o al chofer les niega, y con varios rechazos juntos la librería de Firestore se cae.
  const [revisandoAcceso, setRevisandoAcceso] = useState(false);

  useEffect(() => {
    let unsubscribe;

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
              // Una lectura de prueba: si la base la rechaza, esta cuenta no es del equipo.
              getDoc(doc(db, 'acceso', 'prueba'))
                .then(async () => {
                  const [esGerente, ficha] = await Promise.all([
                    getDoc(doc(db, 'acceso', 'gerente')).then(() => true, () => false),
                    getDoc(doc(db, 'equipo', (user.email || '').toLowerCase())).then((d) => (d.exists() ? d.data() : null), () => null),
                  ]);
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
      if (unsubscribe) {
        if (process.env.NODE_ENV !== 'production') console.log('🛑 Desconectando listener de autenticación');
        unsubscribe();
      }
    };
  }, []);

  const value = {
    user,
    loading,
    firebaseInitialized,
    error,
    sinAcceso,
    acceso,
    revisandoAcceso,
    auth
  };

  return (
    <FirebaseContext.Provider value={value}>
      {children}
    </FirebaseContext.Provider>
  );
};
