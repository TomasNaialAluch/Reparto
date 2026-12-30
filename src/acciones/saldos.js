// Saldo de proveedores (`clientBalances`), sus vínculos con mercadería (`saldoProveedorVinculaciones`)
// y transferencias contra boletas (`TransferenciasClientes`).
import { addDoc, collection, deleteDoc, doc, serverTimestamp, updateDoc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { getLocalDateString } from '../utils/date';
import { parseCurrencyValue } from '../utils/money';

const SALDOS = 'clientBalances';
const TRANSFERENCIAS = 'TransferenciasClientes';
const conFechas = (d) => ({ ...d, createdAt: serverTimestamp(), updatedAt: serverTimestamp() });
const suma = (lista) => (lista || []).reduce((t, x) => t + parseCurrencyValue(x.amount ?? x.monto), 0);

/** Totales y saldo final. Positivo: queda a favor; negativo: se debe. */
export const calcularSaldo = ({ boletas, ventas, plataFavor, efectivo, cheques, transferencias, deudas }) => {
  const t = {
    totalBoletas: suma(boletas), totalVentas: suma(ventas), totalPlata: suma(plataFavor), totalEfectivo: suma(efectivo),
    totalCheque: suma(cheques), totalTransferencia: suma(transferencias), totalDeuda: suma(deudas),
  };
  const totalIngresos = t.totalVentas + t.totalPlata + t.totalEfectivo + t.totalCheque + t.totalTransferencia;
  return { ...t, totalIngresos, finalBalance: totalIngresos - t.totalBoletas - t.totalDeuda };
};

const aSaldo = (d) => ({
  clientName: d.clientName,
  contactoId: d.contactoId || null, // vínculo opcional al catálogo de contactos
  boletas: d.boletas || [], // Preserva campos adicionales como mercaderiaIndex y esDeMercaderia
  ventas: d.ventas || [],
  plataFavor: d.plataFavor || [],
  deudas: d.deudas || [],
  efectivo: d.efectivo || [],
  cheques: d.cheques || [],
  transferencias: d.transferencias || [],
  totalBoletas: d.totalBoletas || 0,
  totalVentas: d.totalVentas || 0,
  totalPlata: d.totalPlata || 0,
  totalDeuda: d.totalDeuda || 0,
  totalEfectivo: d.totalEfectivo || 0,
  totalCheque: d.totalCheque || 0,
  totalTransferencia: d.totalTransferencia || 0,
  totalIngresos: d.totalIngresos || 0,
  finalBalance: d.finalBalance ?? ((d.totalIngresos || 0) - (d.totalBoletas || 0) - (d.totalDeuda || 0)),
  date: d.date || getLocalDateString(),
});

/** Si el saldo quedó a favor y tiene boletas de mercadería, lo deja vinculado para descontarlo al pagar. */
export const guardarVinculacion = async (saldoId, saldo) => {
  const deMercaderia = (saldo.boletas || []).filter((b) => b.mercaderiaIndex !== undefined && b.esDeMercaderia === true);
  if (!deMercaderia.length || !(saldo.finalBalance > 0)) return null;
  const ref = await addDoc(collection(db, 'saldoProveedorVinculaciones'), {
    saldoClienteId: saldoId,
    proveedor: saldo.clientName,
    boletasVinculadas: deMercaderia.map((b) => b.mercaderiaIndex), // índices de mercadería (legado)
    // Identidad estable: id de cada entrada y semana (no cambian si se borra o reordena una entrada, a diferencia del índice).
    entradaIds: deMercaderia.map((b) => b.mercaderiaEntradaId).filter(Boolean),
    semanaId: deMercaderia.find((b) => b.mercaderiaSemanaId)?.mercaderiaSemanaId || null,
    saldoAFavor: saldo.finalBalance,
    detalleSaldo: {
      totalVentas: saldo.totalVentas || 0, totalPlata: saldo.totalPlata || 0, totalEfectivo: saldo.totalEfectivo || 0,
      totalCheque: saldo.totalCheque || 0, totalTransferencia: saldo.totalTransferencia || 0,
      totalIngresos: saldo.totalIngresos || 0, totalBoletas: saldo.totalBoletas || 0,
    },
    fechaCreacion: serverTimestamp(),
    fechaSaldoCliente: saldo.date || new Date().toISOString(),
  });
  return ref.id;
};
const vincularSinFrenar = (id, saldo) => guardarVinculacion(id, saldo)
  .catch((e) => console.error('No se pudo guardar la vinculación del saldo (no crítico):', e));

export const crearSaldo = async (datos) => {
  const saldo = aSaldo(datos);
  const { id } = await addDoc(collection(db, SALDOS), conFechas(saldo));
  await vincularSinFrenar(id, saldo);
  return id;
};
/** Guarda el saldo entero otra vez. Devuelve lo que quedó guardado. */
export const editarSaldo = async (id, datos) => {
  const saldo = aSaldo(datos);
  await updateDoc(doc(db, SALDOS, id), { ...saldo, updatedAt: serverTimestamp() });
  await vincularSinFrenar(id, saldo);
  return saldo;
};
export const eliminarSaldo = (id) => deleteDoc(doc(db, SALDOS, id));

// ── Transferencias contra boletas ──────────────────────────────────────────

export const calcularTransferencia = ({ transferencias, boletas }) => {
  const totalTransferencias = suma(transferencias);
  const totalBoletas = suma(boletas);
  return { totalTransferencias, totalBoletas, saldoFinal: totalTransferencias - totalBoletas };
};
export const crearTransferencia = async (d) => (await addDoc(collection(db, TRANSFERENCIAS), conFechas({
  nombreCliente: d.nombreCliente,
  transferencias: d.transferencias || [],
  boletas: d.boletas || [],
  totalTransferencias: d.totalTransferencias || 0,
  totalBoletas: d.totalBoletas || 0,
  saldoFinal: d.saldoFinal || 0,
  fecha: d.fecha || getLocalDateString(),
}))).id;
export const editarTransferencia = (id, datos) => updateDoc(doc(db, TRANSFERENCIAS, id), { ...datos, updatedAt: serverTimestamp() });
export const eliminarTransferencia = (id) => deleteDoc(doc(db, TRANSFERENCIAS, id));
