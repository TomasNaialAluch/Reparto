// El diseño del Inicio se guarda una sola vez para todos, en config/homeLayout.
// Puede editarlo quien entró con Google (administra); el resto solo lo ve.
import { useEffect, useState } from 'react';
import { doc, onSnapshot } from 'firebase/firestore';
import { onAuthStateChanged } from 'firebase/auth';
import { auth, db } from '../../firebase/config';
import { guardarInicio, restaurarInicio } from '../../acciones/equipo';

const REF = () => doc(db, 'config', 'homeLayout');

export const useDisenoHome = () => {
  const [guardado, setGuardado] = useState(null);
  const [esAdmin, setEsAdmin] = useState(false);

  useEffect(() => onAuthStateChanged(auth, (u) => setEsAdmin(!!u && !u.isAnonymous)), []);

  useEffect(() => onSnapshot(
    REF(),
    (snap) => setGuardado(snap.exists() ? snap.data().diseno || null : null),
    () => setGuardado(null),
  ), []);

  return { guardado, esAdmin, guardar: guardarInicio, restaurar: restaurarInicio };
};
