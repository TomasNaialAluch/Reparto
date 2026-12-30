// Tarjetas del asistente (mercadería, factura, pedido, reparto, deuda, contacto, gasto y cheque) con datos de mentira.
import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import 'bootstrap/dist/css/bootstrap.min.css';
import TarjetaAccionApp from '../src/components/asistente/TarjetaAccionApp.jsx';
import { sembrar } from './firebase-demo.js';
import { TextoRico } from '../src/components/asistente/cajas.jsx';

const hoy = new Date().toISOString().slice(0, 10);
sembrar('contactos', [{ id: 'prov1', nombre: 'Frigorífico Sur', nombreNormalizado: 'frigorifico sur', roles: { proveedor: true }, activo: true }]);
sembrar('boletas_venta', [{ id: 'b1', clienteId: 'k1', clienteNombre: 'Carnicería Don Julio', fecha: '2026-12-20', origen: 'facturacion', renglones: [{ producto: 'Nalga', productoId: 'p1', kg: 10, precioKg: 10500 }], subtotal: 105000, total: 105000, factura: null }]);
sembrar('deudaPersonas', [{ id: 'dp1', nombre: 'Luis Pérez' }]);
sembrar('pedidos', [{ id: 'pedA', fecha: hoy, cliente: 'Lo de Marta', renglones: [], estado: 'pendiente' }]);
sembrar('libroCheques', [{ id: 'ch1', numero: 41, librador: 'Otro', importe: 1000 }]);
sembrar('gestion_semanal', [{ id: 's1', cerrada: false, fechaInicio: '2026-12-28T00:00:00Z', gastos: [] }]);

const ACCIONES = [
  { id: 'a1', kind: 'mercaderia', resumen: 'Cargar mercadería de Frigorífico Sur (3 pesadas)', datos: { proveedorId: 'prov1', proveedor: 'Frigorífico Sur', fecha: hoy, remito: '0042', lineas: [{ texto: 'nalga', kg: 120.5 }, { texto: 'peceto', kg: 45 }, { texto: 'chinchulín', kg: 8 }] } },
  { id: 'a2', kind: 'factura', resumen: 'Facturar a Carnicería Don Julio (1 boleta, IVA 21%)', datos: { boletaIds: ['b1'], clienteId: 'k1', clienteNombre: 'Carnicería Don Julio', ivaPct: 21, total: 105000 } },
  { id: 'a2b', kind: 'factura', resumen: 'Facturar a Lo de Marta (monto de Mi Reparto, IVA 0%)', datos: { boletaIds: ['reparto_r1_b'], clienteId: 'k3', clienteNombre: 'Lo de Marta', ivaPct: 0, total: 101200 } },
  { id: 'a2c', kind: 'boleta_nueva', resumen: 'Boleta y factura nueva para Carnicería Don Julio (2 productos)', datos: { clienteId: 'k1', cliente: 'Carnicería Don Julio', fecha: hoy, facturar: true, ivaPct: 21, renglones: [{ productoId: 'p1', producto: 'Nalga', kg: 30, precioKg: 10500, fuente: 'ficha', subtotal: 315000 }, { productoId: 'p2', producto: 'Peceto', kg: 12, precioKg: 13500, fuente: 'indicado', subtotal: 162000 }] } },
  { id: 'a3', kind: 'pedido', resumen: `Pedido de Restaurante El Parral para el ${hoy} (2 renglones)`, datos: { clienteId: 'k2', cliente: 'Restaurante El Parral', fecha: hoy, renglones: ['30 kg de bola de lomo', '12 kg de asado'], notas: '' } },
  { id: 'a4', kind: 'reparto', resumen: `Nuevo reparto del ${hoy} · A la ciudad con 1 pedido`, datos: { fecha: hoy, descripcion: 'A la ciudad', pedidos: [{ id: 'pedA', cliente: 'Lo de Marta' }] } },
  { id: 'a5', kind: 'deuda', resumen: 'Pago / resta de $ 50000 en Deudas: Luis Pérez', datos: { personaId: 'dp1', persona: 'Luis Pérez', tipo: 'resta', monto: 50000, fecha: hoy, descripcion: 'Efectivo' } },
  { id: 'a6', kind: 'contacto', resumen: 'Nuevo contacto: Kiosco Central', datos: { nombre: 'Kiosco Central', roles: { cliente: true, proveedor: false }, telefono: '11 5555-1234', existenteId: null } },
  { id: 'a7', kind: 'gasto', resumen: 'Gasto: Nafta camioneta · $ 35000', datos: { descripcion: 'Nafta camioneta', monto: 35000, fecha: hoy } },
  { id: 'a8', kind: 'cheque', resumen: 'Cheque de Carnicería Don Julio N° 5521 · $ 250000', datos: { librador: 'Carnicería Don Julio', banco: 'Banco Nación', nroCheque: '5521', importe: 250000, fechaCheque: '2027-01-15', fechaEntrada: hoy, endosadoA: '' } },
  { id: 'c1', kind: 'arbol', accion: 'boleta_corregir', resumen: 'Corregir una boleta: Carnicería Don Julio', datos: { boleta: { id: 'b1', nombre: 'Carnicería Don Julio · 20/12/2026 · $ 105.000' }, fecha: '2026-12-21', renglones: [{ producto: { id: 'p1', nombre: 'Nalga' }, kg: 12.5, precioKg: 10500 }, { producto: { id: 'p2', nombre: 'Peceto' }, kg: 8, precioKg: 12900 }] }, antes: { fecha: '2026-12-20', renglones: 'Nalga · 10 kg · $ 10.500' }, avisos: ['Los precios que no me dijiste son los últimos que tenía guardados.'] },
  { id: 'c2', kind: 'arbol', accion: 'boleta_borrar', resumen: 'Borrar una boleta: Carnicería Don Julio', datos: { boleta: { id: 'b1', nombre: 'Carnicería Don Julio · 20/12/2026 · $ 105.000' } }, antes: {}, avisos: [] },
  { id: 'c3', kind: 'arbol', accion: 'precio_cliente', resumen: 'Poner un precio a un cliente: Carnicería Don Julio', datos: { cliente: { id: 'k1', nombre: 'Carnicería Don Julio' }, producto: { id: 'p1', nombre: 'Nalga' }, precioKg: 11200 }, antes: { precioKg: 10500 }, avisos: [] },
];

const App = () => {
  const [lista, setLista] = useState(ACCIONES.map((a) => ({ ...a, tipo: 'app', estado: 'pendiente' })));
  const cambiar = (id, c) => setLista((l) => l.map((a) => (a.id === id ? { ...a, ...c } : a)));
  return (
    <div style={{ background: '#e9edf1', minHeight: '100vh', padding: 16 }}>
      <div style={{ background: '#fff8e1', padding: '6px 12px', fontSize: 14 }}>MODO DEMO: datos de mentira, no toca la base real.</div>
      <div style={{ maxWidth: 440, margin: '0 auto' }}>
        <div className="as-chat" style={{ height: 'auto', minHeight: 0, marginBottom: 8 }} data-accion="chat">
          <div className="as-msgs">
            <div className="as-msg as-msg--user"><div className="as-burbuja as-burbuja--user">facturale a don julio 30 kg de nalga y 12 de peceto, con iva</div></div>
            <div className="as-msg as-msg--bot"><div className="as-burbuja as-burbuja--bot"><TextoRico texto={'Entendí esto para la factura:\n- Cliente: Carnicería Don Julio\n- Nalga: 30 kg a $ 10.500\n- Peceto: 12 kg a $ 13.500 (precio que me dijiste)\n- IVA: 21%\n\n¿Querés cambiar algún precio o kilo antes de confirmar?'} /></div></div>
          </div>
        </div>
        {lista.map((a) => <div key={a.id} data-accion={a.id}><TarjetaAccionApp accion={a} alCambiar={cambiar} /></div>)}
      </div>
    </div>
  );
};
createRoot(document.getElementById('root')).render(<App />);
