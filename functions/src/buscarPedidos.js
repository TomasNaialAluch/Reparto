// Encontrar los pedidos de un día como los nombra la gente: por número o nombre de reparto, por cliente, o por cualquiera de
// los otros nombres que tiene el cliente en su ficha ("el panero"). Lo usan el monitor del local y las vistas del celular.
import { nombreReparto } from './compartido/repartosPedidos.js';
import { normalizarNombre } from './compartido/nombres.js';

const MAX_DIA = 600;
const MAX_FICHAS = 2000;
const limpio = (x) => normalizarNombre(String(x ?? '')).trim();
/** `n` está en `x` desde el principio de una palabra: "ana" es Carnicería Ana, no Panadería. */
export const nombra = (x, n) => ` ${limpio(x)}`.includes(` ${n}`);
const textos = (x) => (Array.isArray(x) ? x : [x]).map(limpio).filter(Boolean);

/** El reparto que se nombró ("1", "reparto 1", "ciudad"). Devuelve los que coinciden. */
export const repartosQue = (repartos, dicho) => {
  const t = limpio(dicho);
  const numero = /^(?:reparto\s*)?(\d+)$/.exec(t)?.[1];
  return repartos.filter((r) => (numero ? Number(r.numero) === Number(numero) : limpio(nombreReparto(r)).includes(t)));
};

export const crearBuscadorPedidos = ({ db }) => {
  const filas = async (q) => (await q.get()).docs.map((d) => ({ id: d.id, ...d.data() }));
  const delDia = (coleccion, fecha) => filas(db.collection(coleccion).where('fecha', '==', fecha).limit(MAX_DIA));
  let fichas = null;
  const leerFichas = async () => { fichas ||= filas(db.collection('contactos').limit(MAX_FICHAS)); return fichas; };

  /** Los pedidos de quien se nombró. Las fichas (con sus otros nombres) se leen solo si el nombre no está en ningún pedido. */
  const deCliente = async (pedidos, n) => {
    const directos = pedidos.filter((p) => nombra(p.cliente, n));
    if (directos.length) return directos;
    const suyas = (await leerFichas()).filter((c) => [c.nombre, ...(c.alias || [])].some((x) => nombra(x, n)));
    return pedidos.filter((p) => suyas.some((c) => c.id === p.clienteId || limpio(c.nombre) === limpio(p.cliente)));
  };

  /** { pedidos, repartos, elegido, ids } del día, o { error, opciones } para preguntar. */
  const buscar = async ({ fecha, reparto, clientes }) => {
    const [pedidos, repartos] = await Promise.all([delDia('pedidos', fecha), delDia('pedidos_repartos', fecha)]);
    let elegido = null;
    if (limpio(reparto)) {
      const hallados = repartosQue(repartos, reparto);
      if (hallados.length !== 1) return { error: hallados.length ? 'Hay más de un reparto así. Preguntale cuál.' : 'No encuentro ese reparto ese día.', opciones: repartos.map(nombreReparto) };
      [elegido] = hallados;
    }
    const ids = [];
    for (const n of textos(clientes)) {
      const suyos = await deCliente(pedidos, n);
      const distintos = [...new Set(suyos.map((p) => p.cliente))];
      if (!distintos.length) return { error: `No hay ningún pedido de "${n}" ese día. Preguntale cuál es.`, opciones: [...new Set(pedidos.map((p) => p.cliente))].slice(0, 30) };
      const exacto = distintos.filter((c) => limpio(c) === n);
      if (distintos.length > 1 && exacto.length !== 1) return { error: `Hay varios clientes que coinciden con "${n}". Preguntale cuál es.`, opciones: distintos.slice(0, 10) };
      ids.push(...suyos.filter((p) => p.cliente === (exacto[0] || distintos[0])).map((p) => p.id));
    }
    return { pedidos, repartos, elegido, ids: [...new Set(ids)] };
  };
  return { buscar, delDia, leerFichas };
};
