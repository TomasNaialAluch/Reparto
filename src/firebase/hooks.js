// Firebase Hooks for React
import { useState, useEffect } from 'react';
import { 
  collection, 
  addDoc, 
  getDocs, 
  getDoc,
  doc, 
  setDoc,
  updateDoc, 
  deleteDoc, 
  query, 
  where, 
  orderBy, 
  serverTimestamp,
  onSnapshot 
} from 'firebase/firestore';
import { db } from './config';
import * as acCortes from '../acciones/cortes';
import * as acTablas from '../acciones/tablas';
import * as semana from '../acciones/semana';
import { agregarReparto, eliminarReparto } from '../acciones/miReparto';
import { crearTransferencia, editarTransferencia, eliminarTransferencia } from '../acciones/saldos';
import { getLocalDateString } from '../utils/date';
import { useCortes } from '../hooks/useCortes';
import { normalizarNombre } from '../utils/nombres';

// Hook para operaciones CRUD genéricas
export const useFirestore = (collectionName) => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);


  // Función para generar ID basado en fecha
  const generateDateBasedId = async (date) => {
    // Formatear fecha como DDMMYYYY
    const dateStr = date.replace(/-/g, '');
    const day = dateStr.slice(6, 8);
    const month = dateStr.slice(4, 6);
    const year = dateStr.slice(0, 4);
    const baseId = `${day}${month}${year}`;
    
    // Buscar documentos que empiecen con esta fecha
    const q = query(
      collection(db, collectionName),
      where('__name__', '>=', baseId),
      where('__name__', '<', baseId + 'z'), // 'z' es el último carácter ASCII
      orderBy('__name__', 'desc')
    );
    
    const querySnapshot = await getDocs(q);
    const existingIds = querySnapshot.docs.map(doc => doc.id);
    
    // Encontrar el siguiente número secuencial
    let counter = 1;
    let newId = baseId;
    
    while (existingIds.includes(newId)) {
      newId = baseId + counter;
      counter++;
    }
    
    return newId;
  };

  // Función para agregar documento (usa ID automático por defecto)
  const addDocument = async (data, customId = null) => {
    try {
      
      if (customId) {
        const customRef = doc(db, collectionName, customId);
        await setDoc(customRef, { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
        return customId;
      }

      const ref = await addDoc(collection(db, collectionName), { ...data, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
      return ref.id;
    } catch (error) {
      console.error(`❌ Error al agregar documento a ${collectionName}:`, error);
      setError(error.message);
      throw error;
    }
  };

  // Función para actualizar documento
  const updateDocument = async (docId, data) => {
    try {
      
      // Verificar que el documento existe
      const docRef = doc(db, collectionName, docId);
      const docSnap = await getDoc(docRef);
      
      if (!docSnap.exists()) {
        console.error('❌ updateDocument - El documento no existe:', docId);
        throw new Error(`Documento ${docId} no existe en la colección ${collectionName}`);
      }
      
      await updateDoc(docRef, {
        ...data,
        updatedAt: serverTimestamp()
      });
    } catch (error) {
      console.error('❌ updateDocument - Error:', error);
      setError(error.message);
      throw error;
    }
  };

  // Función para eliminar documento
  const deleteDocument = async (docId) => {
    try {
      await deleteDoc(doc(db, collectionName, docId));
    } catch (error) {
      setError(error.message);
      throw error;
    }
  };


  // Función para obtener documentos con filtro (simplificada)
  const getDocumentsByField = async (field, value) => {
    try {
      // Consulta simple sin orderBy para evitar índices
      const collectionRef = collection(db, collectionName);
      const querySnapshot = await getDocs(collectionRef);
      
      const docs = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (data[field] === value) {
          docs.push({
            id: doc.id,
            ...data
          });
        }
      });
      
      // Ordenar localmente por createdAt si existe
      docs.sort((a, b) => {
        if (a.createdAt && b.createdAt) {
          return b.createdAt.toDate() - a.createdAt.toDate();
        }
        return 0;
      });
      
      return docs;
    } catch (error) {
      setError(error.message);
      throw error;
    }
  };

  // Compatibilidad: buscar por fecha (orden local)
  const getDocumentsByDateId = async (date) => {
    try {
      const collectionRef = collection(db, collectionName);
      const querySnapshot = await getDocs(collectionRef);
      const docs = [];
      querySnapshot.forEach((d) => {
        const data = d.data();
        if (data.date === date) {
          docs.push({ id: d.id, ...data });
        }
      });
      docs.sort((a, b) => (a.createdAt && b.createdAt) ? (b.createdAt.toDate() - a.createdAt.toDate()) : 0);
      return docs;
    } catch (error) {
      setError(error.message);
      throw error;
    }
  };

  return {
    documents,
    loading,
    error,
    addDocument,
    updateDocument,
    deleteDocument,
    getDocumentsByField,
    getDocumentsByDateId,
    generateDateBasedId
  };
};

// Hook para escuchar cambios en tiempo real (sin orderBy para evitar índices)
export const useFirestoreRealtime = (collectionName) => {
  const [documents, setDocuments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  useEffect(() => {
    
    try {
      // Consulta simple sin orderBy para evitar necesidad de índices
      const collectionRef = collection(db, collectionName);
      
      const unsubscribe = onSnapshot(collectionRef, 
        (querySnapshot) => {
          const docs = [];
          querySnapshot.forEach((doc) => {
            docs.push({
              id: doc.id,
              ...doc.data()
            });
          });
          
          // Ordenar localmente por createdAt si existe
          docs.sort((a, b) => {
            if (a.createdAt && b.createdAt) {
              return b.createdAt.toDate() - a.createdAt.toDate();
            }
            return 0;
          });
          
          setDocuments(docs);
          setLoading(false);
          setError(null);
        },
        (error) => {
          console.error(`❌ Error en listener de ${collectionName}:`, error);
          setError(error.message);
          setLoading(false);
        }
      );

      return () => {
        unsubscribe();
      };
    } catch (error) {
      console.error(`❌ Error al configurar listener de ${collectionName}:`, error);
      setError(error.message);
      setLoading(false);
    }
  }, [collectionName]);

  return { documents, loading, error };
};

// Hook específico para repartos (lo que se guarda está en src/acciones/miReparto.js)
export const useRepartos = () => {
  const { documents, loading, error } = useFirestoreRealtime('repartos');
  const { updateDocument } = useFirestore('repartos');
  const todayRepartos = documents.filter((r) => r.date === getLocalDateString());
  return { repartos: documents, todayRepartos, loading, error, addReparto: agregarReparto, deleteReparto: eliminarReparto, updateDocument };
};

// Hook específico para productos de Facturación
export const useProductosFacturacion = () => {
  // Un solo producto para todo el programa: Facturación usa el catálogo de cortes
  // (el mismo de Pedidos, Hoy y Mercadería). Acá solo se le suma el código de facturación.
  const { cortes, loading, crearCorte, renombrarCorte, cambiarCategoria, archivarCorte } = useCortes();
  const buscarExacto = (texto) => {
    const clave = normalizarNombre(texto);
    return cortes.find((c) => c.nombreNormalizado === clave
      || (c.alias || []).some((a) => normalizarNombre(a) === clave)) || null;
  };

  const productos = cortes
    .filter((c) => c.activo !== false)
    .map((c) => ({
      id: c.id, descripcion: c.nombre, codigo: c.codigoFacturacion ?? null,
      categoria: c.categoria || '', alias: c.alias || [],
    }))
    .sort((a, b) => (a.codigo ?? 1e9) - (b.codigo ?? 1e9) || a.descripcion.localeCompare(b.descripcion, 'es'));

  const siguienteCodigo = () => acCortes.siguienteCodigo(cortes);
  const { ponerCodigo } = acCortes;
  const addProducto = (data) => acCortes.agregarProducto(cortes, data);

  const updateProducto = async (id, data) => {
    if (data.descripcion) {
      const r = await renombrarCorte(id, data.descripcion);
      if (!r.ok) throw new Error(r.motivo);
    }
    if (data.categoria !== undefined) await cambiarCategoria(id, data.categoria);
  };

  // Carga en bloque: si el corte ya existe (por nombre o alias) solo se le pone el código; si no, se crea.
  const addProductos = async (descripciones) => {
    let codigo = siguienteCodigo();
    const ids = [];
    for (const descripcion of descripciones) {
      const existente = buscarExacto(descripcion);
      if (existente) {
        if (existente.codigoFacturacion == null) { await ponerCodigo(existente.id, codigo); codigo += 1; }
        ids.push(existente.id);
      } else {
        const { id } = await crearCorte(descripcion);
        await ponerCodigo(id, codigo); codigo += 1;
        ids.push(id);
      }
    }
    return ids;
  };

  const aplicarOrden = (acciones) => acCortes.aplicarOrden(cortes, acciones);

  return {
    productos, loading, error: null, siguienteCodigo, addProducto, addProductos, aplicarOrden,
    updateProducto, deleteProducto: archivarCorte,
  };
};

// Hook específico para transferencias
export const useTransferenciasClientes = () => {
  const { documents, loading, error } = useFirestoreRealtime('TransferenciasClientes');

  return {
    transferencias: documents,
    loading,
    error,
    addTransferencia: crearTransferencia,
    updateTransferencia: editarTransferencia,
    deleteTransferencia: eliminarTransferencia
  };
};

// Hook específico para feedback del asistente
export const useAsistenteFeedback = () => {
  const { documents, loading, error } = useFirestoreRealtime('asistente_feedback');
  const { addDocument, updateDocument, deleteDocument, getDocumentsByField } = useFirestore('asistente_feedback');

  const addFeedback = async (data) => {
    return await addDocument({
      originalMessage: data.originalMessage,
      editedMessage: data.editedMessage,
      feedback: data.feedback,
      destinatario: data.destinatario,
      tono: data.tono,
      contexto: data.contexto,
      userId: 'shared', // Todos los usuarios comparten los datos
      timestamp: new Date().toISOString()
    });
  };

  const getFeedbacksByUser = async (userId = 'shared') => {
    return await getDocumentsByField('userId', userId);
  };

  return {
    feedbacks: documents,
    loading,
    error,
    addFeedback,
    updateFeedback: updateDocument,
    deleteFeedback: deleteDocument,
    getFeedbacksByUser
  };
};

// Hook específico para perfil personalizado del asistente
export const useAsistenteProfile = () => {
  const { documents, loading, error } = useFirestoreRealtime('asistente_profile');
  const { addDocument, updateDocument, deleteDocument, getDocumentsByField } = useFirestore('asistente_profile');

  const addProfile = async (data) => {
    return await addDocument({
      userId: 'shared', // Todos los usuarios comparten el perfil
      profile: data.profile, // El perfil consolidado de Gemini
      feedbackCount: data.feedbackCount || 0,
      lastConsolidation: new Date().toISOString(),
      version: data.version || 1
    });
  };

  const updateProfile = async (profileId, data) => {
    return await updateDocument(profileId, {
      ...data,
      lastConsolidation: new Date().toISOString()
    });
  };

  const getProfileByUser = async (userId = 'shared') => {
    const profiles = await getDocumentsByField('userId', userId);
    // Retornar el perfil más reciente
    return profiles.length > 0 ? profiles[0] : null;
  };

  return {
    profiles: documents,
    loading,
    error,
    addProfile,
    updateProfile,
    deleteProfile: deleteDocument,
    getProfileByUser
  };
};

// Hook específico para preferencias del usuario del asistente
export const useAsistentePreferences = () => {
  const { documents, loading, error } = useFirestoreRealtime('asistente_preferences');
  const { addDocument, updateDocument, getDocumentsByField } = useFirestore('asistente_preferences');

  const savePreferences = async (preferences) => {
    try {
      const existing = await getDocumentsByField('userId', 'shared');
      
      if (existing.length > 0) {
        // Actualizar documento existente
        await updateDocument(existing[0].id, {
          ...preferences,
          lastUpdated: new Date().toISOString()
        });
      } else {
        // Crear nuevo documento
        await addDocument({
          userId: 'shared', // Todos los usuarios comparten las preferencias
          ...preferences,
          createdAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error('Error guardando preferencias:', error);
    }
  };

  const getPreferences = () => {
    const userPrefs = documents.find(doc => doc.userId === 'shared');
    return userPrefs || null;
  };

  return {
    preferences: getPreferences(),
    loading,
    error,
    savePreferences
  };
};

// Hook específico para mensajes guardados del asistente
export const useAsistenteMessages = () => {
  const { documents, loading, error } = useFirestoreRealtime('asistente_mensajes');
  const { addDocument, updateDocument, deleteDocument, getDocumentsByField } = useFirestore('asistente_mensajes');

  const addMessage = async (data) => {
    const result = await addDocument({
      userId: 'shared', // Todos los usuarios comparten los mensajes
      userInput: data.userInput,
      generatedMessage: data.generatedMessage,
      destinatario: data.destinatario,
      tono: data.tono,
      contexto: data.contexto,
      tipoMensaje: data.tipoMensaje || 'whatsapp',
      userProfile: data.userProfile || null,
      timestamp: new Date().toISOString(),
      isEdited: false,
      editedMessage: null
    });
    return result;
  };

  const updateMessage = async (messageId, data) => {
    return await updateDocument(messageId, {
      ...data,
      lastEdited: new Date().toISOString()
    });
  };

  const getMessagesByUser = async (userId = 'shared') => {
    return await getDocumentsByField('userId', userId);
  };

  // Mostrar todos los mensajes y ordenar por timestamp descendente
  const userMessages = documents
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));


  return {
    messages: userMessages,
    loading,
    error,
    addMessage,
    updateMessage,
    deleteMessage: deleteDocument,
    getMessagesByUser
  };
};

// Hook específico para contador de mensajes mensual
export const useAsistenteUsage = () => {
  const { documents, loading, error } = useFirestoreRealtime('asistente_usage');
  const { addDocument, updateDocument, deleteDocument, getDocumentsByField } = useFirestore('asistente_usage');

  // Generar ID del mes actual (YYYY-MM)
  const getCurrentMonthId = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
  };

  // Obtener contador del mes actual
  const getCurrentMonthUsage = async (userId = 'shared') => {
    try {
      const monthId = getCurrentMonthId();
      const usage = await getDocumentsByField('monthId', monthId);
      const userUsage = usage.find(u => u.userId === userId);
      
      if (userUsage) {
        // Actualizar límite si es el viejo (50) al nuevo (1500)
        if (userUsage.maxMessages === 50) {
          await updateDocument(userUsage.id, {
            maxMessages: 1500
          });
          userUsage.maxMessages = 1500;
        }
        return userUsage;
      } else {
        // Crear nuevo contador para el mes
        return await addDocument({
          userId: 'shared', // Todos los usuarios comparten el contador
          monthId,
          messageCount: 0,
          maxMessages: 1500, // Límite real de Gemini API gratuita
          createdAt: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error('Error obteniendo uso del mes:', error);
      throw error;
    }
  };

  // Incrementar contador de mensajes
  const incrementMessageCount = async (userId = 'shared') => {
    try {
      const currentUsage = await getCurrentMonthUsage(userId);
      
      if (currentUsage.messageCount >= currentUsage.maxMessages) {
        throw new Error('Límite mensual alcanzado');
      }
      
      return await updateDocument(currentUsage.id, {
        messageCount: currentUsage.messageCount + 1,
        lastMessageAt: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error incrementando contador:', error);
      throw error;
    }
  };

  // Verificar si puede generar más mensajes
  const canGenerateMessage = async (userId = 'shared') => {
    try {
      const currentUsage = await getCurrentMonthUsage(userId);
      return currentUsage.messageCount < currentUsage.maxMessages;
    } catch (error) {
      console.error('Error verificando límite:', error);
      return false;
    }
  };

  // Obtener días hasta el reset
  const getDaysUntilReset = () => {
    const now = new Date();
    const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, 1);
    const diffTime = nextMonth - now;
    const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
    return diffDays;
  };

  return {
    usage: documents,
    loading,
    error,
    getCurrentMonthUsage,
    incrementMessageCount,
    canGenerateMessage,
    getDaysUntilReset
  };
};

// ==================== GESTIÓN SEMANAL ====================

// Hook para gestionar la semana activa
export const useGestionSemanal = (userId, { activo = true } = {}) => {
  const [semanaActiva, setSemanaActiva] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Obtener o crear semana activa
  useEffect(() => {
    if (!activo) return undefined;
    // Solo las semanas abiertas (cerrada: false), sin filtrar por usuario. El filtro va en la
    // consulta para no leer todo el historial: igualdad sobre un solo campo, no necesita índice.
    const collectionRef = query(collection(db, 'gestion_semanal'), where('cerrada', '==', false));

    const unsubscribe = onSnapshot(collectionRef, (snapshot) => {
      // Se mantiene el chequeo local por si algún documento llega sin el campo esperado
      const semanasActivas = [];
      snapshot.forEach((doc) => {
        const data = doc.data();
        if (data.cerrada === false) {
          semanasActivas.push({ id: doc.id, ...data });
        }
      });
      
      // Ordenar por fecha de inicio (más reciente primero)
      semanasActivas.sort((a, b) => {
        const fechaA = new Date(a.fechaInicio);
        const fechaB = new Date(b.fechaInicio);
        return fechaB - fechaA;
      });
      
      // Tomar la semana más reciente
      setSemanaActiva(semanasActivas.length > 0 ? semanasActivas[0] : null);
      setLoading(false);
    }, (err) => {
      console.error('Error al obtener semana activa:', err);
      setError(err);
      setLoading(false);
    });

    return () => unsubscribe();
  }, [userId, activo]);

  // Lo que se guarda está en src/acciones/semana.js (lo usa también el asistente): acá se le pasa la semana que se ve.
  const conSemana = (fn) => (...args) => fn(semanaActiva, ...args);
  const crearNuevaSemana = semana.crearNuevaSemana;
  const cerrarSemana = conSemana(semana.cerrarSemana);
  const agregarMercaderia = conSemana(semana.agregarMercaderia);
  const eliminarMercaderia = conSemana(semana.eliminarMercaderia);
  const actualizarMercaderia = conSemana(semana.actualizarMercaderia);
  const agregarEmbutidos = conSemana(semana.agregarEmbutidos);
  const eliminarEmbutidos = conSemana(semana.eliminarEmbutidos);
  const actualizarEmbutidos = conSemana(semana.actualizarEmbutidos);
  const gestionarEmpleado = conSemana(semana.gestionarEmpleado);
  const agregarAdelanto = conSemana(semana.agregarAdelanto);
  const eliminarAdelanto = conSemana(semana.eliminarAdelanto);
  const agregarGasto = conSemana(semana.agregarGasto);
  const eliminarGasto = conSemana(semana.eliminarGasto);
  const agregarBoletaCliente = conSemana(semana.agregarBoletaCliente);
  const eliminarBoletaCliente = conSemana(semana.eliminarBoletaCliente);
  const actualizarCliente = conSemana(semana.actualizarCliente);
  const eliminarCliente = conSemana(semana.eliminarCliente);
  const agregarPagoProveedor = conSemana(semana.agregarPagoProveedor);
  const eliminarPagoProveedor = conSemana(semana.eliminarPagoProveedor);
  const guardarEstadoPagosProveedores = conSemana(semana.guardarEstadoPagosProveedores);

  // Obtener historial de semanas cerradas
  const getHistorialSemanas = async () => {
    try {
      // Obtener todas las semanas y filtrar localmente
      const collectionRef = collection(db, 'gestion_semanal');
      const querySnapshot = await getDocs(collectionRef);
      
      const semanasCerradas = [];
      querySnapshot.forEach((doc) => {
        const data = doc.data();
        if (data.cerrada === true) {
          semanasCerradas.push({ id: doc.id, ...data });
        }
      });
      
      // Ordenar por fecha de cierre (más reciente primero)
      semanasCerradas.sort((a, b) => {
        const fechaA = new Date(a.fechaCierre);
        const fechaB = new Date(b.fechaCierre);
        return fechaB - fechaA;
      });
      
      return semanasCerradas;
    } catch (err) {
      console.error('Error al obtener historial de semanas:', err);
      throw err;
    }
  };

  // Obtener datos de una semana específica por ID
  const getSemanaById = async (semanaId) => {
    try {
      const docRef = doc(db, 'gestion_semanal', semanaId);
      const docSnap = await getDoc(docRef);
      
      if (docSnap.exists()) {
        return { id: docSnap.id, ...docSnap.data() };
      } else {
        throw new Error('Semana no encontrada');
      }
    } catch (err) {
      console.error('Error al obtener semana por ID:', err);
      throw err;
    }
  };

  const getConfiguracionesUsuario = () => semana.getConfiguracionesUsuario(userId);
  const guardarConfiguracionesUsuario = (configuraciones) => semana.guardarConfiguracionesUsuario(userId, configuraciones);

  return {
    semanaActiva,
    loading,
    error,
    crearNuevaSemana,
    cerrarSemana,
    agregarMercaderia,
    eliminarMercaderia,
    actualizarMercaderia,
    agregarEmbutidos,
    eliminarEmbutidos,
    actualizarEmbutidos,
    gestionarEmpleado,
    agregarAdelanto,
    eliminarAdelanto,
    agregarGasto,
    eliminarGasto,
    agregarBoletaCliente,
    eliminarBoletaCliente,
    actualizarCliente,
    eliminarCliente,
    agregarPagoProveedor,
    eliminarPagoProveedor,
    guardarEstadoPagosProveedores,
    getHistorialSemanas,
    getSemanaById,
    getConfiguracionesUsuario,
    guardarConfiguracionesUsuario
  };
};

// ==================== TABLAS DE PRECIOS (Gestión) ====================

// Hook para las tablas de precios tipo Excel (colección tablas_precios)
export const useTablasPrecios = () => {
  const { documents, loading, error } = useFirestoreRealtime('tablas_precios');

  const tablas = [...documents].sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

  // Lo que se guarda está en src/acciones/tablas.js (lo usa también el asistente).
  return {
    tablas,
    loading,
    error,
    crearTabla: acTablas.crearTabla,
    renombrarTabla: acTablas.renombrarTabla,
    agregarColumna: acTablas.agregarColumna,
    renombrarColumna: acTablas.renombrarColumna,
    eliminarColumna: acTablas.eliminarColumna,
    agregarFila: acTablas.agregarFila,
    eliminarFila: acTablas.eliminarFila,
    actualizarCelda: acTablas.actualizarCelda,
    reordenarColumnas: acTablas.reordenarColumnas,
    reordenarFilas: acTablas.reordenarFilas,
    eliminarTabla: acTablas.eliminarTabla,
  };
};
