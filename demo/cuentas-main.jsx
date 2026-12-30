// Cuentas de clientes con datos de mentira: `npm run demo` y abrir cuentas.html
// Con ?comprobante (o ?comprobante=sin-cuenta) se ve la ventana desde donde se manda un comprobante al chat.
import React from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import '../src/index.css';
import '../src/components/facturacion/facturacion.css';
import VistaComprobanteModal from '../src/components/facturacion/boletas/VistaComprobanteModal';
import CuentasClientes from '../src/pages/CuentasClientes';

const LOCALES = ['Carnicería Ana', 'Parrilla Beto', 'Lo de Carmen', 'Rotisería Dany', 'Hotel del Parque'];
const cuentas = Array.from({ length: 27 }, (_, i) => ({
  uid: `u${i}`, nombre: ['Ana Prueba', 'Beto Ejemplo', 'Carmen Demo'][i % 3], local: `${LOCALES[i % 5]}${i > 4 ? ` ${i}` : ''}`,
  direccion: `Calle Falsa ${100 + i}, CABA`, telefono: `11 5555-${1000 + i}`, email: `cliente${i}@ejemplo.com`, emailVerificado: i !== 2,
  estado: i % 9 === 8 ? 'bloqueada' : i > 13 ? 'vinculada' : 'pendiente', cliente: i > 13 && i % 9 !== 8 ? LOCALES[i % 5] : null, creada: String(1000 - i),
}));
const modo = new URLSearchParams(window.location.search).get('comprobante');
let enviado = null;
let validarMail = false;
window.__funciones = {
  clienteCuentasAjustes: (d) => { if (typeof d.validarMail === 'boolean') validarMail = d.validarMail; return { validarMail }; },
  comprobanteAlChat: ({ enviar }) => {
    const whatsapp = { numero: '5491155551234', texto: 'Hola!' };
    if (enviar) { enviado = new Date().toISOString(); return { ok: true, cuentas: 1, whatsapp }; }
    return { cuentas: modo === 'sin-cuenta' ? [] : [{ nombre: 'Ana Prueba', local: 'Carnicería Ana' }], enviado, whatsapp };
  },
  clienteCuentasListar: ({ estado, buscar = '', cursor, limite = 10 }) => {
    const l = cuentas.filter((c) => (!estado || c.estado === estado) && `${c.local} ${c.nombre} ${c.email} ${c.telefono}`.toLowerCase().includes(buscar.toLowerCase()) && (!cursor || Number(c.creada) < Number(cursor)));
    const items = l.slice(0, limite);
    return { items, siguiente: l.length > limite ? items[items.length - 1].creada : null };
  },
  clienteCuentaSugerencias: () => ({ sugeridos: [
    { id: 'f1', nombre: 'Carnicería Ana', direccion: 'Calle Falsa 100, CABA', mismoTel: true },
    { id: 'f2', nombre: 'Ana y Hermanos', direccion: 'Otra Calle 200, Morón', mismoTel: false },
  ] }),
  clienteCuentaActualizar: ({ uid, accion, clienteId }) => {
    const c = cuentas.find((x) => x.uid === uid);
    if (accion === 'vincular') Object.assign(c, { estado: 'vinculada', cliente: clienteId === 'f1' ? 'Carnicería Ana' : 'Ana y Hermanos' });
    else if (accion === 'bloquear') c.estado = 'bloqueada';
    else c.estado = c.cliente && accion === 'desbloquear' ? 'vinculada' : 'pendiente';
    if (accion === 'desvincular') c.cliente = null;
    return { ok: true };
  },
};
createRoot(document.getElementById('root')).render(modo === null ? <CuentasClientes /> : (
  <VistaComprobanteModal onCerrar={() => {}} boleta={{ id: 'demo01', clienteId: 'c1', clienteNombre: 'Carnicería Ana', fecha: '2026-12-29', total: 81600,
    renglones: [{ producto: 'Bondiola', kg: 12, precioKg: 6800, subtotal: 81600 }] }} />
));
