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
  writeBatch,
  arrayUnion,
  onSnapshot 
} from 'firebase/firestore';
import { db } from './config';
import { getLocalDateString } from '../utils/date';
import { generarIdEntrada } from '../utils/boletas';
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

// Hook específico para repartos
export const useRepartos = () => {
  const { documents, loading, error } = useFirestoreRealtime('repartos');
  const { addDocument, updateDocument, deleteDocument, getDocumentsByField, getDocumentsByDateId } = useFirestore('repartos');

  // Función específica para eliminar repartos
  const deleteReparto = async (repartoId) => {
    try {
      await deleteDoc(doc(db, 'repartos', repartoId));
    } catch (error) {
      console.error('Error al eliminar reparto:', error);
      throw error;
    }
  };

  const addReparto = async (repartoCompleto) => {
    try {
      // Validaciones
      if (!repartoCompleto.clientes || repartoCompleto.clientes.length === 0) {
        throw new Error('El reparto debe tener al menos un cliente');
      }
      
      if (!repartoCompleto.date) {
        throw new Error('La fecha del reparto es requerida');
      }

      // Guardar TODO el reparto como un solo documento
      const repartoId = await addDocument({
        date: repartoCompleto.date,
        clientes: repartoCompleto.clientes,
        total: repartoCompleto.total || 0,
        cantidad: repartoCompleto.cantidad || repartoCompleto.clientes.length,
        // Si el reparto se armó desde Pedidos, guarda su nombre y de dónde vino.
        ...(repartoCompleto.nombre ? { nombre: repartoCompleto.nombre, origen: repartoCompleto.origen, repartoPedidosId: repartoCompleto.repartoPedidosId } : {}),
        createdAt: new Date().toISOString()
      });

      
      return repartoId;
    } catch (error) {
      console.error('Error en addReparto:', error);
      throw error;
    }
  };

  const updatePayment = async (repartoId, paymentStatus, paymentAmount = 0) => {
    try {
      if (!repartoId) {
        throw new Error('ID de reparto requerido');
      }

      return await updateDocument(repartoId, {
        paymentStatus,
        paymentAmount: parseFloat(paymentAmount),
        updatedAt: new Date().toISOString()
      });
    } catch (error) {
      console.error('Error en updatePayment:', error);
      throw error;
    }
  };

  const getRepartosByDate = async (date) => {
    try {
      // Usar búsqueda por ID basado en fecha (más eficiente)
      return await getDocumentsByDateId(date);
    } catch (error) {
      console.error('Error en getRepartosByDate:', error);
      throw error;
    }
  };

  // Filtrar repartos del día actual
  const todayRepartos = documents.filter(reparto => 
    reparto.date === getLocalDateString()
  );

  return {
    repartos: documents,
    todayRepartos,
    loading,
    error,
    addReparto,
    updatePayment,
    deleteReparto,
    getRepartosByDate,
    updateDocument
  };
};

// Hook específico para saldos de clientes
export const useClientBalances = () => {
  const { documents, loading, error } = useFirestoreRealtime('clientBalances');
  const { addDocument, updateDocument, deleteDocument } = useFirestore('clientBalances');

  const addClientBalance = async (clientData) => {
    return await addDocument({
      clientName: clientData.clientName,
      contactoId: clientData.contactoId || null, // vínculo opcional al catálogo de contactos
      boletas: clientData.boletas || [], // Preserva campos adicionales como mercaderiaIndex y esDeMercaderia
      ventas: clientData.ventas || [],
      plataFavor: clientData.plataFavor || [],
      efectivo: clientData.efectivo || [],
      cheques: clientData.cheques || [],
      transferencias: clientData.transferencias || [],
      finalBalance: clientData.finalBalance,
      date: clientData.date || getLocalDateString(),
      // Incluir todos los totales calculados si existen
      totalBoletas: clientData.totalBoletas,
      totalVentas: clientData.totalVentas,
      totalPlata: clientData.totalPlata,
      totalEfectivo: clientData.totalEfectivo,
      totalCheque: clientData.totalCheque,
      totalTransferencia: clientData.totalTransferencia,
      totalIngresos: clientData.totalIngresos
    });
  };

  return {
    balances: documents,
    loading,
    error,
    addClientBalance,
    updateBalance: updateDocument,
    deleteBalance: deleteDocument
  };
};

// Hook específico para clientes de Facturación
export const useClientesFacturacion = () => {
  const { documents, loading, error } = useFirestoreRealtime('facturacion_clientes');
  const { addDocument, updateDocument, deleteDocument } = useFirestore('facturacion_clientes');

  const clientes = [...documents].sort((a, b) => (a.codigo || 0) - (b.codigo || 0));

  const siguienteCodigo = () => {
    if (clientes.length === 0) return 1;
    return Math.max(...clientes.map(c => c.codigo || 0)) + 1;
  };

  const addCliente = async (data) => {
    const codigo = siguienteCodigo();
    return await addDocument({ ...data, codigo });
  };

  return {
    clientes,
    loading,
    error,
    siguienteCodigo,
    addCliente,
    updateCliente: updateDocument,
    deleteCliente: deleteDocument
  };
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

  const siguienteCodigo = () => {
    const usados = cortes.map((c) => Number(c.codigoFacturacion) || 0);
    return (usados.length ? Math.max(...usados) : 0) + 1;
  };

  const ponerCodigo = (id, codigo) => updateDoc(doc(db, 'cortes', id), { codigoFacturacion: codigo, updatedAt: serverTimestamp() });

  const addProducto = async (data) => {
    const { id } = await crearCorte(data.descripcion, data.categoria || '');
    const actual = cortes.find((c) => c.id === id);
    if (!actual || actual.codigoFacturacion == null) await ponerCodigo(id, siguienteCodigo());
    return id;
  };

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

  // Ordenar el catálogo: cada acción { id, accion: 'unir'|'numerar', destinoId, codigo }.
  // Unir = el producto queda archivado (no se borra) y su nombre pasa a ser alias del que se conserva.
  const aplicarOrden = async (acciones) => {
    const lote = writeBatch(db);
    acciones.forEach((a) => {
      const origen = cortes.find((c) => c.id === a.id);
      if (!origen) return;
      if (a.accion === 'unir') {
        const nombres = [origen.nombre, ...(origen.alias || [])];
        lote.update(doc(db, 'cortes', a.destinoId), { alias: arrayUnion(...nombres), ...(a.codigoDestino != null ? { codigoFacturacion: a.codigoDestino } : {}), updatedAt: serverTimestamp() });
        lote.update(doc(db, 'cortes', a.id), { activo: false, fusionadoCon: a.destinoId, updatedAt: serverTimestamp() });
      } else {
        lote.update(doc(db, 'cortes', a.id), { codigoFacturacion: a.codigo, updatedAt: serverTimestamp() });
      }
    });
    await lote.commit();
  };

  return {
    productos, loading, error: null, siguienteCodigo, addProducto, addProductos, aplicarOrden,
    updateProducto, deleteProducto: archivarCorte,
  };
};

// Hook específico para facturas de Facturación
export const useFacturasFacturacion = () => {
  const { documents, loading, error } = useFirestoreRealtime('facturacion_facturas');
  const { addDocument, updateDocument, deleteDocument } = useFirestore('facturacion_facturas');

  const facturas = [...documents].sort((a, b) => (b.numero || 0) - (a.numero || 0));

  const siguienteNumero = () => {
    if (facturas.length === 0) return 1;
    return Math.max(...facturas.map(f => f.numero || 0)) + 1;
  };

  const addFactura = async (data) => {
    const numero = siguienteNumero();
    return await addDocument({ ...data, numero });
  };

  return {
    facturas,
    loading,
    error,
    siguienteNumero,
    addFactura,
    updateFactura: updateDocument,
    deleteFactura: deleteDocument
  };
};

// Hook específico para transferencias
export const useTransferenciasClientes = () => {
  const { documents, loading, error } = useFirestoreRealtime('TransferenciasClientes');
  const { addDocument, updateDocument, deleteDocument } = useFirestore('TransferenciasClientes');

  const addTransferencia = async (data) => {
    return await addDocument({
      nombreCliente: data.nombreCliente,
      transferencias: data.transferencias || [],
      boletas: data.boletas || [],
      totalTransferencias: data.totalTransferencias || 0,
      totalBoletas: data.totalBoletas || 0,
      saldoFinal: data.saldoFinal || 0,
      fecha: data.fecha || getLocalDateString()
    });
  };

  return {
    transferencias: documents,
    loading,
    error,
    addTransferencia,
    updateTransferencia: updateDocument,
    deleteTransferencia: deleteDocument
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
export const useGestionSemanal = (userId) => {
  const [semanaActiva, setSemanaActiva] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  // Obtener o crear semana activa
  useEffect(() => {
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
  }, [userId]);

  // Crear nueva semana
  const crearNuevaSemana = async () => {
    try {
      const nuevaSemana = {
        userId: 'shared', // Usuario compartido para que todos vean los datos
        fechaInicio: new Date().toISOString(),
        cerrada: false,
        mercaderia: [],
        embutidos: [],
        empleados: [],
        adelantos: [],
        gastos: [],
        clientesCuenta: []
      };

      const docRef = await addDoc(collection(db, 'gestion_semanal'), nuevaSemana);
      return docRef.id;
    } catch (err) {
      console.error('Error al crear semana:', err);
      throw err;
    }
  };

  // Cerrar semana actual
  const cerrarSemana = async () => {
    if (!semanaActiva) return;

    try {
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        cerrada: true,
        fechaCierre: new Date().toISOString()
      });
    } catch (err) {
      console.error('Error al cerrar semana:', err);
      throw err;
    }
  };

  // Agregar entrada de mercadería
  const agregarMercaderia = async (entrada) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        mercaderia: [{ ...entrada, id: entrada.id || generarIdEntrada(), timestamp: new Date().toISOString() }]
      });
      return;
    }

    try {
      const mercaderiaActual = semanaActiva.mercaderia || [];
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        mercaderia: [...mercaderiaActual, { ...entrada, id: entrada.id || generarIdEntrada(), timestamp: new Date().toISOString() }]
      });
    } catch (err) {
      console.error('Error al agregar mercadería:', err);
      throw err;
    }
  };

  // Eliminar entrada de mercadería
  const eliminarMercaderia = async (index) => {
    if (!semanaActiva) return;

    try {
      const mercaderiaActual = semanaActiva.mercaderia || [];
      const nuevaMercaderia = mercaderiaActual.filter((_, i) => i !== index);
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        mercaderia: nuevaMercaderia
      });
    } catch (err) {
      console.error('Error al eliminar mercadería:', err);
      throw err;
    }
  };

  // Actualizar entrada de mercadería
  const actualizarMercaderia = async (index, entradaActualizada) => {
    if (!semanaActiva) return;

    try {
      const mercaderiaActual = semanaActiva.mercaderia || [];
      const nuevaMercaderia = [...mercaderiaActual];
      // Se parte de la entrada existente para no perder su id estable ni otros campos.
      nuevaMercaderia[index] = {
        ...mercaderiaActual[index],
        ...entradaActualizada,
        id: mercaderiaActual[index]?.id || entradaActualizada.id || generarIdEntrada(),
        modificadoEn: new Date().toISOString(),
        timestamp: mercaderiaActual[index]?.timestamp || new Date().toISOString()
      };
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        mercaderia: nuevaMercaderia
      });
    } catch (err) {
      console.error('Error al actualizar mercadería:', err);
      throw err;
    }
  };

  // Agregar entrada de embutidos
  const agregarEmbutidos = async (entrada) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        embutidos: [{ ...entrada, id: entrada.id || generarIdEntrada(), timestamp: new Date().toISOString() }]
      });
      return;
    }

    try {
      const embutidosActual = semanaActiva.embutidos || [];
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        embutidos: [...embutidosActual, { ...entrada, id: entrada.id || generarIdEntrada(), timestamp: new Date().toISOString() }]
      });
    } catch (err) {
      console.error('Error al agregar embutidos:', err);
      throw err;
    }
  };

  // Eliminar entrada de embutidos
  const eliminarEmbutidos = async (index) => {
    if (!semanaActiva) return;

    try {
      const embutidosActual = semanaActiva.embutidos || [];
      const nuevosEmbutidos = embutidosActual.filter((_, i) => i !== index);
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        embutidos: nuevosEmbutidos
      });
    } catch (err) {
      console.error('Error al eliminar embutidos:', err);
      throw err;
    }
  };

  // Actualizar entrada de embutidos
  const actualizarEmbutidos = async (index, entradaActualizada) => {
    if (!semanaActiva) return;

    try {
      const embutidosActual = semanaActiva.embutidos || [];
      const nuevosEmbutidos = [...embutidosActual];
      nuevosEmbutidos[index] = {
        ...embutidosActual[index],
        ...entradaActualizada,
        id: embutidosActual[index]?.id || entradaActualizada.id || generarIdEntrada(),
        modificadoEn: new Date().toISOString(),
        timestamp: embutidosActual[index]?.timestamp || new Date().toISOString(),
      };
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        embutidos: nuevosEmbutidos
      });
    } catch (err) {
      console.error('Error al actualizar embutidos:', err);
      throw err;
    }
  };

  // Agregar/actualizar empleado
  const gestionarEmpleado = async (empleado) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        empleados: [empleado]
      });
      return;
    }

    try {
      const empleadosActual = semanaActiva.empleados || [];
      const index = empleadosActual.findIndex(e => e.nombre === empleado.nombre);
      
      let nuevosEmpleados;
      if (index !== -1) {
        nuevosEmpleados = [...empleadosActual];
        nuevosEmpleados[index] = empleado;
      } else {
        nuevosEmpleados = [...empleadosActual, empleado];
      }

      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        empleados: nuevosEmpleados
      });
    } catch (err) {
      console.error('Error al gestionar empleado:', err);
      throw err;
    }
  };

  // Agregar adelanto a empleado
  const agregarAdelanto = async (adelanto) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        adelantos: [{ ...adelanto, timestamp: new Date().toISOString() }]
      });
      return;
    }

    try {
      const adelantosActual = semanaActiva.adelantos || [];
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        adelantos: [...adelantosActual, { ...adelanto, timestamp: new Date().toISOString() }]
      });
    } catch (err) {
      console.error('Error al agregar adelanto:', err);
      throw err;
    }
  };

  // Eliminar adelanto
  const eliminarAdelanto = async (index) => {
    if (!semanaActiva) return;

    try {
      const adelantosActual = semanaActiva.adelantos || [];
      const nuevosAdelantos = adelantosActual.filter((_, i) => i !== index);
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        adelantos: nuevosAdelantos
      });
    } catch (err) {
      console.error('Error al eliminar adelanto:', err);
      throw err;
    }
  };

  // Agregar gasto
  const agregarGasto = async (gasto) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        gastos: [{ ...gasto, timestamp: new Date().toISOString() }]
      });
      return;
    }

    try {
      const gastosActual = semanaActiva.gastos || [];
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        gastos: [...gastosActual, { ...gasto, timestamp: new Date().toISOString() }]
      });
    } catch (err) {
      console.error('Error al agregar gasto:', err);
      throw err;
    }
  };

  // Eliminar gasto
  const eliminarGasto = async (index) => {
    if (!semanaActiva) return;

    try {
      const gastosActual = semanaActiva.gastos || [];
      const nuevosGastos = gastosActual.filter((_, i) => i !== index);
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        gastos: nuevosGastos
      });
    } catch (err) {
      console.error('Error al eliminar gasto:', err);
      throw err;
    }
  };

  // Agregar boleta a cliente
  const agregarBoletaCliente = async (nombreCliente, boleta) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        clientesCuenta: [{
          nombre: nombreCliente,
          boletas: [{ ...boleta, timestamp: new Date().toISOString() }]
        }]
      });
      return;
    }

    try {
      const clientesActual = semanaActiva.clientesCuenta || [];
      const clienteIndex = clientesActual.findIndex(c => c.nombre === nombreCliente);

      let nuevosClientes;
      if (clienteIndex !== -1) {
        nuevosClientes = [...clientesActual];
        const boletasActuales = nuevosClientes[clienteIndex].boletas || [];
        nuevosClientes[clienteIndex].boletas = [...boletasActuales, { ...boleta, timestamp: new Date().toISOString() }];
      } else {
        nuevosClientes = [...clientesActual, {
          nombre: nombreCliente,
          boletas: [{ ...boleta, timestamp: new Date().toISOString() }]
        }];
      }

      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        clientesCuenta: nuevosClientes
      });
    } catch (err) {
      console.error('Error al agregar boleta a cliente:', err);
      throw err;
    }
  };

  // Eliminar boleta de cliente
  const eliminarBoletaCliente = async (nombreCliente, boletaIndex) => {
    if (!semanaActiva) return;

    try {
      const clientesActual = semanaActiva.clientesCuenta || [];
      const clienteIndex = clientesActual.findIndex(c => c.nombre === nombreCliente);

      if (clienteIndex === -1) return;

      const nuevosClientes = [...clientesActual];
      nuevosClientes[clienteIndex].boletas = nuevosClientes[clienteIndex].boletas.filter((_, i) => i !== boletaIndex);

      // Si no quedan boletas, eliminar el cliente
      if (nuevosClientes[clienteIndex].boletas.length === 0) {
        nuevosClientes.splice(clienteIndex, 1);
      }

      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        clientesCuenta: nuevosClientes
      });
    } catch (err) {
      console.error('Error al eliminar boleta de cliente:', err);
      throw err;
    }
  };

  // Actualizar cliente completo (nombre y boletas)
  const actualizarCliente = async (clienteIndex, clienteActualizado) => {
    if (!semanaActiva) return;

    try {
      const clientesActual = semanaActiva.clientesCuenta || [];
      const nuevosClientes = [...clientesActual];
      nuevosClientes[clienteIndex] = clienteActualizado;
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        clientesCuenta: nuevosClientes
      });
    } catch (err) {
      console.error('Error al actualizar cliente:', err);
      throw err;
    }
  };

  // Eliminar cliente completo (y todas sus boletas)
  const eliminarCliente = async (clienteIndex) => {
    if (!semanaActiva) return;

    try {
      const clientesActual = semanaActiva.clientesCuenta || [];
      const nuevosClientes = clientesActual.filter((_, i) => i !== clienteIndex);
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        clientesCuenta: nuevosClientes
      });
    } catch (err) {
      console.error('Error al eliminar cliente:', err);
      throw err;
    }
  };

  // Agregar pago a proveedor
  const agregarPagoProveedor = async (pago) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        pagosProveedores: [{ ...pago, timestamp: new Date().toISOString() }]
      });
      return;
    }

    try {
      const pagosActual = semanaActiva.pagosProveedores || [];
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        pagosProveedores: [...pagosActual, { ...pago, timestamp: new Date().toISOString() }]
      });
    } catch (err) {
      console.error('Error al agregar pago a proveedor:', err);
      throw err;
    }
  };

  // Eliminar pago a proveedor
  const eliminarPagoProveedor = async (index) => {
    if (!semanaActiva) return;

    try {
      const pagosActual = semanaActiva.pagosProveedores || [];
      const nuevosPagos = pagosActual.filter((_, i) => i !== index);
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        pagosProveedores: nuevosPagos
      });
    } catch (err) {
      console.error('Error al eliminar pago a proveedor:', err);
      throw err;
    }
  };

  // Guardar estado de pagos a proveedores (dinero disponible y pagos de boletas)
  const guardarEstadoPagosProveedores = async (estado) => {
    if (!semanaActiva) {
      const id = await crearNuevaSemana();
      await updateDoc(doc(db, 'gestion_semanal', id), {
        pagosProveedoresEstado: estado
      });
      return;
    }

    try {
      await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
        pagosProveedoresEstado: estado
      });
    } catch (err) {
      console.error('Error al guardar estado de pagos a proveedores:', err);
      throw err;
    }
  };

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

  // Funciones para configuraciones de usuario
  const getConfiguracionesUsuario = async () => {
    try {
      const q = query(
        collection(db, 'user_configs'),
        where('userId', '==', userId)
      );
      const querySnapshot = await getDocs(q);
      
      if (!querySnapshot.empty) {
        const doc = querySnapshot.docs[0];
        return { id: doc.id, ...doc.data() };
      }
      return null;
    } catch (error) {
      console.error('Error obteniendo configuraciones:', error);
      return null;
    }
  };

  const guardarConfiguracionesUsuario = async (configuraciones) => {
    try {
      const configuracionesExistentes = await getConfiguracionesUsuario();
      
      if (configuracionesExistentes) {
        // Actualizar documento existente
        await updateDoc(doc(db, 'user_configs', configuracionesExistentes.id), {
          ...configuraciones,
          lastUpdated: new Date().toISOString()
        });
      } else {
        // Crear nuevo documento
        await addDoc(collection(db, 'user_configs'), {
          userId,
          ...configuraciones,
          createdAt: new Date().toISOString(),
          lastUpdated: new Date().toISOString()
        });
      }
    } catch (error) {
      console.error('Error guardando configuraciones:', error);
      throw error;
    }
  };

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
  const { addDocument, updateDocument, deleteDocument } = useFirestore('tablas_precios');

  const tablas = [...documents].sort((a, b) => (a.nombre || '').localeCompare(b.nombre || ''));

  // Nota: Firestore no permite arrays anidados directamente (array de arrays),
  // por eso cada fila se guarda como { valores: [...] } en vez de un array plano.

  const crearTabla = async (nombre) => {
    return await addDocument({
      nombre: nombre.trim() || 'Nueva tabla',
      columnas: ['Columna 1', 'Columna 2'],
      filas: [{ valores: ['', ''] }],
    });
  };

  const renombrarTabla = async (tablaId, nombre) => {
    return await updateDocument(tablaId, { nombre });
  };

  const agregarColumna = async (tabla, nombreColumna) => {
    const nombre = (nombreColumna || `Columna ${tabla.columnas.length + 1}`).trim();
    return await updateDocument(tabla.id, {
      columnas: [...tabla.columnas, nombre],
      filas: tabla.filas.map(fila => ({ valores: [...fila.valores, ''] })),
    });
  };

  const renombrarColumna = async (tabla, colIdx, nombre) => {
    const nuevasColumnas = [...tabla.columnas];
    nuevasColumnas[colIdx] = nombre;
    return await updateDocument(tabla.id, { columnas: nuevasColumnas });
  };

  const eliminarColumna = async (tabla, colIdx) => {
    if (tabla.columnas.length <= 1) return;
    return await updateDocument(tabla.id, {
      columnas: tabla.columnas.filter((_, i) => i !== colIdx),
      filas: tabla.filas.map(fila => ({ valores: fila.valores.filter((_, i) => i !== colIdx) })),
    });
  };

  const agregarFila = async (tabla) => {
    return await updateDocument(tabla.id, {
      filas: [...tabla.filas, { valores: tabla.columnas.map(() => '') }],
    });
  };

  const eliminarFila = async (tabla, filaIdx) => {
    if (tabla.filas.length <= 1) return;
    return await updateDocument(tabla.id, {
      filas: tabla.filas.filter((_, i) => i !== filaIdx),
    });
  };

  const actualizarCelda = async (tabla, filaIdx, colIdx, valor) => {
    const nuevasFilas = tabla.filas.map(f => ({ valores: [...f.valores] }));
    nuevasFilas[filaIdx].valores[colIdx] = valor;
    return await updateDocument(tabla.id, { filas: nuevasFilas });
  };

  // Mueve el elemento en `desde` a la posición `hasta` (mismo criterio que arrayMove de @dnd-kit).
  const moverEnArray = (arr, desde, hasta) => {
    const copia = [...arr];
    const [item] = copia.splice(desde, 1);
    copia.splice(hasta, 0, item);
    return copia;
  };

  const reordenarColumnas = async (tabla, desde, hasta) => {
    if (desde === hasta) return;
    return await updateDocument(tabla.id, {
      columnas: moverEnArray(tabla.columnas, desde, hasta),
      filas: tabla.filas.map(fila => ({ valores: moverEnArray(fila.valores, desde, hasta) })),
    });
  };

  const reordenarFilas = async (tabla, desde, hasta) => {
    if (desde === hasta) return;
    return await updateDocument(tabla.id, {
      filas: moverEnArray(tabla.filas, desde, hasta),
    });
  };

  return {
    tablas,
    loading,
    error,
    crearTabla,
    renombrarTabla,
    agregarColumna,
    renombrarColumna,
    eliminarColumna,
    agregarFila,
    eliminarFila,
    actualizarCelda,
    reordenarColumnas,
    reordenarFilas,
    eliminarTabla: deleteDocument,
  };
};


