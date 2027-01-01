// Vendedores: de quién es cada cliente (su cartera) y por dónde salió cada venta (el canal). No toca Firebase: se prueba solo.
// Un cliente tiene UN solo vendedor (`vendedorId` en su ficha) y un canal de siempre (`canal`). Las etiquetas y los grupos son otra cosa.
// Al hacer una boleta se le copian el vendedor y el canal: si después el cliente cambia de vendedor, lo ya vendido no se mueve.
import { esConsumidorFinal } from './consumidorFinal';
import { normalizarNombre } from './nombres';

export const CANALES = { reparto: 'Reparto', local: 'Local' };
/** De dónde sale lo que vende y de quién es lo que gana. Lo usa la cuenta de ganancias. */
export const MERCADERIA = { trinidad: 'De La Trinidad, al costo', afuera: 'La compra afuera' };
export const GANANCIA = { negocio: 'Es del negocio', suya: 'Es suya, aparte' };

/** La casa: siempre está, no se cambia ni se quita. */
export const LA_TRINIDAD = { id: 'trinidad', nombre: 'La Trinidad', mercaderia: 'trinidad', ganancia: 'negocio', color: '#2a78a8', fijo: true };
// Colores que se distinguen entre vecinos (también con daltonismo). Igual va siempre el nombre al lado.
const COLORES = ['#b7892b', '#7a4fa3', '#1f8a5f', '#c0503a'];
const COLOR_DE_MAS = '#3b4a58';
export const COLOR_SIN_VENDEDOR = '#7d8a96';
/** Valor de los filtros para "no tiene". */
export const SIN_VENDEDOR = 'sin';

/** La lista guardada en `pedidos_config/vendedores`, con La Trinidad primero y un color fijo para cada uno (por orden de alta). */
export const armarVendedores = (lista = []) => [LA_TRINIDAD, ...lista.map((v, i) => ({
  ...v, mercaderia: MERCADERIA[v.mercaderia] ? v.mercaderia : 'trinidad', ganancia: GANANCIA[v.ganancia] ? v.ganancia : 'negocio',
  color: COLORES[i] || COLOR_DE_MAS,
}))];
export const vendedoresActivos = (vendedores) => vendedores.filter((v) => !v.quitado);

/** Por qué no se puede usar ese nombre, o ''. */
export const problemaNombre = (nombre, vendedores, propioId = null) => {
  const clave = normalizarNombre(nombre);
  if (!clave) return 'Escribí el nombre del vendedor.';
  if (clave === SIN_VENDEDOR || clave === 'sin vendedor' || clave === 'ninguno') return 'Ese nombre no se puede usar.';
  return vendedoresActivos(vendedores).some((v) => v.id !== propioId && normalizarNombre(v.nombre) === clave) ? `Ya hay un vendedor que se llama ${String(nombre).trim()}.` : '';
};

/** Por dónde compra siempre este cliente. El Consumidor final es el público del local; al resto se le lleva, salvo que su ficha diga otra cosa. */
export const canalHabitual = (cliente) => {
  if (esConsumidorFinal(cliente)) return 'local';
  return CANALES[cliente?.canal] ? cliente.canal : 'reparto';
};

/** Lo que se copia en una boleta nueva. `enReparto`: el pedido va en un reparto, o la boleta vino de Mi Reparto. */
export const selloDeVenta = ({ cliente, enReparto = false }) => ({
  vendedorId: cliente?.vendedorId || null,
  canal: enReparto ? 'reparto' : canalHabitual(cliente),
});

/** El vendedor y el canal de una boleta: los que tiene copiados o, si es de antes, los de la ficha del cliente hoy. */
export const ventaDe = (boleta, cliente) => ({
  vendedorId: boleta?.vendedorId || cliente?.vendedorId || null,
  canal: CANALES[boleta?.canal] ? boleta.canal
    : selloDeVenta({ cliente: cliente || { nombre: boleta?.clienteNombre }, enReparto: boleta?.origen === 'reparto' }).canal,
});

/** ¿Pasa los filtros? `vendedor`: '' (todos), 'sin' o un id. `canal`: '' o el canal. */
export const coincideVenta = ({ vendedorId, canal }, filtro) => (!filtro.canal || canal === filtro.canal)
  && (!filtro.vendedor || (filtro.vendedor === SIN_VENDEDOR ? !vendedorId : vendedorId === filtro.vendedor));

/** Cuántos clientes activos tiene cada vendedor: { [id]: n, sin: n }. */
export const contarPorVendedor = (contactos = []) => contactos.reduce((n, c) => {
  if (c.activo === false || !c.roles?.cliente) return n;
  const k = c.vendedorId || SIN_VENDEDOR;
  return { ...n, [k]: (n[k] || 0) + 1 };
}, {});
