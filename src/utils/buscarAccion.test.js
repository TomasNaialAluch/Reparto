// Frases como las diría alguien del negocio y lo que tiene que salir PRIMERO en el buscador de la lupita.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { buscarAccion } from './buscarAccion';
import { ACCIONES, PANTALLAS } from './arbolApp';

const GERENTE = { listo: true, esGerente: true, permisos: [] };
const ids = (t, op = {}) => buscarAccion(t, { acceso: GERENTE, ...op }).resultados.map((r) => r.id);

// Estas frases no están escritas así en el árbol: prueban que no haga falta ser literal.
const FRASES = {
  'factura nueva': 'factura_manual',
  'quiero hacer una factura': 'factura_manual',
  'nesesito aser una fatcura': 'factura_manual',
  'facturar las boletas de Pérez': 'factura_emitir',
  'nota de credito': 'factura_anular',
  'boleta nueva para Carnicería Panero': 'boleta_crear',
  'le vendi carne a un cliente': 'boleta_crear',
  'cargar cheque': 'cheque_crear',
  'cargar cheqe': 'cheque_crear',
  'me dieron un cheque de 50000': 'cheque_crear',
  'le pase un cheque al proveedor': 'cheque_entregar',
  'cobrarle a un cliente': 'lista_cobrar',
  'me pagaron': 'lista_cobrar',
  'cuánto me debe': 'hoy:Quién debe plata',
  'quienes me deben plata': 'hoy:Quién debe plata',
  'mandaron una transferencia': 'transferencia_crear',
  'le di un adelanto a Juan': 'adelanto_agregar',
  'un empleado me pidió plata': 'adelanto_agregar',
  'faltó Martín': 'empleado_dias',
  'cargue nafta': 'gasto_agregar',
  'pague la luz': 'gasto_agregar',
  'le pagué al proveedor': 'proveedor_pagar',
  'llego el camion con mercaderia': 'pesada_cargar',
  'anotar un pedido': 'pedido_crear',
  'cancelar pedido': 'pedido_borrar',
  'agregar cliente': 'contacto_crear',
  'dar de alta un proveedor': 'contacto_crear',
  'cambiar telefono de un cliente': 'contacto_corregir',
  'un cliente está repetido': 'contacto_fusionar',
  'cargar el cuit': 'contacto_fiscal',
  'subir el precio a un cliente': 'precio_cliente',
  'cambiar precios del bot': 'bot_precio',
  'hacer una oferta': 'promo_crear',
  'cerrar la semana': 'semana_cerrar',
  'cuanto gane esta semana': 'balance',
  'contar billetes': 'contador',
  'dolar': 'dolar',
  'mapa': 'zonas',
  'dónde está la camioneta': 'entregas:Dónde está la camioneta',
  'poner una alarma': 'tarea_crear',
  'crear un usuario para un empleado': 'equipo:Agregar una persona o cambiarle la clave: las claves no se escriben en el chat, quedarían guardadas en la charla',
  'cambiar la contraseña': 'equipo:Agregar una persona o cambiarle la clave: las claves no se escriben en el chat, quedarían guardadas en la charla',
  'imprimir una factura': 'facturacion:Imprimir o bajar el comprobante',
  'preste plata a un amigo': 'deuda_movimiento',
  'fiarle a alguien': 'cuenta_agregar',
  'cuanta carne hay en la camara': 'stock_contar',
  // Otra tanda, escrita después de ajustar el buscador, para ver que no ande solo con las de arriba.
  'eliminar un cheque': 'cheque_borrar',
  'me equivoque en una boleta': 'boleta_corregir',
  'anular boleta': 'boleta_anular',
  'pagarle a Swift': 'proveedor_pagar',
  'cargar chorizos': 'embutidos_agregar',
  'poner el sueldo de Carlos': 'empleado_sueldo',
  'mandar la factura por wasap': 'facturacion:Mandarlo por WhatsApp',
  'comparar proveedores': 'lista_precios:Quién tiene más barato un corte',
  'agregar un corte nuevo': 'corte_crear',
  'cliente que no compra mas': 'contacto_archivar',
  'mejor camino para repartir': 'zonas:Pedirle a Google el mejor orden',
  'el bot contesta cualquier cosa': 'faq_cambiar',
  'sacar a un cliente del recorrido': 'recorrido_quitar',
  'cambiar el orden del reparto': 'recorrido_ordenar',
  'nuevo proveedor': 'contacto_crear',
  'cuanto le debo al proveedor': 'saldo_proveedores',
  'despedi a un empleado': 'equipo_bloquear',
  'compre mercaderia': 'mercaderia_agregar',
};

describe('buscador de acciones', () => {
  it.each(Object.entries(FRASES))('"%s"', (frase, id) => {
    const r = ids(frase);
    expect(r[0], `salió: ${r.slice(0, 5).join(', ')}`).toBe(id);
  });

  it('una palabra sola trae su pantalla primero', () => {
    expect(ids('facturación')[0]).toBe('facturacion');
    expect(ids('cheques')[0]).toBe('cheques');
    expect(ids('pedidos')[0]).toBe('pedidos');
    expect(ids('balance')[0]).toBe('balance');
  });

  it('va encontrando mientras se escribe', () => {
    expect(ids('cheq')[0]).toBe('cheques');
    expect(ids('nueva fact').slice(0, 3)).toContain('factura_manual');
  });

  it('nunca pone primero algo que borra si no se lo pidieron', () => {
    ['boleta', 'factura', 'cheque', 'cliente', 'gasto', 'pedido', 'proveedor', 'corte'].forEach((t) => {
      expect(buscarAccion(t, { acceso: GERENTE }).resultados[0].nombre, t).not.toMatch(/^(Borrar|Quitar|Anular|Sacar|Archivar)/);
    });
  });

  it('si no está claro, ofrece lo más cercano en vez de nada', () => {
    ['xyzzy', 'quiero ir a la luna', '12345', '???'].forEach((t) => {
      const r = buscarAccion(t, { acceso: GERENTE });
      expect(r.resultados.length, t).toBeGreaterThan(0);
      expect(r.seguro, t).toBe(false);
    });
  });

  it('muestra solo lo que esa persona puede hacer', () => {
    const chofer = { listo: true, esGerente: false, permisos: ['chofer'] };
    const factura = { listo: true, esGerente: false, permisos: ['facturar'] };
    expect(buscarAccion('factura nueva', { acceso: factura }).resultados[0].id).toBe('factura_manual');
    ['factura nueva', 'cerrar la semana', 'sueldos', 'permisos', ''].forEach((t) => {
      buscarAccion(t, { acceso: chofer }).resultados.forEach((r) => expect(['inicio', 'chofer'], `${t}: ${r.id}`).toContain(r.pantallaId));
    });
    expect(buscarAccion('sueldo', { acceso: factura }).resultados.map((r) => r.id)).not.toContain('empleado_sueldo');
  });
});

describe('el árbol le alcanza al buscador', () => {
  it('toda acción y toda pantalla dice de qué otras formas se la pide', () => {
    expect(ACCIONES.filter((a) => !a.decir?.length).map((a) => a.id), 'acciones sin `decir`').toEqual([]);
    expect(PANTALLAS.filter((p) => !p.decir?.length && p.id !== 'celu').map((p) => p.id), 'pantallas sin `decir`').toEqual([]);
  });

  it('cada acción sale entre las primeras cuando se la llama por su nombre', () => {
    expect(ACCIONES.filter((a) => !ids(a.nombre).slice(0, 3).includes(a.id)).map((a) => a.id)).toEqual([]);
  });

  it('`seBusca` nombra algo que existe', () => {
    PANTALLAS.forEach((p) => Object.keys(p.seBusca || {}).forEach((k) => {
      expect([...p.consultas, ...p.aMano].some((t) => t.startsWith(k)), `${p.id}: ${k}`).toBe(true);
    }));
  });

  it('cada marca `ir` existe en alguna pantalla', () => {
    const src = join(import.meta.dirname, '..');
    const archivos = (d) => readdirSync(d, { withFileTypes: true }).flatMap((f) => (f.isDirectory() ? archivos(join(d, f.name)) : f.name.endsWith('.jsx') ? [join(d, f.name)] : []));
    const texto = archivos(src).map((f) => readFileSync(f, 'utf8')).join('\n');
    const fijas = [...texto.matchAll(/data-ir="([^"]+)"/g)].map((m) => m[1]);
    const armadas = [...texto.matchAll(/data-ir=\{`([\w-]+)\$\{[^}]+\}`\}/g)].map((m) => m[1]);
    const usadas = [...ACCIONES.flatMap((a) => a.ir || []), ...PANTALLAS.flatMap((p) => Object.values(p.seBusca || {}).flatMap((x) => x.ir))];
    expect(usadas.length).toBeGreaterThan(100);
    expect(usadas.filter((k) => !fijas.includes(k) && !armadas.some((a) => k.startsWith(a)))).toEqual([]);
  });
});
