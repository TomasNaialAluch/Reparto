import React, { useMemo, useState } from 'react';
import { useContactos } from '../hooks/useContactos';
import { normalizarNombre } from '../utils/nombres';
import { coincideTelefono, telefonosConNombre, textoTelefono } from '../utils/whatsapp';
import { useDatosCuentas } from '../hooks/useDatosCuentas';
import { calcularCuenta, nombresSinContacto } from '../utils/cuentaContacto';
import SelectorContactoModal from '../components/SelectorContactoModal';
import FichaContactoModal from '../components/FichaContactoModal';
import ContactoFormModal from '../components/ContactoFormModal';
import { IconPlus, IconSearch, IconX, IconEdit, IconInbox } from '../components/gestionSemanal/icons';

// Paleta NEWLOOK (ver README-NEWLOOK.md)
const C = {
  primary: '#6A8899',
  primaryDark: '#506878',
  primarySoft: 'rgba(106,136,153,0.1)',
  text: '#212529',
  muted: '#6c757d',
  faint: '#9ca3af',
  border: '#d3d9de',
  borderSoft: '#dde2e6',
  danger: '#dc3545',
  green: '#28a745',
};

const FILTROS = [
  ['todos', 'Todos'],
  ['proveedores', 'Proveedores'],
  ['clientes', 'Clientes'],
  ['archivados', 'Archivados'],
];

const inputStyle = {
  width: '100%', border: '1px solid #ced4da', borderRadius: '8px',
  padding: '8px 12px', fontSize: '0.9rem', outline: 'none', background: '#fff',
};

const RolPill = ({ children, activo }) => (
  <span style={{
    fontSize: '0.65rem', fontWeight: 600, padding: '2px 9px', borderRadius: '999px',
    background: activo ? C.primarySoft : 'rgba(108,117,125,0.1)',
    color: activo ? '#3a5060' : C.muted,
  }}>
    {children}
  </span>
);

import { Hashtags } from '../components/Etiquetas';

const Contactos = () => {
  const {
    contactos, loading, error,
    buscarExacto, buscarParecidos,
    crearContacto, actualizarContacto, archivarContacto, reactivarContacto,
  } = useContactos();
  const etiquetasUsadas = useMemo(() => [...new Set(contactos.flatMap((c) => c.etiquetas || []))].sort((a, b) => a.localeCompare(b, 'es')), [contactos]);

  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const [modal, setModal] = useState(null); // null | { contacto: objeto|null (nuevo), nombre: string }
  const [aviso, setAviso] = useState('');
  const [fichaId, setFichaId] = useState(null);
  const {
    semanas, vinculaciones, saldos, facturas, personas, movimientos, cheques, loading: cargandoCuentas,
  } = useDatosCuentas(true);
  const [panelSinContacto, setPanelSinContacto] = useState(false);
  const [nombreParaAlias, setNombreParaAlias] = useState(null); // nombre suelto a asignar como alias

  // Lo que se le debe a cada contacto (calculado de compras y marcas de pago existentes).
  const pendientePorContacto = useMemo(() => {
    const mapa = {};
    if (cargandoCuentas) return mapa;
    contactos.forEach((c) => {
      const { totales } = calcularCuenta(c, semanas, vinculaciones);
      mapa[c.id] = totales;
    });
    return mapa;
  }, [contactos, semanas, vinculaciones, cargandoCuentas]);

  // Nombres que aparecen en saldos pero no son ningún contacto (ej. variantes mal escritas).
  const sinContacto = useMemo(
    () => (cargandoCuentas ? [] : nombresSinContacto(contactos, saldos)),
    [contactos, saldos, cargandoCuentas]
  );

  const conteos = useMemo(() => ({
    todos: contactos.filter((c) => c.activo !== false).length,
    proveedores: contactos.filter((c) => c.activo !== false && c.roles?.proveedor).length,
    clientes: contactos.filter((c) => c.activo !== false && c.roles?.cliente).length,
    archivados: contactos.filter((c) => c.activo === false).length,
  }), [contactos]);

  const visibles = useMemo(() => {
    const q = normalizarNombre(busqueda);
    return contactos
      .filter((c) => {
        const archivado = c.activo === false;
        if (filtro === 'archivados') return archivado;
        if (archivado) return false;
        if (filtro === 'proveedores') return !!c.roles?.proveedor;
        if (filtro === 'clientes') return !!c.roles?.cliente;
        return true;
      })
      .filter((c) => !q
        || normalizarNombre(c.nombre).includes(q)
        || (c.alias || []).some((a) => normalizarNombre(a).includes(q))
        || (c.etiquetas || []).some((a) => normalizarNombre(a).includes(q))
        || coincideTelefono(c, busqueda))
      .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
  }, [contactos, busqueda, filtro]);

  const abrirNuevo = () => setModal({ contacto: null, nombre: busqueda.trim() });

  const abrirEditar = (c) => setModal({ contacto: c, nombre: '' });

  const mostrarAviso = (texto) => {
    setAviso(texto);
    setTimeout(() => setAviso(''), 3500);
  };

  const crearDesdeNombre = async (item) => {
    try {
      await crearContacto(item.nombre, { proveedor: true, cliente: true });
      mostrarAviso(`"${item.nombre}" creado como contacto`);
    } catch (e) {
      mostrarAviso('No se pudo crear el contacto');
    }
  };

  const asignarComoAlias = async (contacto) => {
    const nombre = nombreParaAlias;
    if (!nombre) return;
    try {
      const actual = contactos.find((c) => c.id === contacto.id);
      const alias = [...new Set([...(actual?.alias || []), nombre])];
      const res = await actualizarContacto(contacto.id, { alias });
      mostrarAviso(res.ok ? `"${nombre}" ahora es otro nombre de ${contacto.nombre}` : res.motivo);
    } catch (e) {
      mostrarAviso('No se pudo guardar el alias');
    } finally {
      setNombreParaAlias(null);
    }
  };

  const archivar = async (c) => {
    try { await archivarContacto(c.id); mostrarAviso(`"${c.nombre}" archivado`); }
    catch (e) { mostrarAviso('No se pudo archivar'); }
  };

  const reactivar = async (c) => {
    try { await reactivarContacto(c.id); mostrarAviso(`"${c.nombre}" reactivado`); }
    catch (e) { mostrarAviso('No se pudo reactivar'); }
  };

  return (
    <div style={{ maxWidth: '860px', margin: '0 auto', padding: '16px' }}>
      {/* Encabezado */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div>
          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: C.faint, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Inicio</div>
          <h4 style={{ margin: '2px 0 0', fontWeight: 700, color: C.text }}>Proveedores y Clientes</h4>
        </div>
        <button
          type="button"
          onClick={abrirNuevo}
          style={{
            border: 'none', borderRadius: '8px', padding: '9px 16px', background: C.primary, color: '#fff',
            fontWeight: 600, fontSize: '0.85rem', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px',
          }}
        >
          <IconPlus size={13} /> Nuevo
        </button>
      </div>

      {/* Buscador + filtros */}
      <div style={{ background: '#fff', borderRadius: '12px', border: `1px solid ${C.border}`, padding: '12px', marginBottom: '12px' }}>
        <div style={{ position: 'relative', marginBottom: '10px' }}>
          <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: C.faint, display: 'flex' }}>
            <IconSearch size={15} />
          </span>
          <input
            type="text"
            value={busqueda}
            onChange={(e) => setBusqueda(e.target.value)}
            placeholder="Buscar por nombre, alias o teléfono…"
            style={{ ...inputStyle, paddingLeft: '36px' }}
          />
        </div>
        <div style={{ display: 'flex', background: '#e9ecef', borderRadius: '10px', padding: '3px', gap: '2px', overflowX: 'auto' }}>
          {FILTROS.map(([clave, etiqueta]) => {
            const activo = filtro === clave;
            return (
              <button
                key={clave}
                type="button"
                onClick={() => setFiltro(clave)}
                style={{
                  flex: 1, border: 'none', borderRadius: '8px', padding: '6px 8px', whiteSpace: 'nowrap',
                  fontSize: '0.78rem', fontWeight: activo ? 600 : 400,
                  background: activo ? '#fff' : 'transparent',
                  boxShadow: activo ? '0 1px 3px rgba(0,0,0,0.12)' : 'none',
                  color: activo ? C.text : C.muted, cursor: 'pointer',
                }}
              >
                {etiqueta} <span style={{ color: C.faint, fontWeight: 400 }}>{conteos[clave]}</span>
              </button>
            );
          })}
        </div>
      </div>

      {sinContacto.length > 0 && (
        <div style={{ background: '#fff', borderRadius: '12px', border: `1px solid ${C.border}`, borderLeft: '3px solid #FFD166', marginBottom: '12px', overflow: 'hidden' }}>
          <button
            type="button"
            onClick={() => setPanelSinContacto((v) => !v)}
            style={{ width: '100%', border: 'none', background: 'transparent', padding: '10px 14px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', textAlign: 'left' }}
          >
            <span>
              <span style={{ fontWeight: 700, fontSize: '0.85rem', color: C.text }}>
                {sinContacto.length} {sinContacto.length === 1 ? 'nombre' : 'nombres'} en saldos sin contacto
              </span>
              <span style={{ display: 'block', fontSize: '0.72rem', color: C.muted }}>
                Pueden ser personas nuevas o el mismo nombre mal escrito. Unilos para ver todo junto en la ficha.
              </span>
            </span>
            <span style={{ display: 'inline-flex', color: C.faint, transform: panelSinContacto ? 'rotate(180deg)' : 'rotate(0deg)', transition: 'transform 0.22s cubic-bezier(.4,0,.2,1)' }}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"><polyline points="6 9 12 15 18 9" /></svg>
            </span>
          </button>
          {panelSinContacto && (
            <div style={{ borderTop: `1px solid ${C.borderSoft}` }}>
              {sinContacto.map((item) => (
                <div key={item.clave} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '8px 14px', borderBottom: `1px solid ${C.borderSoft}`, flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.86rem', color: C.text }}>{item.nombre}</div>
                    <div style={{ fontSize: '0.7rem', color: C.faint }}>{item.saldos} {item.saldos === 1 ? 'saldo' : 'saldos'}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => crearDesdeNombre(item)}
                    style={{ border: `1px solid ${C.primary}`, background: 'transparent', color: C.primaryDark, borderRadius: '8px', padding: '5px 10px', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Crear contacto
                  </button>
                  <button
                    type="button"
                    onClick={() => setNombreParaAlias(item.nombre)}
                    style={{ border: `1px solid ${C.borderSoft}`, background: 'transparent', color: C.muted, borderRadius: '8px', padding: '5px 10px', fontSize: '0.74rem', fontWeight: 600, cursor: 'pointer' }}
                  >
                    Es otro nombre de…
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {aviso && (
        <div style={{ background: 'rgba(40,167,69,0.1)', color: '#1a5c2a', borderRadius: '8px', padding: '8px 12px', fontSize: '0.82rem', marginBottom: '10px' }}>
          {aviso}
        </div>
      )}

      {/* Lista */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '40px', color: C.muted }}>Cargando…</div>
      ) : error ? (
        <div style={{ color: C.danger, padding: '16px' }}>No se pudieron cargar los contactos: {error}</div>
      ) : visibles.length === 0 ? (
        <div style={{ textAlign: 'center', padding: '40px 16px', color: C.faint, background: '#fff', borderRadius: '12px', border: `1px solid ${C.border}` }}>
          <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '8px' }}><IconInbox size={28} /></div>
          <div style={{ fontSize: '0.88rem' }}>
            {busqueda.trim() ? `Sin resultados para "${busqueda.trim()}".` : 'No hay contactos en esta vista.'}
          </div>
          {busqueda.trim() && filtro !== 'archivados' && (
            <button
              type="button"
              onClick={abrirNuevo}
              style={{ marginTop: '12px', border: `1px dashed ${C.borderSoft}`, background: 'transparent', borderRadius: '8px', padding: '6px 14px', color: C.primary, fontWeight: 600, fontSize: '0.8rem', cursor: 'pointer' }}
            >
              + Crear "{busqueda.trim()}"
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          {visibles.map((c) => {
            const archivado = c.activo === false;
            return (
              <div
                key={c.id}
                style={{
                  background: '#fff', borderRadius: '12px', border: `1px solid ${C.border}`,
                  borderLeft: `3px solid ${archivado ? C.faint : C.primary}`,
                  padding: '10px 14px', display: 'flex', alignItems: 'center', gap: '12px',
                  opacity: archivado ? 0.75 : 1,
                }}
              >
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontWeight: 600, fontSize: '0.92rem', color: C.text, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {c.nombre}
                  </div>
                  <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap', alignItems: 'center', marginTop: '4px' }}>
                    <RolPill activo={!!c.roles?.proveedor}>Proveedor</RolPill>
                    <RolPill activo={!!c.roles?.cliente}>Cliente</RolPill>
                    {telefonosConNombre(c).length > 0 && <span style={{ fontSize: '0.72rem', color: C.muted }}>{telefonosConNombre(c).map(textoTelefono).join(' · ')}</span>}
                    {c.contacto?.direccion && <span style={{ fontSize: '0.72rem', color: C.muted }}>{c.contacto.direccion}</span>}
                    {(pendientePorContacto[c.id]?.pendiente || 0) > 0 && (
                      <span style={{ fontSize: '0.68rem', fontWeight: 700, padding: '2px 9px', borderRadius: '999px', background: 'rgba(220,53,69,0.1)', color: '#8b1c26' }}>
                        Le debo {new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(pendientePorContacto[c.id].pendiente)}
                      </span>
                    )}
                    <Hashtags etiquetas={c.etiquetas || []} onClick={setBusqueda} />
                    {(c.alias || []).length > 0 && (
                      <span style={{ fontSize: '0.72rem', color: C.faint }}>También: {c.alias.join(', ')}</span>
                    )}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: '6px', flexShrink: 0 }}>
                  <button
                    type="button"
                    onClick={() => setFichaId(c.id)}
                    title="Ver ficha: compras, deuda y comprobantes"
                    style={{ border: `1px solid ${C.primary}`, background: 'transparent', borderRadius: '8px', padding: '6px 10px', color: C.primaryDark, cursor: 'pointer', fontSize: '0.76rem', fontWeight: 600 }}
                  >
                    Ficha
                  </button>
                  <button
                    type="button"
                    onClick={() => abrirEditar(c)}
                    title="Editar"
                    style={{ border: `1px solid ${C.borderSoft}`, background: 'transparent', borderRadius: '8px', padding: '6px 10px', color: C.muted, cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '5px', fontSize: '0.76rem', fontWeight: 600 }}
                  >
                    <IconEdit size={13} /> Editar
                  </button>
                  {archivado ? (
                    <button
                      type="button"
                      onClick={() => reactivar(c)}
                      style={{ border: `1px solid ${C.green}`, background: 'transparent', borderRadius: '8px', padding: '6px 10px', color: C.green, cursor: 'pointer', fontSize: '0.76rem', fontWeight: 600 }}
                    >
                      Reactivar
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => archivar(c)}
                      title="Sale de los selectores; conserva el historial"
                      style={{ border: `1px solid ${C.borderSoft}`, background: 'transparent', borderRadius: '8px', padding: '6px 10px', color: C.muted, cursor: 'pointer', fontSize: '0.76rem', fontWeight: 600 }}
                    >
                      Archivar
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <SelectorContactoModal
        isOpen={!!nombreParaAlias}
        onClose={() => setNombreParaAlias(null)}
        consulta={nombreParaAlias || ''}
        onSelect={asignarComoAlias}
      />

      {/* Ficha del contacto */}
      {fichaId && contactos.find((c) => c.id === fichaId) && (
        <FichaContactoModal
          contacto={contactos.find((c) => c.id === fichaId)}
          semanas={semanas}
          vinculaciones={vinculaciones}
          saldos={saldos}
          facturas={facturas}
          personas={personas}
          movimientos={movimientos}
          cheques={cheques}
          cargando={cargandoCuentas}
          onClose={() => setFichaId(null)}
          onEditar={() => { const c = contactos.find((x) => x.id === fichaId); setFichaId(null); if (c) abrirEditar(c); }}
        />
      )}

      {/* Modal crear / editar */}
      {modal && (
        <ContactoFormModal
          etiquetasUsadas={etiquetasUsadas}
          contacto={modal.contacto}
          nombreInicial={modal.nombre}
          buscarExacto={buscarExacto}
          buscarParecidos={buscarParecidos}
          crearContacto={crearContacto}
          actualizarContacto={actualizarContacto}
          onClose={() => setModal(null)}
          onGuardado={({ nombre, creado }) => mostrarAviso(`"${nombre}" ${creado ? 'creado' : 'actualizado'}`)}
        />
      )}
    </div>
  );
};

export default Contactos;


