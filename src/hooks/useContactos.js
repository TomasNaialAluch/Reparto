// Catálogo único de contactos (proveedores y/o clientes). Colección compartida `contactos`.
// Un contacto es UNA persona/empresa con roles; no hay "proveedor" y "cliente" por separado.
import { useState, useEffect, useMemo, useCallback } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import { db } from '../firebase/config';
import { sonParecidos } from '../utils/nombres';
import * as acciones from '../acciones/contactos';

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

/**
 * La lista completa, esperando a que termine de bajar. Crear un contacto con la lista a medio bajar
 * lo duplicaba: no encontraba la ficha que ya existía.
 */
const ESPERA_MS = 15000;
const listaCompleta = () => new Promise((listo, falla) => {
  let reloj = null;
  const revisar = () => {
    if (tienda.loading) return;
    clearTimeout(reloj);
    tienda.oyentes.delete(revisar);
    if (tienda.error) falla(new Error('No se pudo bajar la lista de contactos.'));
    else listo(tienda.contactos);
  };
  reloj = setTimeout(() => { tienda.oyentes.delete(revisar); falla(new Error('La lista de contactos todavía no bajó. Probá de nuevo.')); }, ESPERA_MS);
  tienda.oyentes.add(revisar);
  revisar();
});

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
  const buscarExacto = useCallback((nombre) => acciones.buscarContactoExacto(contactos, nombre), [contactos]);

  /** Contactos activos con nombre parecido (no igual): para avisar antes de crear. */
  const buscarParecidos = useCallback(
    (nombre) => activos.filter((c) => sonParecidos(c.nombre, nombre)),
    [activos]
  );

  // Lo que se guarda está en src/acciones/contactos.js (lo usa también el asistente).
  const crearContacto = useCallback(async (nombre, roles) => acciones.crearContacto(await listaCompleta(), nombre, roles), []);
  const actualizarContacto = useCallback((id, datos) => acciones.actualizarContacto(contactos, id, datos), [contactos]);
  const actualizarPreciosProveedor = useCallback((id, cortes) => acciones.actualizarPreciosProveedor(contactos, id, cortes), [contactos]);
  const { guardarFijo, quitarFijo, guardarPrecioKg, agregarRol, archivarContacto, reactivarContacto } = acciones;

  return {
    guardarFijo, quitarFijo, guardarPrecioKg,
    contactos, activos, proveedores, loading, error,
    buscarExacto, buscarParecidos, crearContacto, agregarRol,
    archivarContacto, reactivarContacto, actualizarContacto, actualizarPreciosProveedor,
  };
};
