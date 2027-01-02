// Los datos de una persona del equipo mientras se escriben. Sin pantalla, para poder probarlo.
// Lo comparten la tarjeta del asistente (compu y celular) y la pantalla "Usuarios del equipo" del celular.
import { DIAS } from '../../utils/arbolApp';
import { usuarioVisible } from '../../utils/usuarioEquipo';

export const MIN_CLAVE = 8;
/** Lo que puede hacer cada uno, dicho simple. En este orden se muestra. */
export const TRABAJOS = [
  ['chofer', 'Chofer', 'Ve su reparto, anota entregas y cobros'],
  ['kilos', 'Operario', 'Carga kilos, stock y ventas'],
  ['reparto', 'Reparto y cobros', 'Arma repartos y sigue las entregas'],
  ['facturar', 'Facturar', 'Hace boletas y facturas'],
  ['gerente', 'Gerente', 'Ve y cambia todo'],
];
export const nombreTrabajo = (p) => TRABAJOS.find(([k]) => k === p)?.[1] || p;
export const SEMANA = ['Domingo', ...DIAS];

const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
/** "de 08:00 a 20:00, lunes a sábado" */
export const textoHorario = (h) => (h ? `De ${aHora(h.desdeMin)} a ${aHora(h.hastaMin)}: ${(h.dias || []).map((d) => SEMANA[d].toLowerCase()).join(', ')}` : 'A cualquier hora');

const SIN_HORARIO = { conHorario: false, desde: '08:00', hasta: '20:00', dias: [1, 2, 3, 4, 5, 6] };

/** Un usuario para proponer a partir del nombre: "Juan Pérez" → "juan.perez". */
export const proponerUsuario = (nombre) => String(nombre || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '.').replace(/^\.+|\.+$/g, '').slice(0, 30).replace(/\.+$/, '');

/** Lo que entendió el asistente → el formulario. Los días vienen con su nombre. */
export const desdeDatos = (d = {}) => ({
  nombre: d.nombre || '', usuario: d.usuario || proponerUsuario(d.nombre), permisos: d.permisos || [],
  ...SIN_HORARIO, ...(d.desde && d.hasta ? { conHorario: true, desde: d.desde, hasta: d.hasta } : {}),
  ...(d.dias?.length ? { conHorario: true, dias: d.dias.map((x) => SEMANA.indexOf(x)).filter((x) => x >= 0) } : {}),
});
/** El formulario → lo que se muestra y se guarda en la charla. La clave nunca está acá. */
export const haciaDatos = (f) => ({
  nombre: f.nombre.trim(), usuario: f.usuario.trim().toLowerCase(), permisos: f.permisos,
  ...(f.conHorario ? { desde: f.desde, hasta: f.hasta, dias: [...f.dias].sort().map((d) => SEMANA[d]) } : {}),
});
/** Una ficha del equipo → el formulario. */
export const desdeFicha = (p) => ({
  nombre: p.nombre || '', usuario: usuarioVisible(p.id), permisos: p.permisos || [], ...SIN_HORARIO,
  ...(p.horario ? { conHorario: true, desde: aHora(p.horario.desdeMin), hasta: aHora(p.horario.hastaMin), dias: p.horario.dias || [] } : {}),
});
export const horarioDe = (f) => (f.conHorario ? { desde: f.desde, hasta: f.hasta, dias: f.dias } : null);

export const faltaEnClave = (clave) => (String(clave || '').length < MIN_CLAVE ? `La clave tiene que tener ${MIN_CLAVE} letras o números, o más.` : '');
/** Qué falta para guardar, o ''. El servidor revisa lo mismo. */
export const faltaEnPersona = (f, { nueva = true } = {}) => {
  const usuario = f.usuario.trim().toLowerCase();
  if (!f.nombre.trim()) return 'Falta el nombre.';
  if (nueva && !usuario) return 'Falta el usuario.';
  if (nueva && !usuario.includes('@') && !/^[a-z0-9._-]{3,30}$/.test(usuario)) return 'El usuario va sin espacios ni tildes, con 3 letras o más.';
  if (!f.permisos.length) return 'Elegí qué va a hacer.';
  if (f.conHorario && f.hasta <= f.desde) return 'La hora de salida tiene que ser después de la de entrada.';
  if (f.conHorario && !f.dias.length) return 'Elegí qué días puede entrar.';
  return '';
};
