// Gestión semanal (`gestion_semanal`): todo lo de la semana vive en un solo documento.
// `semanaActiva` es la semana abierta tal como está ahora; si es null, se abre una nueva al cargar algo.
import { addDoc, collection, doc, getDocs, query, updateDoc, where } from 'firebase/firestore';
import { db } from '../firebase/config';
import { generarIdEntrada, idBoleta } from '../utils/boletas';
import { costoDeEntrada } from '../utils/cuentaContacto';
import { getLocalDateString } from '../utils/date';

/** La semana abierta más reciente, o null. */
export const semanaAbierta = async () => {
  const s = await getDocs(query(collection(db, 'gestion_semanal'), where('cerrada', '==', false)));
  return s.docs.map((d) => ({ id: d.id, ...d.data() })).sort((a, b) => new Date(b.fechaInicio) - new Date(a.fechaInicio))[0] || null;
};

/** Crear nueva semana. */
export const crearNuevaSemana = async () => {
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

/** Cerrar semana actual. */
export const cerrarSemana = async (semanaActiva) => {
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

/** Cierra la semana en curso y abre la siguiente, vacía. */
export const cerrarYAbrirSemana = async (semanaActiva) => {
  await cerrarSemana(semanaActiva);
  return crearNuevaSemana();
};

/** Agregar entrada de mercadería. */
export const agregarMercaderia = async (semanaActiva, entrada) => {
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

/** Eliminar entrada de mercadería. */
export const eliminarMercaderia = async (semanaActiva, index) => {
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

/** Actualizar entrada de mercadería. */
export const actualizarMercaderia = async (semanaActiva, index, entradaActualizada) => {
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

/** Agregar entrada de embutidos. */
export const agregarEmbutidos = async (semanaActiva, entrada) => {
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

/** Eliminar entrada de embutidos. */
export const eliminarEmbutidos = async (semanaActiva, index) => {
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

/** Actualizar entrada de embutidos. */
export const actualizarEmbutidos = async (semanaActiva, index, entradaActualizada) => {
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

/** Agregar/actualizar empleado. */
export const gestionarEmpleado = async (semanaActiva, empleado) => {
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

/** Agregar adelanto a empleado. */
export const agregarAdelanto = async (semanaActiva, adelanto) => {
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

/** Eliminar adelanto. */
export const eliminarAdelanto = async (semanaActiva, index) => {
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

/** Agregar gasto. */
export const agregarGasto = async (semanaActiva, gasto) => {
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

/** Eliminar gasto. */
export const eliminarGasto = async (semanaActiva, index) => {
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

/** Agregar boleta a cliente. */
export const agregarBoletaCliente = async (semanaActiva, nombreCliente, boleta) => {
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

/** Eliminar boleta de cliente. */
export const eliminarBoletaCliente = async (semanaActiva, nombreCliente, boletaIndex) => {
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

/** Actualizar cliente completo (nombre y boletas). */
export const actualizarCliente = async (semanaActiva, clienteIndex, clienteActualizado) => {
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

/** Eliminar cliente completo (y todas sus boletas). */
export const eliminarCliente = async (semanaActiva, clienteIndex) => {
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

/** Agregar pago a proveedor. */
export const agregarPagoProveedor = async (semanaActiva, pago) => {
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

/** Eliminar pago a proveedor. */
export const eliminarPagoProveedor = async (semanaActiva, index) => {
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

/** Guardar estado de pagos a proveedores (dinero disponible y pagos de boletas). */
export const guardarEstadoPagosProveedores = async (semanaActiva, estado) => {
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

/** Saca un corte de una entrada de mercadería. Si era el único, se va la entrada entera. */
export const eliminarCorteDeMercaderia = async (semanaActiva, entradaIndex, corteIndex) => {
  const mercaderia = (semanaActiva.mercaderia || [])
    .map((e, i) => (i === entradaIndex ? { ...e, cortes: e.cortes.filter((_, k) => k !== corteIndex) } : e))
    .filter((e, i) => i !== entradaIndex || e.cortes.length > 0);
  await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), { mercaderia });
};

const sinPrefijo = (estado) => estado || {};

/** Marca (o desmarca) como pagadas las boletas de esas entradas de mercadería. */
export const marcarBoletasPagadas = (semanaActiva, indices, pagadas) => {
  const estado = sinPrefijo(semanaActiva.pagosProveedoresEstado);
  const mapa = { ...(estado.boletasPagadas || {}) };
  indices.forEach((i) => { mapa[idBoleta(semanaActiva.mercaderia[i], i)] = !!pagadas; });
  return guardarEstadoPagosProveedores(semanaActiva, { ...estado, boletasPagadas: mapa, lastUpdated: new Date().toISOString() });
};

/** Dinero disponible para pagar: { efectivo, transferencia, cheques } (solo lo que viene). */
export const guardarDineroDisponible = (semanaActiva, dinero) => {
  const estado = sinPrefijo(semanaActiva?.pagosProveedoresEstado);
  return guardarEstadoPagosProveedores(semanaActiva, {
    ...estado, boletasPagadas: estado.boletasPagadas || {},
    dineroDisponible: { efectivo: 0, transferencia: 0, cheques: 0, ...estado.dineroDisponible, ...dinero },
    lastUpdated: new Date().toISOString(),
  });
};

const METODOS = [['efectivo', 'Efectivo'], ['transferencia', 'Transferencia'], ['cheques', 'Cheque']];
/** Los pagos que salen de una boleta: uno por cada medio usado. `boleta`: { proveedor, dia, index, entradaId }. */
export const pagosDeBoleta = (boleta, montos) => METODOS.filter(([k]) => Number(montos[k]) > 0).map(([k, metodoPago]) => ({
  fecha: getLocalDateString(),
  proveedor: boleta.proveedor,
  monto: Number(montos[k]),
  metodoPago,
  descripcion: `Pago boleta ${boleta.dia} - ${boleta.proveedor}`,
  boletaIndex: boleta.index,
  entradaId: boleta.entradaId || null,
}));

/** Paga una boleta de mercadería: anota los pagos, la marca pagada y descuenta la plata disponible, todo junto. */
export const pagarBoletaProveedor = async (semanaActiva, index, montos) => {
  const entrada = semanaActiva?.mercaderia?.[index];
  if (!entrada) throw new Error('Esa boleta ya no está en la semana.');
  const estado = sinPrefijo(semanaActiva.pagosProveedoresEstado);
  const id = idBoleta(entrada, index);
  if (estado.boletasPagadas?.[id]) throw new Error('Esa boleta ya está marcada como pagada.');
  const pagos = pagosDeBoleta({ proveedor: entrada.proveedor, dia: entrada.dia, index, entradaId: entrada.id }, montos);
  const total = pagos.reduce((s, p) => s + p.monto, 0);
  if (!(total > 0)) throw new Error('Indicá con qué importe se paga.');
  if (total > costoDeEntrada(entrada) + 0.01) throw new Error('El pago es más que el total de la boleta.');
  const disponible = { efectivo: 0, transferencia: 0, cheques: 0, ...estado.dineroDisponible };
  const dineroDisponible = { ...disponible };
  METODOS.forEach(([k, nombre]) => {
    const queda = Math.round((Number(disponible[k]) - (Number(montos[k]) || 0)) * 100) / 100;
    if (queda < 0) throw new Error(`El dinero disponible no alcanza (${nombre.toLowerCase()}: $ ${disponible[k]}). Primero registrá el dinero disponible.`);
    dineroDisponible[k] = queda;
  });
  const ahora = new Date().toISOString();
  await updateDoc(doc(db, 'gestion_semanal', semanaActiva.id), {
    pagosProveedores: [...(semanaActiva.pagosProveedores || []), ...pagos.map((p) => ({ ...p, timestamp: ahora }))],
    pagosProveedoresEstado: { ...estado, dineroDisponible, boletasPagadas: { ...estado.boletasPagadas, [id]: true }, lastUpdated: ahora },
  });
  return { total };
};

// ── Ajustes guardados de cada usuario (`user_configs`) ─────────────────────
export const getConfiguracionesUsuario = async (userId) => {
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

export const guardarConfiguracionesUsuario = async (userId, configuraciones) => {
  try {
    const configuracionesExistentes = await getConfiguracionesUsuario(userId);
    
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
