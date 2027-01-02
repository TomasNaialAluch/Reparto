// Cuida que el árbol de la app (src/utils/arbolApp.js) esté completo. Si esto falla es porque se agregó una pantalla,
// una función que guarda algo o una acción y falta ponerla en el árbol: el mensaje dice cuál.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it, vi } from 'vitest';

vi.mock('firebase/app', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/auth', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/firestore', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/functions', () => import('../../demo/firebase-demo.js'));
vi.mock('firebase/storage', () => import('../../demo/firebase-demo.js'));
vi.hoisted(() => { globalThis.window ||= { location: { hostname: 'prueba' } }; });

const { ACCIONES, PANTALLAS } = await import('../utils/arbolApp');
const { EJECUTORES } = await import('./ejecutores');
const { puedeVerRuta } = await import('../utils/permisosRutas');

const SRC = join(import.meta.dirname, '..');
const archivos = (dir) => readdirSync(dir, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? archivos(join(dir, f.name)) : /\.jsx?$/.test(f.name) && !/\.test\./.test(f.name) ? [join(dir, f.name)] : []));
const relativo = (f) => f.slice(SRC.length + 1).replaceAll('\\', '/');

// Módulos de src/acciones que no guardan nada por sí mismos.
// `aparato` anota el ingreso: lo hace sola la página al entrar, no es algo que una persona pida.
const SIN_ESCRITURAS = ['ejecutores', 'lecturas', 'aparato', 'appChofer'];
// Funciones de src/acciones que no son una acción del árbol, y por qué.
const APARTE = {
  // Partes de otra acción
  'agenda.marcarAvisada': 'lo hace sola la alarma', 'boletas.ultimoNumeroEmitido': 'lectura', 'boletas.BoletaYaFacturadaError': 'aviso',
  'boletas.registrarActividad': 'registro interno', 'cheques.ultimoNumeroCheque': 'lectura', 'cheques.numerosConsecutivos': 'cuenta', 'cheques.MAX_CHEQUES_JUNTOS': 'tope',
  'contactos.buscarContactoExacto': 'búsqueda', 'contactos.actualizarPreciosProveedor': 'se guarda solo al cargar mercadería', 'contactos.agregarRol': 'es contacto_roles',
  'cortes.buscarCorteExacto': 'búsqueda', 'cortes.siguienteCodigo': 'cuenta', 'equipo.consultarChat': 'lectura', 'cuentasClientes.listarCuentas': 'lectura', 'cuentasClientes.sugerirFichas': 'lectura',
  'entregas.guardarPosicion': 'la manda sola la pantalla del chofer', 'entregas.cortarPosicion': 'la corta sola la pantalla del chofer',
  'entregas.informarVisita': 'la anota la app del chofer al llegar', 'recorridoReparto.guardarRecorrido': 'parte de reparto_dia_a_lista',
  'mensajes.descartar': 'es mensaje_descartar con uno solo', 'mensajes.registrarMensaje': 'lo anota el envío de mensajes',
  'miReparto.clienteNuevo': 'arma una fila', 'miReparto.conCobro': 'cuenta', 'miReparto.conMonto': 'cuenta', 'miReparto.clientesDeLista': 'arma filas',
  'pantalla.estaAbierta': 'lectura', 'pantalla.avisarPresencia': 'lo manda solo el monitor', 'pantalla.guardarNoticiasSacadas': 'se elige en el panel, viendo cada noticia',
  'pedidos.alternarRenglon': 'es pedido_tildar', 'pedidos.fijarKgRenglon': 'es pedido_pesar', 'pedidos.marcarResuelto': 'es pedido_entregado', 'pedidos.vincularBoleta': 'parte de pedido_a_boleta',
  'pedidos.marcarListaArmada': 'parte de reparto_dia_a_lista', 'pedidos.guardarPedidosJuntos': 'es pedido_crear y reparto_dia_crear, varios juntos desde el celular', 'pesadas.agregarItemsPesada': 'parte de pesada_cargar', 'pesadas.armarItemPesada': 'arma un renglón', 'pesadas.marcarIngresada': 'parte de pesada_ingresar',
  'saldos.calcularSaldo': 'cuenta', 'saldos.calcularTransferencia': 'cuenta', 'saldos.guardarVinculacion': 'parte de saldo_crear',
  'semana.semanaAbierta': 'lectura', 'semana.cerrarSemana': 'parte de semana_cerrar', 'semana.agregarPagoProveedor': 'parte de proveedor_pagar', 'semana.guardarEstadoPagosProveedores': 'parte de dinero_disponible',
  'asistente.preguntar': 'el chat: no guarda nada', 'asistente.preguntarEnVivo': 'el chat: no guarda nada', 'asistente.despertar': 'no guarda nada', 'asistente.interpretar': 'pasa un audio a texto: no guarda nada', 'semana.pagosDeBoleta': 'arma los pagos', 'semana.getConfiguracionesUsuario': 'lectura', 'zonas.nuevoIdParada': 'arma un id',
  'ventasOperario.clientesParaVender': 'lectura', 'ventasOperario.fichaDeVenta': 'lectura', 'ventasOperario.nuevoIdVenta': 'arma un id', 'ventasOperario.mandarVenta': 'la manda el operario, que no tiene asistente',
  'ventasOperario.aprobarVenta': 'el gerente la revisa en su pantalla, viendo kilos y precios',
  // Se hacen a mano (dicho en `aMano` de su pantalla)
  'arranque.traerDatos': 'lectura', 'arranque.leerEstado': 'lectura', 'arranque.armarCopia': 'lectura', 'arranque.guardarCorreccion': 'se corrige viendo la lista',
  'arranque.guardarBorrador': 'se corrige viendo la lista', 'arranque.arrancar': 'hay que revisar la lista entera antes', 'arranque.deshacer': 'hay que ver qué se saca antes',
  'equipo.crearPersona': 'lleva una clave: no se escribe en el chat', 'equipo.enviarPorWhatsApp': 'los comprobantes van por el chat de La Trinidad', 'equipo.listarAparatos': 'lectura', 'equipo.cerrarAparato': 'hay que ver cuál es antes de cerrarlo', 'equipo.guardarInicio': 'se acomoda arrastrando',
  'zonas.crearZona': 'se dibuja en el mapa', 'bot.guardarConexion': 'trámite con WhatsApp', 'cheques.importarCheques': 'sale de un Excel',
  'vendedores.leerVendedores': 'lectura',
  'tablas.reordenarColumnas': 'se arrastra', 'tablas.reordenarFilas': 'se arrastra',
};
// Archivos fuera de src/acciones que escriben o llaman al servidor, y por qué está bien.
const FUERA = {
  'firebase/hooks.js': 'memoria de la pantalla /asistente (favoritos y correcciones)', 'components/escritorio/ChatIA.jsx': 'el chat habla con el servidor',
  'components/asistente/useMotor.js': 'elige el motor del chat', 'hooks/useEstadoWhatsApp.js': 'pregunta el estado',
  'components/fab/themes/boca/bocaCache.js': 'guarda el próximo partido', 'components/fab/themes/mundial/mundialCache.js': 'guarda el próximo partido',
};

const modulos = {};
Object.entries(import.meta.glob(['./*.js', '!./*.test.js'], { eager: true })).forEach(([f, m]) => {
  const nombre = f.slice(2, -3);
  if (!SIN_ESCRITURAS.includes(nombre)) modulos[nombre] = m;
});
const HERRAMIENTAS = ['agente.js', 'src/pantallaAsistente.js'].flatMap((f) => [...readFileSync(join(SRC, '../functions', f), 'utf8').matchAll(/name: '(\w+)'/g)].map((m) => m[1]));

describe('árbol de la app', () => {
  it('tiene todas las pantallas', () => {
    const rutas = [...readFileSync(join(SRC, 'App.jsx'), 'utf8').matchAll(/<Route\s+path="([^"]+)"/g)].map((m) => m[1]);
    expect(rutas.length).toBeGreaterThan(15);
    const enArbol = PANTALLAS.flatMap((p) => [p.ruta, ...(p.otras || [])]);
    expect(rutas.filter((r) => !enArbol.includes(r)), 'pantallas de App.jsx que faltan en src/utils/arbolApp.js').toEqual([]);
    expect(enArbol.filter((r) => !rutas.includes(r)), 'pantallas del árbol que ya no existen en App.jsx').toEqual([]);
  });

  it('tiene todas las funciones que guardan algo', () => {
    const existen = Object.entries(modulos).flatMap(([m, x]) => Object.keys(x).map((f) => `${m}.${f}`));
    const usadas = ACCIONES.map((a) => a.funcion);
    expect(existen.filter((f) => !usadas.includes(f) && !APARTE[f]), 'funciones de src/acciones sin acción en el árbol').toEqual([]);
    expect(usadas.filter((f) => !existen.includes(f)), 'acciones que nombran una función que no existe').toEqual([]);
    expect(Object.keys(APARTE).filter((f) => !existen.includes(f)), 'excepciones que sobran').toEqual([]);
  });

  it('no deja que una pantalla guarde por su cuenta', () => {
    const escribe = /\b(addDoc|setDoc|updateDoc|deleteDoc|writeBatch|runTransaction|httpsCallable)\(/;
    const sueltas = archivos(SRC).filter((f) => !relativo(f).startsWith('acciones/') && escribe.test(readFileSync(f, 'utf8'))).map(relativo);
    expect(sueltas.filter((f) => !FUERA[f]), 'estos archivos escriben en la base: pasalo a src/acciones y al árbol').toEqual([]);
  });

  it('cada acción se puede hacer: con su herramienta o con su ejecutor', () => {
    expect(ACCIONES.filter((a) => (a.herramienta ? !HERRAMIENTAS.includes(a.herramienta) : !EJECUTORES[a.id])).map((a) => a.id), 'acciones sin ejecutor (src/acciones/ejecutores.js) o herramienta').toEqual([]);
    expect(Object.keys(EJECUTORES).filter((id) => !ACCIONES.some((a) => a.id === id && !a.herramienta)), 'ejecutores sin acción en el árbol').toEqual([]);
  });

  it('está bien armado', () => {
    const ids = [...ACCIONES.map((a) => a.id)];
    expect(new Set(ids).size).toBe(ids.length);
    const pantallas = PANTALLAS.map((p) => p.id);
    expect(PANTALLAS.flatMap((p) => p.lleva).filter((l) => !pantallas.includes(l)), 'pantallas a las que lleva y no existen').toEqual([]);
    ACCIONES.forEach((a) => {
      const claves = a.campos.map((c) => c.k);
      expect(new Set(claves).size, `${a.id}: datos repetidos`).toBe(claves.length);
      (a.algunoDe || []).forEach((k) => expect(claves, a.id).toContain(k));
      a.campos.filter((c) => c.tipo === 'item').forEach((c) => expect(['semana', 'recorrido', ...claves], `${a.id}: de dónde sale ${c.k}`).toContain(c.en.split('.')[0]));
      // Borrar o anular siempre avisa que no se deshace.
      if (/_(borrar|anular|quitar_renglon|vaciar)$/.test(a.id)) expect(a.irreversible, `${a.id}: falta decir que no se puede deshacer`).toBeTruthy();
    });
  });

  it('pide los mismos permisos que la página', () => {
    PANTALLAS.filter((p) => p.id !== 'inicio').forEach((p) => ['facturar', 'kilos', 'reparto', 'chofer'].forEach((per) => {
      expect((p.permiso || []).includes(per), `${p.ruta} con permiso ${per}`).toBe(puedeVerRuta(p.ruta, { permisos: [per] }));
    }));
  });
});
