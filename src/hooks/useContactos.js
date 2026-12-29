// Catálogo único de contactos (proveedores y/o clientes). Colección compartida `contactos`.
// Un contacto es UNA persona/empresa con roles; no hay "proveedor" y "cliente" por separado.
import { useState, useEffect, useMemo, useCallback } from 'react';
import {
  collection, addDoc, updateDoc, deleteField, doc, onSnapshot, serverTimestamp,
} from 'firebase/firestore';
import { db } from '../firebase/config';
import { normalizarNombre, sonParecidos } from '../utils/nombres';
import { claveTelefono } from '../utils/whatsapp';

const COLECCION = 'contactos';

// UNA sola escucha de la colección para toda la app, sin importar cuántas pantallas usen el hook:
// antes cada pantalla abría la suya y bajaba todos los contactos otra vez.
const tienda = { contactos: [], loading: true, error: null, oyentes: new Set(), cortar: null };

const avisar = () => tienda.oyentes.forEach((fn) => fn());

const suscribir = (fn) => {
  tienda.oyentes.add(fn);
  if (!tienda.cortar) {
    tienda.cortar = onSnapshot(
      collection(db, COLECCION),
      (snap) => {
        tienda.contactos = snap.docs.map((d) => ({ id: d.id, ...d.data() }));
        tienda.loading = false;
        tienda.error = null;
        avisar();
      },
      (err) => {
        console.error('Error al cargar contactos:', err);
        tienda.error = err.message;
        tienda.loading = false;
        avisar();
      }
    );
  }
  return () => {
    tienda.oyentes.delete(fn);
    if (tienda.oyentes.size === 0 && tienda.cortar) { tienda.cortar(); tienda.cortar = null; }
  };
};

export const useContactos = () => {
  const [, redibujar] = useState(0);
  useEffect(() => suscribir(() => redibujar((n) => n + 1)), []);
  const { contactos, loading, error } = tienda;

  const activos = useMemo(
    () => contactos
      .filter((c) => c.activo !== false)
      .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es')),
    [contactos]
  );

  const proveedores = useMemo(() => activos.filter((c) => c.roles?.proveedor), [activos]);

  /** Busca por nombre normalizado (también contempla alias). Incluye archivados. */
  const buscarExacto = useCallback((nombre) => {
    const clave = normalizarNombre(nombre);
    if (!clave) return null;
    return contactos.find(
      (c) => c.nombreNormalizado === clave
        || (c.alias || []).some((a) => normalizarNombre(a) === clave)
    ) || null;
  }, [contactos]);

  /** Contactos activos con nombre parecido (no igual): para avisar antes de crear. */
  const buscarParecidos = useCallback(
    (nombre) => activos.filter((c) => sonParecidos(c.nombre, nombre)),
    [activos]
  );

  /**
   * Crea un contacto o, si ya existe (incluso archivado), lo reutiliza:
   * lo reactiva y le suma los roles pedidos. Devuelve { id, nombre, creado }.
   */
  const crearContacto = useCallback(async (nombre, roles = { proveedor: true, cliente: true }) => {
    const limpio = String(nombre || '').trim().replace(/\s+/g, ' ');
    if (!limpio) throw new Error('El nombre es obligatorio');

    const existente = buscarExacto(limpio);
    if (existente) {
      const cambios = {};
      if (existente.activo === false) cambios.activo = true;
      Object.entries(roles).forEach(([rol, valor]) => {
        if (valor && !existente.roles?.[rol]) cambios[`roles.${rol}`] = true;
      });
      if (Object.keys(cambios).length) {
        await updateDoc(doc(db, COLECCION, existente.id), { ...cambios, updatedAt: serverTimestamp() });
      }
      return { id: existente.id, nombre: existente.nombre, creado: false };
    }

    const ref = await addDoc(collection(db, COLECCION), {
      nombre: limpio,
      nombreNormalizado: normalizarNombre(limpio),
      roles: { proveedor: !!roles.proveedor, cliente: !!roles.cliente },
      alias: [],
      activo: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    return { id: ref.id, nombre: limpio, creado: true };
  }, [buscarExacto]);

  /** Prende un rol en un contacto existente (ej. "también es proveedor"). */
  const agregarRol = useCallback(async (id, rol) => {
    await updateDoc(doc(db, COLECCION, id), { [`roles.${rol}`]: true, updatedAt: serverTimestamp() });
  }, []);

  /** Archiva: sale de los selectores pero conserva el historial. No se borra nunca. */
  const archivarContacto = useCallback(async (id) => {
    await updateDoc(doc(db, COLECCION, id), { activo: false, updatedAt: serverTimestamp() });
  }, []);

  /** Vuelve a dejar activo un contacto archivado. */
  const reactivarContacto = useCallback(async (id) => {
    await updateDoc(doc(db, COLECCION, id), { activo: true, updatedAt: serverTimestamp() });
  }, []);

  /**
   * Guarda (upsert) el último precio por corte pagado a un proveedor, sobre el propio contacto.
   * Así "sugerir el último precio" al cargar mercadería no depende de releer semanas anteriores
   * (eso además se rompía justo al arrancar una semana nueva, sin compras todavía): el contacto
   * ya está en memoria (useContactos lo trae completo) y queda siempre al día sin lecturas extra.
   */
  const actualizarPreciosProveedor = useCallback(async (id, cortesConPrecio) => {
    const validos = (cortesConPrecio || []).filter((c) => c.corte && Number(c.precioKg) > 0);
    if (!id || validos.length === 0) return;
    const actual = contactos.find((c) => c.id === id);
    const previos = actual?.preciosPorCorte || [];
    const fecha = new Date().toISOString();
    const porClave = new Map(previos.map((p) => [p.corteNormalizado, p]));
    validos.forEach(({ corte, precioKg }) => {
      const clave = normalizarNombre(corte);
      if (!clave) return;
      porClave.set(clave, { corte, corteNormalizado: clave, precioKg: Number(precioKg), fecha });
    });
    await updateDoc(doc(db, COLECCION, id), {
      preciosPorCorte: Array.from(porClave.values()),
      updatedAt: serverTimestamp(),
    });
  }, [contactos]);

  /**
   * Edita datos de un contacto. Si cambia el nombre se recalcula la clave normalizada
   * y se rechaza si choca con OTRO contacto. Devuelve { ok, motivo }.
   * Nota: las entradas ya cargadas conservan el nombre con el que se guardaron.
   */
  const actualizarContacto = useCallback(async (id, datos) => {
    const cambios = { updatedAt: serverTimestamp() };
    if (datos.nombre !== undefined) {
      const limpio = String(datos.nombre || '').trim().replace(/\s+/g, ' ');
      if (!limpio) return { ok: false, motivo: 'El nombre es obligatorio' };
      const otro = buscarExacto(limpio);
      if (otro && otro.id !== id) return { ok: false, motivo: `Ya existe un contacto llamado "${otro.nombre}"` };
      cambios.nombre = limpio;
      cambios.nombreNormalizado = normalizarNombre(limpio);
    }
    if (datos.roles) cambios.roles = { proveedor: !!datos.roles.proveedor, cliente: !!datos.roles.cliente };
    if (datos.alias) cambios.alias = datos.alias;
    // Etiquetas (ej. "Saavedra"): para agrupar y encontrar clientes sin meterlas en el nombre.
    if (datos.etiquetas !== undefined) cambios.etiquetas = [...new Set((datos.etiquetas || []).map((t) => String(t).trim()).filter(Boolean))];
    // `telefonos`: lista completa, el primero es el principal. Un solo dato por número, sin repetir.
    if (datos.telefonos !== undefined) {
      // Cada uno puede venir como texto o como { numero, nombre }; el nombre es una identificación opcional.
      const vistos = new Set();
      const lista = datos.telefonos
        .map((t) => (typeof t === 'string' ? { numero: t, nombre: '' } : t))
        .map((t) => ({ numero: String(t.numero || '').trim(), nombre: String(t.nombre || '').trim() }))
        .filter((t) => t.numero && !vistos.has(claveTelefono(t.numero)) && vistos.add(claveTelefono(t.numero)));
      cambios['contacto.telefono'] = lista[0]?.numero || '';
      cambios['contacto.telefonosExtra'] = lista.slice(1).map((t) => t.numero);
      cambios['contacto.nombresTelefonos'] = Object.fromEntries(
        lista.filter((t) => t.nombre).map((t) => [claveTelefono(t.numero), t.nombre])
      );
    } else if (datos.telefono !== undefined) cambios['contacto.telefono'] = String(datos.telefono || '').trim();
    if (datos.direccion !== undefined) cambios['contacto.direccion'] = String(datos.direccion || '').trim();
    // Punto de la dirección en el mapa ({ lat, lng, verificada }): se calcula una vez y se guarda; null lo borra.
    if (datos.ubicacion !== undefined) cambios['contacto.ubicacion'] = datos.ubicacion ? { lat: Number(datos.ubicacion.lat), lng: Number(datos.ubicacion.lng), verificada: !!datos.ubicacion.verificada } : deleteField();
    if (datos.notas !== undefined) cambios.notas = String(datos.notas || '').trim();
    // Datos para facturar (opcionales): viven dentro de la ficha, no en otra lista de clientes.
    if (datos.fiscal !== undefined) {
      const f = datos.fiscal || {};
      cambios.fiscal = {
        tipoDoc: String(f.tipoDoc || 'CUIT'),
        nroDoc: String(f.nroDoc || '').trim(),
        condicionIVA: String(f.condicionIVA || 'CONSUMIDOR FINAL'),
        domicilioFiscal: String(f.domicilioFiscal || '').trim(),
        email: String(f.email || '').trim(),
      };
    }
    await updateDoc(doc(db, COLECCION, id), cambios);
    return { ok: true };
  }, [buscarExacto]);

  /**
   * Datos de "cliente fijo" dentro de la ficha (`fijo`). Solo se escribe lo que viene:
   * { dias, activo, baja, saludo, pausadoHasta, saltear }. Un cliente es uno solo en todo el programa.
   */
  const guardarFijo = useCallback(async (id, cambios) => {
    const datos = { updatedAt: serverTimestamp() };
    Object.entries(cambios).forEach(([clave, valor]) => { if (valor !== undefined) datos[`fijo.${clave}`] = valor; });
    await updateDoc(doc(db, COLECCION, id), datos);
  }, []);

  /**
   * Precio por kg de este cliente para un producto (`precios.{productoId}`). precioKg vacío o 0 lo quita.
   * Se guarda cuándo cambió para poder armar el historial de precios real.
   */
  const guardarPrecioKg = useCallback(async (id, productoId, precioKg, producto = '') => {
    const n = Number(precioKg);
    const campo = `precios.${productoId}`;
    if (!Number.isFinite(n) || n <= 0) {
      await updateDoc(doc(db, COLECCION, id), { [campo]: deleteField(), updatedAt: serverTimestamp() });
      return;
    }
    await updateDoc(doc(db, COLECCION, id), {
      [campo]: { precioKg: n, producto: String(producto || ''), actualizado: new Date().toISOString() },
      updatedAt: serverTimestamp(),
    });
  }, []);

  /** Lo saca de la lista de fijos. La ficha del cliente queda como está. */
  const quitarFijo = useCallback(
    (id) => updateDoc(doc(db, COLECCION, id), { fijo: deleteField(), updatedAt: serverTimestamp() }),
    []
  );

  return {
    guardarFijo, quitarFijo, guardarPrecioKg,
    contactos, activos, proveedores, loading, error,
    buscarExacto, buscarParecidos, crearContacto, agregarRol,
    archivarContacto, reactivarContacto, actualizarContacto, actualizarPreciosProveedor,
  };
};
