import { describe, it, expect } from 'vitest';
import {
  leerPrecio, normalizarAjustes, diapositivasQueGiran, facturaParaPantalla, lecturaCompleta, normalizarEstado,
  boletaParaPantalla, facturaVencida, textoPrecio, fraseFactura, ESTADO_INICIAL, SEGUNDOS_FACTURA,
  textosFijos,
} from './pantallaNegocio';

describe('leerPrecio', () => {
  it('acepta coma decimal y puntos de miles', () => {
    expect(leerPrecio('1.250,50')).toBe(1250.5);
    expect(leerPrecio('$ 9000')).toBe(9000);
    expect(leerPrecio(8500)).toBe(8500);
  });
  it('rechaza lo que no es un precio', () => {
    expect(leerPrecio('')).toBeNull();
    expect(leerPrecio('abc')).toBeNull();
    expect(leerPrecio(-3)).toBeNull();
  });
});

describe('normalizarAjustes', () => {
  it('sin nada guardado usa los iniciales, sin precios de ejemplo', () => {
    const a = normalizarAjustes(null);
    expect(a.precios).toEqual([]);
    expect(a.activas).toContain('bot');
    expect(a.voz).toBe(true);
  });
  it('limita los segundos, saca diapositivas desconocidas y precios rotos', () => {
    const a = normalizarAjustes({ segundos: 500, activas: ['bot', 'otra'], precios: [{ nombre: 'Asado', precio: '9.000' }, { nombre: '', precio: 1 }, { nombre: 'X', precio: 'zz' }] });
    expect(a.segundos).toBe(60);
    expect(a.activas).toEqual(['bot']);
    expect(a.precios).toHaveLength(1);
    expect(a.precios[0].precio).toBe(9000);
  });
});

describe('diapositivasQueGiran', () => {
  it('"precios" no gira si no hay precios cargados', () => {
    expect(diapositivasQueGiran({ activas: ['precios', 'bot'] })).toEqual(['bot']);
    expect(diapositivasQueGiran({ activas: ['precios', 'bot'], precios: [{ nombre: 'A', precio: 1 }] })).toEqual(['precios', 'bot']);
  });
});

describe('estado y factura', () => {
  const datos = { cliente: 'Carnicería Sur', numero: 'AB12CD', fecha: '30/12/2026', total: 23500.5, costo: 1, filas: [{ producto: 'Asado', kg: 10, precioKg: 2350, importe: 23500 }] };
  it('la factura para la pantalla no lleva campos de más', () => {
    const f = facturaParaPantalla(datos);
    expect(f.costo).toBeUndefined();
    expect(f.filas[0].importe).toBe(23500);
  });
  it('una factura anulada o rota no se muestra', () => {
    expect(normalizarEstado({ modo: 'factura', factura: { filas: [], anulada: true }, enviadoEn: 1 }).modo).toBe('carrusel');
    expect(normalizarEstado({ modo: 'factura', factura: null }).modo).toBe('carrusel');
    expect(normalizarEstado('x')).toEqual(ESTADO_INICIAL);
  });
  it('la factura vence a los segundos fijados', () => {
    const e = normalizarEstado({ modo: 'factura', factura: facturaParaPantalla(datos), enviadoEn: 1000 });
    expect(facturaVencida(e, 1000 + SEGUNDOS_FACTURA * 1000 - 1)).toBe(false);
    expect(facturaVencida(e, 1000 + SEGUNDOS_FACTURA * 1000)).toBe(true);
    expect(facturaVencida(ESTADO_INICIAL, 9e12)).toBe(false);
  });
});

describe('voz', () => {
  it('dice el nombre, salvo consumidor final', () => {
    expect(fraseFactura({ cliente: 'Carnicería Sur', total: 100 })).toMatch(/^Carnicería Sur\. El total a pagar es cien pesos/);
    expect(fraseFactura({ cliente: 'Consumidor final', total: 100 })).toMatch(/^El total a pagar/);
  });
});

describe('textoPrecio', () => {
  it('sin centavos si es redondo', () => {
    expect(textoPrecio(12500)).toBe('$ 12.500');
    expect(textoPrecio(12500.5)).toBe('$ 12.500,50');
  });
});

describe('boletaParaPantalla', () => {
  const base = { id: 'x1', clienteNombre: 'Sur', fecha: '2026-12-30', total: 900, renglones: [{ producto: 'Asado', kg: 1, precioKg: 1000, subtotal: 1000 }] };
  it('nunca muestra ni dice el saldo del cliente', () => {
    const f = boletaParaPantalla({ ...base, aPagar: 5900, ajustes: [{ tipo: 'descuento', monto: -100 }, { tipo: 'saldoAnterior', motivo: 'debe', monto: 5000 }] });
    expect(JSON.stringify(f)).not.toMatch(/saldo|debe|5000|5900/i);
    expect(f.total).toBe(900);
    expect(f.filas).toHaveLength(2);
    expect(fraseFactura(f)).toBe('Sur. El total de la compra es novecientos pesos.');
  });
  it('sin saldo, el total es lo que paga', () => {
    const f = boletaParaPantalla({ ...base, aPagar: 900, ajustes: [{ tipo: 'descuento', monto: -100 }] });
    expect(f.total).toBe(900);
    expect(f.soloCompra).toBe(false);
  });
});

describe('leer la boleta entera', () => {
  const b = { id: 'x', clienteNombre: 'Sur', fecha: '2026-12-30', total: 131250, aPagar: 136250, renglones: [{ producto: 'Asado', kg: 10.5, precioKg: 12500, subtotal: 131250 }], ajustes: [{ tipo: 'saldoAnterior', monto: 5000 }] };
  it('cliente, renglones y total, sin el saldo', () => {
    expect(lecturaCompleta(boletaParaPantalla(b))).toBe('Boleta de Sur. Asado, diez kilos y medio: ciento treinta y un mil doscientos cincuenta pesos. El total de la compra es ciento treinta y un mil doscientos cincuenta pesos.');
  });
  it('con el saldo, solo si el gerente lo pide', () => {
    const f = boletaParaPantalla(b, { conSaldo: true });
    expect(f.total).toBe(136250);
    expect(lecturaCompleta(f)).toMatch(/Saldo anterior: cinco mil pesos/);
  });
});

describe('teléfonos en la pantalla del negocio', () => {
  it('el único que se muestra es el del bot', () => {
    const t = textosFijos();
    expect(t.telefono).toBeUndefined();
    expect(t.whatsapp.replace(/\D/g, '')).toBe('5491173508899');
  });
});
