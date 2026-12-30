// El buscador de la lupita: encuentra qué hacer o a dónde ir a partir de lo que uno escribe con sus palabras.
// No usa IA ni lee la base: busca en el árbol de la app (arbolApp.js), en la misma computadora.
//
// Cómo ordena: cada palabra escrita se busca en el nombre, en las otras formas de decirlo (`decir`), en la explicación y en la
// pantalla. Las palabras raras ("cheque") pesan más que las comunes ("cargar"). Aguanta tildes, plurales, verbos conjugados
// y errores de tipeo. Lo que no conoce (el nombre de un cliente, un monto) no molesta.
import { PANTALLAS, puedeHacer, puedeVer } from './arbolApp';
import { distanciaEdicion, normalizarNombre } from './nombres';

const VACIAS = new Set(('a al ante con como cual cuales cuando de del desde donde e el ella en es esa ese eso esta este esto estos esas fue ha hasta hay he la las le les lo los me mi mis '
  + 'necesito nos o para pero por porque puedo que quiero quisiera se ser si sin son su sus te tengo tu u un una uno unos unas va voy ir y ya yo hoy favor alguien algo').split(' '));

// Palabras que en el negocio quieren decir lo mismo. La primera de cada fila es solo el nombre del grupo.
const IGUALES = [
  'crear nuevo nueva hacer hago hice aser agregar sumar cargar anotar poner meter registrar ingresar armar alta',
  'borrar eliminar sacar quitar cancelar anular',
  'corregir cambiar editar modificar arreglar actualizar equivoque',
  'ver mirar buscar consultar fijarme mostrar encontrar',
  'plata dinero guita efectivo',
  'empleado empleada personal muchacho chico operario trabajador',
  'camioneta camion chofer repartidor',
  'whatsapp wsp wasap whatsap wpp',
  'promocion promo oferta descuento',
  'telefono celular numero',
  'producto articulo corte',
  'imprimir impresora papel',
  'clave contrasena password',
  'comprobante recibo ticket boleta',
  'frigorifico proveedor',
  'reparto viaje entrega',
  'recorrido ruta camino',
  'adelanto vale anticipo',
  'fiar fio fie fiado',
];

/** La raíz de una palabra, a lo bruto: "facturas", "facturar" y "facturé" quedan iguales. */
const raiz = (p) => {
  if (p.length <= 3 || /^\d/.test(p)) return p;
  let r = p.replace(/(aciones|acion|iendo|ando|aron|ieron|amos|imos|aste|iste|ados|adas|idos|idas|ado|ada|ido|ida)$/, '');
  if (r.length < 3) r = p;
  if (r === p) r = p.replace(/s$/, '').replace(/([aei]r)(le|lo|la|me|te|se)$/, '$1').replace(/r$/, '');
  r = r.replace(/([^aeiou])?[aeiou]$/, (t, c) => c || '');
  return (r.length < 2 ? p : r).replace(/gu$/, 'g').replace(/qu$/, 'c').replace(/z$/, 'c');
};

const palabras = (texto) => normalizarNombre(texto).replace(/[^a-z0-9ñ]+/g, ' ').trim().split(' ').filter(Boolean);
const utiles = (texto) => palabras(texto).filter((p) => !VACIAS.has(p));
const raices = (texto) => [...new Set(utiles(texto).map(raiz))];

const GRUPO = new Map();
IGUALES.forEach((fila, i) => fila.split(' ').forEach((p) => GRUPO.set(raiz(p), [...(GRUPO.get(raiz(p)) || []), i])));
const mismoGrupo = (a, b) => (GRUPO.get(a) || []).some((g) => (GRUPO.get(b) || []).includes(g));
const BORRA = 1;
const esDe = (r, grupo) => (GRUPO.get(r) || []).includes(grupo);

/** Cuánto se parecen dos raíces, de 0 a 1. `escrita`: puede estar a medio escribir. */
const parecido = (escrita, otra) => {
  if (escrita === otra) return 1;
  if (escrita.length >= 3 && otra.startsWith(escrita)) return 0.6 + 0.3 * (escrita.length / otra.length);
  if (mismoGrupo(escrita, otra)) return 0.7;
  const largo = Math.min(escrita.length, otra.length);
  if (largo < 4 || Math.abs(escrita.length - otra.length) > 2) return 0;
  const d = distanciaEdicion(escrita, otra);
  if (d === 1) return 0.75;
  // Dos letras cambiadas de lugar ("fatcura") o dos errores en una palabra larga.
  if (d === 2 && (largo >= 7 || [...escrita].sort().join('') === [...otra].sort().join(''))) return 0.6;
  return 0;
};

// ── Lo que se puede buscar ──────────────────────────────────────────────────
// La app del celular y su asistente no van en el buscador de la computadora.
const AFUERA = ['celu'];
const limpio = (t) => t.split(/[:(]/)[0].trim();

const entradas = PANTALLAS.filter((p) => !AFUERA.includes(p.id)).flatMap((p) => {
  const base = { ruta: p.ruta, pantalla: p.nombre, pantallaId: p.id };
  const sueltas = [...p.consultas, ...p.aMano].map((t) => {
    const extra = Object.entries(p.seBusca || {}).find(([k]) => t.startsWith(k))?.[1] || {};
    return { ...base, id: `${p.id}:${t}`, tipo: p.aMano.includes(t) ? 'hacer' : 'ver', nombre: limpio(t), que: t === limpio(t) ? '' : t, decir: extra.decir || [], ir: extra.ir || [], puede: (per) => puedeVer(p, per) };
  });
  return [
    { ...base, id: p.id, tipo: 'pantalla', nombre: p.nombre, que: p.que, decir: p.decir || [], ir: [], puede: (per) => puedeVer(p, per) },
    ...p.acciones.map((a) => ({ ...base, id: a.id, tipo: 'hacer', nombre: a.nombre, que: a.que, decir: a.decir || [], ir: a.ir || [], puede: (per) => puedeVer(p, per) && puedeHacer(a, per) })),
    ...sueltas,
  ];
});

const indice = entradas.map((e) => {
  const frases = [e.nombre, ...e.decir].map(raices);
  const literales = [e.nombre, ...e.decir].map((t) => palabras(t).join(' '));
  const donde = new Map(); // raíz → cuánto vale encontrarla acá
  const anotar = (lista, peso) => lista.forEach((r) => donde.set(r, Math.max(peso, donde.get(r) || 0)));
  anotar(raices(e.pantalla), 0.4);
  anotar(raices(e.que), 0.45);
  frases.slice(1).forEach((f) => anotar(f, 0.9));
  anotar(frases[0], 1);
  return { e, frases, literales, donde, borra: frases[0].some((r) => esDe(r, BORRA)) };
});

const enCuantas = new Map();
indice.forEach(({ donde }) => donde.forEach((_, r) => enCuantas.set(r, (enCuantas.get(r) || 0) + 1)));
const VOCABULARIO = [...enCuantas.keys()];
const rareza = (r) => Math.log(1 + indice.length / (enCuantas.get(r) || 1));

const MINIMO = 0.5; // de acá para arriba es una respuesta; abajo, "quizás buscabas"
const quien = (acceso) => (!acceso || !acceso.listo || acceso.esGerente ? ['gerente'] : acceso.permisos || []);

const buscarSinMemoria = (texto, visibles) => {
  const escritas = raices(texto).map((r) => {
    // Las palabras del árbol a las que se parece. Lo que no se parece a nada (un nombre, un número) se deja afuera.
    const cerca = VOCABULARIO.map((v) => [v, parecido(r, v)]).filter(([, p]) => p > 0);
    const mejor = Math.max(0, ...cerca.map(([, p]) => p));
    // Si la palabra existe tal cual, no se la toma por un error de tipeo de otra ("pesar" / "pasar").
    const sirven = new Map(mejor === 1 ? cerca.filter(([v, p]) => p === 1 || mismoGrupo(r, v) || v.startsWith(r)) : cerca);
    const pesa = sirven.size ? Math.max(...[...sirven].filter(([, p]) => p === mejor).map(([v]) => rareza(v))) : 0;
    return { sirven, pesa, borra: esDe(r, BORRA) };
  }).filter((x) => x.pesa);
  if (!escritas.length) return [];
  const total = escritas.reduce((t, x) => t + x.pesa, 0);
  const tuyas = palabras(texto);
  const tal = tuyas.join(' ');
  const quiereBorrar = escritas.some((x) => x.borra);

  return visibles.map(({ e, frases, literales, donde, borra }) => {
    const cubre = escritas.reduce((t, x) => {
      let mejor = 0;
      x.sirven.forEach((p, v) => { const d = donde.get(v); if (d) mejor = Math.max(mejor, p * d); });
      return t + mejor * x.pesa;
    }, 0) / total;
    if (!cubre) return { e, puntos: 0 };
    // Qué tan cerca está de alguna de las frases, contando también lo que a la frase le sobra.
    const frase = Math.max(...frases.map((f, i) => {
      if (!f.length) return 0;
      const suya = f.reduce((t, r) => t + rareza(r), 0);
      const deLaFrase = f.reduce((t, r) => t + rareza(r) * Math.max(0, ...escritas.map((x) => x.sirven.get(r) || 0)), 0) / suya;
      const deLoEscrito = escritas.reduce((t, x) => t + x.pesa * Math.max(0, ...f.map((r) => x.sirven.get(r) || 0)), 0) / total;
      return deLaFrase + deLoEscrito ? (2 * deLaFrase * deLoEscrito) / (deLaFrase + deLoEscrito) * (i ? 0.97 : 1) : 0;
    }));
    let puntos = 0.5 * cubre + 0.5 * frase;
    if (borra && !quiereBorrar) puntos *= 0.8; // borrar nunca sale primero si no se lo pidió
    // Una palabra suelta ("cheques") es más un lugar que algo para hacer.
    if (e.tipo === 'pantalla') puntos *= escritas.length === 1 && frases[0].some((r) => escritas[0].sirven.has(r)) ? 1.3 : 1.03;
    // Desempata por las palabritas ("me pagaron" no es "le pagué").
    puntos += 0.08 * Math.max(...literales.map((l) => { const w = l.split(' '); return w.filter((x) => tuyas.includes(x)).length / Math.max(w.length, tuyas.length); }));
    if (literales.includes(tal)) puntos += 1; // está escrito igual: gana siempre
    return { e, puntos };
  }).filter((x) => x.puntos > 0.15).sort((a, b) => b.puntos - a.puntos || a.e.nombre.localeCompare(b.e.nombre, 'es'));
};

/**
 * Busca en el árbol lo que la persona puede hacer. `tipo`: 'hacer', 'ver', 'pantalla' o nada para todo.
 * Devuelve { resultados, seguro }. `seguro` en false: no hay nada claro y son las opciones más cercanas.
 * Sin texto, devuelve todo lo que se puede hacer, en el orden del árbol.
 */
export const buscarAccion = (texto, { acceso, tipo } = {}) => {
  const permisos = quien(acceso);
  const visibles = indice.filter(({ e }) => (!tipo || e.tipo === tipo) && e.puede(permisos));
  if (!String(texto || '').trim()) return { resultados: visibles.map((x) => x.e), seguro: true };
  const orden = buscarSinMemoria(texto, visibles);
  const mejor = orden[0]?.puntos || 0;
  if (mejor >= MINIMO) return { resultados: orden.filter((x) => x.puntos >= mejor * 0.45).map((x) => x.e), seguro: true };
  if (orden.length) return { resultados: orden.slice(0, 6).map((x) => x.e), seguro: false };
  // Ni una palabra conocida: se ofrecen las pantallas, para que siempre haya por dónde seguir.
  return { resultados: indice.filter(({ e }) => e.tipo === 'pantalla' && e.puede(permisos)).map((x) => x.e), seguro: false };
};

export const entradaPorId = (id, acceso) => entradas.find((e) => e.id === id && e.puede(quien(acceso))) || null;
