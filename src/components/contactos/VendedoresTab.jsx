// Solapa "Vendedores" de Proveedores y Clientes: quiénes venden, cuántos clientes tiene cada uno y cómo es su cuenta.
// Los clientes se eligen en la solapa Clientes, que ya tiene buscador, filtros y páginas: los botones llevan ahí.
import { useMemo, useState } from 'react';
import { cambiarVendedor, crearVendedor, quitarVendedor } from '../../acciones/vendedores';
import { COLOR_SIN_VENDEDOR, contarPorVendedor, GANANCIA, MERCADERIA, SIN_VENDEDOR } from '../../utils/vendedores';
import './vendedores.css';

const Opciones = ({ de }) => Object.entries(de).map(([k, t]) => <option key={k} value={k}>{t}</option>);
const VACIO = { nombre: '', mercaderia: 'trinidad', ganancia: 'negocio' };

export default function VendedoresTab({ contactos, vendedores, onVerClientes, onSumarClientes, onAviso }) {
  const cuantos = useMemo(() => contarPorVendedor(contactos), [contactos]);
  const [nuevo, setNuevo] = useState(null); // null = cerrado
  const [editando, setEditando] = useState(null); // { id, nombre }
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);

  const hacer = async (fn, listo) => {
    setOcupado(true); setError('');
    try { await fn(); onAviso(listo); return true; } catch (e) { console.error(e); setError(e.message || 'No se pudo guardar. Probá de nuevo.'); return false; } finally { setOcupado(false); }
  };
  const crear = async (e) => {
    e.preventDefault();
    if (await hacer(() => crearVendedor(nuevo), `${nuevo.nombre.trim()} ya está en la lista. Ahora sumale sus clientes.`)) setNuevo(null);
  };
  const renombrar = async (e) => {
    e.preventDefault();
    if (await hacer(() => cambiarVendedor(editando.id, { nombre: editando.nombre }), 'Nombre cambiado')) setEditando(null);
  };
  const clientesTxt = (n = 0) => `${n.toLocaleString('es-AR')} ${n === 1 ? 'cliente' : 'clientes'}`;

  return (
    <>
      <div className="fz-barra">
        <span className="fz-suave">Cada cliente es de un solo vendedor. Las boletas se hacen igual que siempre y quedan anotadas solas a su vendedor.</span>
        <span className="fz-zona__sp" />
        {!nuevo && <button type="button" className="fz-btn" data-ir="vendedor-nuevo" onClick={() => { setError(''); setNuevo(VACIO); }}>+ Nuevo vendedor</button>}
      </div>

      {nuevo && (
        <form className="vd-nuevo" onSubmit={crear} aria-label="Nuevo vendedor">
          <label className="vd-campo">Nombre
            <input className="fz-input" autoFocus value={nuevo.nombre} maxLength={40} onChange={(e) => setNuevo({ ...nuevo, nombre: e.target.value })} />
          </label>
          <label className="vd-campo">De dónde saca la mercadería
            <select className="vd-sel" value={nuevo.mercaderia} onChange={(e) => setNuevo({ ...nuevo, mercaderia: e.target.value })}><Opciones de={MERCADERIA} /></select>
          </label>
          <label className="vd-campo">Su ganancia
            <select className="vd-sel" value={nuevo.ganancia} onChange={(e) => setNuevo({ ...nuevo, ganancia: e.target.value })}><Opciones de={GANANCIA} /></select>
          </label>
          <button type="submit" className="fz-btn" disabled={ocupado || !nuevo.nombre.trim()}>Crear</button>
          <button type="button" className="fz-btn fz-btn--sec" onClick={() => { setNuevo(null); setError(''); }}>Cancelar</button>
        </form>
      )}
      {error && <div className="fz-aviso" role="alert" style={{ margin: '0 0 12px' }}>{error}</div>}

      <div className="ct-scroll">
        <table className="fz-tabla">
          <thead><tr>
            <th scope="col">Vendedor</th><th scope="col">Clientes</th><th scope="col">De dónde saca la mercadería</th><th scope="col">Su ganancia</th>
            <th scope="col"><span className="visually-hidden">Acciones</span></th>
          </tr></thead>
          <tbody>
            {vendedores.map((v) => (
              <tr key={v.id}>
                <td>
                  {editando?.id === v.id ? (
                    <form onSubmit={renombrar} style={{ display: 'flex', gap: 6 }}>
                      <input className="fz-input" style={{ minWidth: 150 }} autoFocus aria-label={`Nombre nuevo de ${v.nombre}`} maxLength={40} value={editando.nombre} onChange={(e) => setEditando({ ...editando, nombre: e.target.value })} />
                      <button type="submit" className="fz-btn" disabled={ocupado}>Guardar</button>
                      <button type="button" className="fz-btn fz-btn--sec" onClick={() => setEditando(null)}>Cancelar</button>
                    </form>
                  ) : <span className="vd-nombre"><span className="vd-punto" style={{ background: v.color }} aria-hidden="true" />{v.nombre}</span>}
                </td>
                <td>{clientesTxt(cuantos[v.id])}</td>
                {v.fijo ? <><td className="fz-suave">{MERCADERIA.trinidad}</td><td className="fz-suave">{GANANCIA.negocio}</td></> : (
                  <>
                    <td><select className="vd-sel" aria-label={`De dónde saca la mercadería ${v.nombre}`} value={v.mercaderia} disabled={ocupado}
                      onChange={(e) => hacer(() => cambiarVendedor(v.id, { mercaderia: e.target.value }), 'Guardado')}><Opciones de={MERCADERIA} /></select></td>
                    <td><select className="vd-sel" aria-label={`De quién es la ganancia de ${v.nombre}`} value={v.ganancia} disabled={ocupado}
                      onChange={(e) => hacer(() => cambiarVendedor(v.id, { ganancia: e.target.value }), 'Guardado')}><Opciones de={GANANCIA} /></select></td>
                  </>
                )}
                <td>
                  <div className="ct-acciones">
                    <button type="button" className="fz-btn" onClick={() => onSumarClientes(v.id)}>+ Sumar clientes</button>
                    <button type="button" className="fz-btn fz-btn--sec" disabled={!cuantos[v.id]} onClick={() => onVerClientes(v.id)}>Ver clientes</button>
                    {!v.fijo && <button type="button" className="fz-btn fz-btn--sec" onClick={() => setEditando({ id: v.id, nombre: v.nombre })}>Cambiar nombre</button>}
                    {!v.fijo && <button type="button" className="fz-btn fz-btn--sec" disabled={ocupado || Boolean(cuantos[v.id])} title={cuantos[v.id] ? 'Primero pasá sus clientes a otro vendedor' : 'Sale de la lista. Sus ventas de antes quedan a su nombre'}
                      onClick={() => hacer(() => quitarVendedor(v.id), `${v.nombre} salió de la lista`)}>Quitar</button>}
                  </div>
                </td>
              </tr>
            ))}
            <tr>
              <td><span className="vd-nombre"><span className="vd-punto" style={{ background: COLOR_SIN_VENDEDOR }} aria-hidden="true" />Sin vendedor</span></td>
              <td>{clientesTxt(cuantos[SIN_VENDEDOR])}</td>
              <td colSpan={2} className="fz-suave">Todavía no dijiste de quién son.</td>
              <td><div className="ct-acciones"><button type="button" className="fz-btn fz-btn--sec" disabled={!cuantos[SIN_VENDEDOR]} onClick={() => onVerClientes(SIN_VENDEDOR)}>Ver clientes</button></div></td>
            </tr>
          </tbody>
        </table>
      </div>
    </>
  );
}
