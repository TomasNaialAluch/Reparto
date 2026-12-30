// Usuarios del equipo sin mail real: "juan" entra como juan@equipo.latrinidad.invalid.
// ".invalid" está reservado: nadie puede recibir correos ahí. Es el mismo dominio que usa functions/src/equipo.js.
export const DOMINIO_EQUIPO = 'equipo.latrinidad.invalid';

/** Lo que se escribe al ingresar -> mail de la cuenta. */
export const mailDeIngreso = (texto) => {
  const t = String(texto || '').trim().toLowerCase();
  return t.includes('@') ? t : `${t}@${DOMINIO_EQUIPO}`;
};

/** Mail de la cuenta -> lo que se muestra ("juan" o el mail real). */
export const usuarioVisible = (mail) => (mail.endsWith(`@${DOMINIO_EQUIPO}`) ? mail.split('@')[0] : mail);
