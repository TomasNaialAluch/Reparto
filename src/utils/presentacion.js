// El modo publicidad de la segunda pantalla: qué se cuenta, en qué orden y con qué palabras. Lógica pura.
// Los textos fijos tienen su grabación en src/assets/pantalla/voz/<id>.mp3. Si se cambia un texto hay que regrabarlo.
// Rosita, los años y la calidad salen de lo que ya dicen las páginas de La Trinidad y de Rosita: no agregar datos sin confirmar.

export const DIRECCION_WEB = 'frigorificolatrinidad.com.ar';
export const DIRECCION_ROSITA = 'rosita-lista.web.app';

/** Las partes que se prenden y apagan desde el panel. `inicial: false` = todavía no está publicado. */
export const PARTES = [
  { id: 'pagina', titulo: 'La página: QR, chat y cómo pedir', inicial: true },
  { id: 'cuenta', titulo: 'Crear la cuenta y ver los comprobantes', inicial: false, nota: 'prendela cuando se publique "Mi cuenta"' },
  { id: 'seguimiento', titulo: 'Seguir el pedido en el mapa', inicial: false, nota: 'prendela cuando se publiquen las cuentas y la app de choferes' },
  { id: 'calidad', titulo: 'La historia y la calidad de las carnes', inicial: true },
  { id: 'rosita', titulo: 'Rosita, para ventas minoristas', inicial: true },
  { id: 'clima', titulo: 'Clima de la semana', inicial: true },
  { id: 'dolar', titulo: 'Dólar', inicial: true },
  { id: 'noticias_carne', titulo: 'Noticias de la carne', inicial: true },
  { id: 'noticias_generales', titulo: 'Noticias de economía y gobierno', inicial: true },
];

// `toque`: dónde se toca en la captura del celular, en % (x, y). `img`: archivo de src/assets/pantalla.
export const ESCENAS = [
  { id: 'qr', parte: 'pagina', tipo: 'qr', titulo: 'Hacé tu pedido desde el celular',
    texto: '¿Sabías que podés hacer tu pedido desde el celular? Abrí la cámara, enfocá este código QR, y entrá a la página de La Trinidad.' },
  { id: 'pagina', parte: 'pagina', tipo: 'celular', titulo: 'Así se ve en tu teléfono',
    texto: 'Así se ve en tu teléfono. Abajo vas a encontrar un botón grande que dice: Hacé tu pedido. Tocalo y se abre el chat.',
    pasos: [{ img: 'web-inicio', toque: [50, 94] }, { img: 'web-chat1' }] },
  { id: 'chat', parte: 'pagina', tipo: 'celular', titulo: 'Pedí como si hablaras con alguien',
    texto: 'Elegí hacer un pedido y escribí lo que necesitás, como si le hablaras a una persona. Por ejemplo: diez kilos de bondiola y cinco de pechito.',
    pasos: [{ img: 'web-chat1', toque: [43, 23.5] }, { img: 'web-chat2', toque: [91.5, 93] }] },
  { id: 'pedido', parte: 'pagina', tipo: 'celular', titulo: 'El chat lo anota y te lo repite',
    texto: 'El chat lo anota y te pregunta si está completo. Y si necesitás un presupuesto, dejá tus datos y te contactamos.',
    pasos: [{ img: 'web-chat3', toque: [29, 74] }, { img: 'web-chat1', toque: [43, 34.7] }] },
  { id: 'cuenta', parte: 'cuenta', tipo: 'celular', titulo: 'Creá tu cuenta',
    texto: 'También podés tener tu cuenta. Tocá Mi cuenta, y entrá con Google, o con tu mail y una clave.',
    pasos: [{ img: 'cuenta-entrar', toque: [88, 9] }, { img: 'cuenta-entrar', toque: [50, 30] }] },
  { id: 'registro', parte: 'cuenta', tipo: 'celular', titulo: 'Cuatro preguntas y listo',
    texto: 'Son cuatro preguntas cortas: tu nombre, tu local, la dirección y el teléfono. Después nosotros confirmamos tu local, y mientras tanto ya podés pedir.',
    pasos: [{ img: 'cuenta-registro', toque: [50, 36.7] }, { img: 'cuenta-confirmando' }] },
  { id: 'comprobantes', parte: 'cuenta', tipo: 'celular', titulo: 'Tus comprobantes, siempre a mano',
    texto: 'En tu cuenta están tus pedidos y tus comprobantes. Los abrís cuando querés y los guardás en el celular, sin andar buscando papeles.',
    pasos: [{ img: 'cuenta-inicio', toque: [50, 67] }, { img: 'cuenta-comprobantes', toque: [50, 62] }, { img: 'cuenta-comprobante' }] },
  { id: 'seguimiento', parte: 'seguimiento', tipo: 'celular', titulo: 'Seguí tu pedido',
    texto: 'El día del reparto, podés ver por dónde viene tu pedido. Mirás la camioneta en el mapa, y así sabés cuándo recibirla.',
    pasos: [{ img: 'cuenta-pedidos', toque: [50, 61] }] },
  { id: 'historia', parte: 'calidad', tipo: 'fotos', titulo: 'Más de 50 años en la carne',
    texto: 'Somos una familia con más de cincuenta años de experiencia en la carne. Empezamos repartiendo a caballo, y hoy seguimos acá, en Mataderos.',
    fotos: ['foto-camion', 'foto-mostrador', 'foto-frente'] },
  { id: 'calidad', parte: 'calidad', tipo: 'productos', titulo: 'Carnes de la más alta calidad',
    texto: 'Trabajamos con carnes de la más alta calidad. Tenemos bondiola, pechito, carré, matambrito y solomillo. Y también chorizos y morcillas.',
    productos: [['p-bondiola', 'Bondiola'], ['p-pechito', 'Pechito'], ['p-carre', 'Carré'], ['p-matambrito', 'Matambrito'], ['p-solomillo', 'Solomillo'],
      ['p-ribs', 'Ribs'], ['p-chorizo-mezcla', 'Chorizo'], ['p-morcilla-rosca', 'Morcilla'], ['p-salchicha-fresca', 'Salchicha fresca']] },
  { id: 'rosita', parte: 'rosita', tipo: 'rosita', titulo: '¿Es para tu casa?',
    texto: 'Para tu casa, está Rosita, nuestra carnicería. Elegís los cortes y las cantidades, y mandás el pedido por WhatsApp.',
    pasos: [{ img: 'rosita', toque: [50, 84] }] },
];
const sinTildes = (t) => String(t || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
/** La foto de un corte por su nombre ("Bondiola s/hueso" → bondiola). Sin foto propia, nada: no se pone la de otro. */
export const fotoDeCorte = (nombre) => {
  const n = ` ${sinTildes(nombre).replace(/[^a-z]+/g, ' ')} `;
  return ESCENAS.find((e) => e.id === 'calidad').productos.find(([, corte]) => n.includes(` ${sinTildes(corte)} `))?.[0] || '';
};
const CIERRE = { id: 'cierre', parte: 'pagina', tipo: 'qr', titulo: 'Escaneá y hacé tu primer pedido', texto: 'Enfocá este código QR y hacé tu primer pedido. ¡Gracias por venir!' };

export const partesIniciales = () => Object.fromEntries(PARTES.map((p) => [p.id, p.inicial]));
export const normalizarPartes = (g) => Object.fromEntries(PARTES.map((p) => [p.id, typeof g?.[p.id] === 'boolean' ? g[p.id] : p.inicial]));

const HORA = 3600e3;
/** Fecha AAAA-MM-DD en Argentina. */
export const diaArgentina = (ms) => new Date(ms - 3 * HORA).toISOString().slice(0, 10);
const DIAS = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];
export const nombreDia = (fecha) => DIAS[new Date(`${fecha}T12:00:00Z`).getUTCDay()];

/**
 * Clima: con sol hoy, la voz lo comenta. Si llueve o está nublado se muestra igual, como un dato más, sin voz.
 * Con datos de hace más de 18 horas, o sin el día de hoy, no aparece.
 */
export const escenaClima = (clima, ahora) => {
  if (!clima || !(ahora - clima.generado < 18 * HORA)) return null;
  const hoy = diaArgentina(ahora);
  const dias = (clima.dias || []).filter((d) => d.fecha >= hoy && Number.isFinite(d.max) && Number.isFinite(d.min)).slice(0, 6);
  if (dias.length < 3 || dias[0].fecha !== hoy) return null;
  let texto = '';
  if (dias[0].estado === 'sol') {
    texto = `¡Qué lindo día! Hoy está soleado, con una máxima de ${Math.round(dias[0].max)} grados.`;
    const finde = dias.slice(1).find((d) => ['sábado', 'domingo'].includes(nombreDia(d.fecha)) && d.estado === 'sol');
    if (finde) texto += ` Y el ${nombreDia(finde.fecha)} también viene con sol: ideal para un asado.`;
  }
  return { id: 'clima', parte: 'clima', tipo: 'clima', titulo: 'El clima de la semana', texto, dias, hoy };
};

/** Dólar oficial y blue, sin voz. Si el dato tiene más de 4 días (fin de semana largo), no aparece. */
export const escenaDolar = (dolar, ahora) => {
  const filas = (dolar || []).filter((d) => ['oficial', 'blue'].includes(d.casa) && Number(d.venta) > 0 && Number(d.compra) > 0
    && ahora - Date.parse(d.fechaActualizacion) < 96 * HORA);
  return filas.some((d) => d.casa === 'oficial') ? { id: 'dolar', parte: 'dolar', tipo: 'dolar', titulo: 'El dólar', texto: '', filas } : null;
};

/** Una escena por noticia de hoy, sin las que se sacaron desde el panel. */
export const escenasNoticias = (noticias, ocultas, ahora) => {
  if (!noticias || noticias.fecha !== diaArgentina(ahora)) return [];
  const fuera = new Set(ocultas || []);
  return (noticias.items || []).filter((n) => n.titulo && n.resumen && n.fuente && !fuera.has(n.id)).map((n) => ({
    id: `noticia-${n.id}`, parte: n.tema === 'carne' ? 'noticias_carne' : 'noticias_generales', tipo: 'noticia',
    titulo: n.titulo, resumen: n.resumen, fuente: n.fuente, publicada: n.publicada, tema: n.tema,
    texto: `${n.resumen} Lo informó ${n.fuente}.`,
  }));
};

/** Todo lo que se cuenta en una vuelta, en orden. */
export const armarPresentacion = (partes, { clima, noticias, ocultas, dolar } = {}, ahora = Date.now()) => {
  const p = normalizarPartes(partes);
  const lista = [
    ...ESCENAS, escenaClima(clima, ahora), escenaDolar(dolar, ahora), ...escenasNoticias(noticias, ocultas, ahora),
  ].filter((e) => e && p[e.parte]);
  return p.pagina && lista.length > 4 ? [...lista, CIERRE] : lista;
};

/** Cuánto queda una escena cuando no habla: lo que se tarda en leerla. */
export const segundosDeLectura = (escena) => {
  if (escena.tipo === 'clima' || escena.tipo === 'dolar') return 10;
  return Math.min(16, Math.max(7, Math.round(escena.texto.split(/\s+/).length / 2.3)));
};

export const CADA_CUANTO = [[0, 'Todo el tiempo'], [5, 'Cada 5 minutos'], [10, 'Cada 10 minutos'], [15, 'Cada 15 minutos'], [30, 'Cada media hora'], [60, 'Una vez por hora']];

/** ¿A esta vuelta le toca hablar? */
export const leTocaHablar = ({ vozPublicidad, cadaMin }, ultima, ahora) => vozPublicidad && (!ultima || ahora - ultima >= cadaMin * 60e3);
