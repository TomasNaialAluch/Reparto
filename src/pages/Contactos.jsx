import React, { useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { useContactos } from '../hooks/useContactos';
import { normalizarNombre } from '../utils/nombres';
import { paginar } from '../utils/paginar';
import { Paginador } from '../components/pedidos/ListaControles';
import { coincideTelefono, telefonosConNombre, textoTelefono } from '../utils/whatsapp';
import { useDatosCuentas } from '../hooks/useDatosCuentas';
import { calcularCuenta, nombresSinContacto } from '../utils/cuentaContacto';
import { deudaInicialAbierta } from '../utils/arranque';
import SelectorContactoModal from '../components/SelectorContactoModal';
import FichaContactoModal from '../components/FichaContactoModal';
import ContactoFormModal from '../components/ContactoFormModal';
import CampanaAvisos from '../components/avisos/CampanaAvisos';
import BotonBuscador from '../components/buscador/BotonBuscador';
import LogoTrinidad from '../components/marca/LogoTrinidad';
import { auth, db } from '../firebase/config';
import '../components/facturacion/facturacion.css';
import './Contactos.css';

const POR_PAGINA = 50;
const SIN_FILAS = [];

const FILTROS = [
  ['todos', 'Todos'],
  ['proveedores', 'Proveedores'],
  ['clientes', 'Clientes'],
  ['vendedores', 'Vendedores'],
  ['archivados', 'Archivados'],
];

import { Hashtags } from '../components/Etiquetas';
import ArbolContactos from '../components/ArbolContactos';
import { useGruposClientes } from '../hooks/useGruposClientes';
import { useEtiquetasContactos } from '../hooks/useEtiquetasContactos';
import { useVendedores } from '../hooks/useVendedores';
import { ponerCanal, ponerVendedor } from '../acciones/vendedores';
import { CANALES, canalHabitual, coincideVenta } from '../utils/vendedores';
import VendedoresTab from '../components/contactos/VendedoresTab';
import EtiquetaVendedor from '../components/contactos/EtiquetaVendedor';
import FiltrosVenta from '../components/contactos/FiltrosVenta';

const SIN_FILTRO = { vendedor: '', canal: '' };

const Contactos = () => {
  const {
    contactos, loading, error,
    buscarExacto, buscarParecidos,
    crearContacto, actualizarContacto, archivarContacto, reactivarContacto,
  } = useContactos();
  const etiquetasUsadas = useMemo(() => [...new Set(contactos.flatMap((c) => c.etiquetas || []))].sort((a, b) => a.localeCompare(b, 'es')), [contactos]);

  const { grupos, crearGrupo, cambiarGrupo } = useGruposClientes();
  const catalogo = useEtiquetasContactos();
  const [vista, setVista] = useState(() => localStorage.getItem('contactos_vista') || 'lista'); // lista | arbol
  const [criterio, setCriterio] = useState('etiquetas');
  const cambiarVista = (v) => { setVista(v); try { localStorage.setItem('contactos_vista', v); } catch { /* sin almacenamiento */ } };
  const [busqueda, setBusqueda] = useState('');
  const [filtro, setFiltro] = useState('todos');
  // Solo en la solapa Clientes: de quién son y por dónde compran, y los marcados para pasarlos juntos.
  const { activos: vendedores, vendedorDe } = useVendedores();
  const [venta, setVenta] = useState(SIN_FILTRO);
  const [marcados, setMarcados] = useState(() => new Set());
  const [destino, setDestino] = useState('');
  const [pasando, setPasando] = useState(false);
  const enClientes = filtro === 'clientes';
  const [modal, setModal] = useState(null); // null | { contacto: objeto|null (nuevo), nombre: string }
  const [aviso, setAviso] = useState('');
  const [fichaId, setFichaId] = useState(null);
  const {
    semanas, vinculaciones, saldos, personas, movimientos, cheques, desde, loading: cargandoCuentas,
  } = useDatosCuentas(true, { conFacturas: false });
  // Las facturas (la colección que más crece) se bajan recién cuando se abre una ficha, y una sola vez.
  const [facturas, setFacturas] = useState(null);
  useEffect(() => {
    if (!fichaId || facturas) return;
    getDocs(collection(db, 'facturacion_facturas'))
      .then((snap) => setFacturas(snap.docs.map((d) => ({ id: d.id, ...d.data() }))))
      .catch((e) => { console.error('No se pudieron cargar las facturas:', e); setFacturas([]); });
  }, [fichaId, facturas]);
  const [panelSinContacto, setPanelSinContacto] = useState(false);
  const [nombreParaAlias, setNombreParaAlias] = useState(null); // nombre suelto a asignar como alias


  // Nombres que aparecen en saldos pero no son ningún contacto (ej. variantes mal escritas).
  const sinContacto = useMemo(
    () => (cargandoCuentas ? [] : nombresSinContacto(contactos, saldos)),
    [contactos, saldos, cargandoCuentas]
  );

  const conteos = useMemo(() => ({
    todos: contactos.filter((c) => c.activo !== false).length,
    proveedores: contactos.filter((c) => c.activo !== false && c.roles?.proveedor).length,
    clientes: contactos.filter((c) => c.activo !== false && c.roles?.cliente).length,
    vendedores: vendedores.length,
    archivados: contactos.filter((c) => c.activo === false).length,
  }), [contactos, vendedores]);

  const visibles = useMemo(() => {
    const q = normalizarNombre(busqueda);
    return contactos
      .filter((c) => {
        const archivado = c.activo === false;
        if (filtro === 'archivados') return archivado;
        if (archivado) return false;
        if (filtro === 'proveedores') return !!c.roles?.proveedor;
        if (enClientes) return !!c.roles?.cliente && coincideVenta({ vendedorId: c.vendedorId, canal: canalHabitual(c) }, venta);
        return true;
      })
      .filter((c) => !q
        || normalizarNombre(c.nombre).includes(q)
        || (c.alias || []).some((a) => normalizarNombre(a).includes(q))
        || (c.etiquetas || []).some((a) => normalizarNombre(a).includes(q))
        || coincideTelefono(c, busqueda))
      .sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '', 'es'));
  }, [contactos, busqueda, filtro, enClientes, venta]);

  // La lista se muestra de a páginas: con miles de contactos no se dibujan (ni se calculan) todos juntos.
  const [pagina, setPagina] = useState(1);
  const pag = paginar(visibles, pagina, POR_PAGINA);
  const enArbol = vista === 'arbol';
  const mostrados = filtro === 'vendedores' ? SIN_FILAS : enArbol ? visibles : pag.items;

  // Lo que se le debe a cada contacto (calculado de compras y marcas de pago existentes), solo de los que se ven.
  const pendientePorContacto = useMemo(() => {
    const mapa = {};
    if (cargandoCuentas) return mapa;
    mostrados.forEach((c) => {
      const { totales } = calcularCuenta(c, semanas, vinculaciones, desde);
      mapa[c.id] = { ...totales, pendiente: totales.pendiente + deudaInicialAbierta(c, saldos, desde) };
    });
    return mapa;
  }, [mostrados, semanas, vinculaciones, saldos, desde, cargandoCuentas]);

  const mostrarAviso = (texto) => {
    setAviso(texto);
    setTimeout(() => setAviso(''), 3500);
  };

  // Árbol: arrastrar un contacto de una rama a otra le cambia la etiqueta (o el grupo de reparto).
  const mismaEt = (a, b) => String(a).toLowerCase() === String(b).toLowerCase();
  const moverEnArbol = async ({ id, de, a, copiar }) => {
    try {
      if (criterio === 'etiquetas') {
        const c = contactos.find((x) => x.id === id);
        if (!c) return;
        let et = (c.etiquetas || []).filter((t) => copiar || de == null || !mismaEt(t, de));
        if (a && !et.some((t) => mismaEt(t, a))) et = [...et, a];
        await actualizarContacto(id, { etiquetas: et });
      } else if (criterio === 'grupos') {
        const quitar = !copiar && de ? (grupos || []).find((g) => g.id === de) : null;
        const poner = a ? (grupos || []).find((g) => g.id === a) : null;
        if (quitar) await cambiarGrupo(quitar.id, { miembros: (quitar.miembros || []).filter((m) => m !== id) });
        if (poner && !(poner.miembros || []).includes(id)) await cambiarGrupo(poner.id, { miembros: [...(poner.miembros || []), id] });
      }
    } catch (e) { console.error(e); mostrarAviso('No se pudo mover el contacto'); }
  };
  const crearRama = async (nombre) => {
    try {
      if (criterio === 'etiquetas') await catalogo.crear(nombre);
      else if (criterio === 'grupos') await crearGrupo({ nombre, color: ['#6A8899', '#1fb5a8', '#e07a5f', '#8e6bbf', '#b7892b', '#3d9970', '#c0392b'][(grupos?.length || 0) % 7] });
    } catch (e) { console.error(e); mostrarAviso('No se pudo crear'); }
  };

  // ── Vendedores ──
  const irA = (clave, filtroVenta = SIN_FILTRO) => { setFiltro(clave); setVenta(filtroVenta); setMarcados(new Set()); setDestino(''); setPagina(1); };
  const filtrarVenta = (f) => { setVenta(f); setMarcados(new Set()); setPagina(1); };
  const marcar = (ids, si) => setMarcados((m) => { const n = new Set(m); ids.forEach((id) => (si ? n.add(id) : n.delete(id))); return n; });
  const sumarA = (id) => { irA('clientes', { vendedor: 'sin', canal: '' }); setBusqueda(''); setDestino(`v:${id}`); setVista('lista'); };
  const pasarMarcados = async () => {
    const ids = [...marcados];
    const [que, valor] = destino.split(':');
    const cuantos = `${ids.length} ${ids.length === 1 ? 'cliente' : 'clientes'}`;
    setPasando(true);
    try {
      if (que === 'v') await ponerVendedor(ids, valor); else await ponerCanal(ids, valor);
      mostrarAviso(que === 'c' ? `${cuantos}: ahora ${CANALES[valor]}` : valor ? `${cuantos} de ${vendedorDe(valor)?.nombre}` : `${cuantos} sin vendedor`);
      setMarcados(new Set());
    } catch (e) { console.error(e); mostrarAviso('No se pudo guardar. Probá de nuevo.'); } finally { setPasando(false); }
  };

  const abrirNuevo = () => setModal({ contacto: null, nombre: busqueda.trim() });
  // Desde una rama del árbol: el contacto nuevo nace con esa etiqueta (o dentro de ese grupo).
  const abrirNuevoEn = (r) => setModal({ contacto: null, nombre: '', etiquetas: criterio === 'etiquetas' ? [r.valor] : [], grupoId: criterio === 'grupos' ? r.valor : null });

  const abrirEditar = (c) => setModal({ contacto: c, nombre: '' });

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

  const usuario = auth.currentUser?.displayName || auth.currentUser?.email || 'Sesión iniciada';
  const dinero = (n) => new Intl.NumberFormat('es-AR', { style: 'currency', currency: 'ARS', maximumFractionDigits: 0 }).format(n);

  return (
    <div className="fz-pagina ct-pagina">
      <header className="fz-zona" role="banner">
        <div>
          <h1>PROVEEDORES Y CLIENTES</h1>
          <div className="fz-zona__sub">Pedidos, boletas y pagos usan esta lista.</div>
        </div>
        <LogoTrinidad className="fz-zona__inicio" claseImagen="fz-zona__logo" />
        <div className="fz-zona__sp" />
        <span className="fz-pill">{conteos.todos} {conteos.todos === 1 ? 'contacto' : 'contactos'}</span>
        <span className="fz-pill">{usuario}</span>
        <BotonBuscador />
        <CampanaAvisos />
      </header>

      <div className="fz-tabs" role="tablist" aria-label="Filtrar contactos">
        {FILTROS.map(([clave, etiqueta]) => (
          <button key={clave} data-ir={`contactos-${clave}`} type="button" role="tab" className="fz-tab"
            aria-selected={filtro === clave} onClick={() => irA(clave)}>
            {etiqueta} <span className="ct-cuenta">{conteos[clave]}</span>
          </button>
        ))}
      </div>

      <div className="fz-layout">
        <main className="fz-cuerpo" role="tabpanel">
          {aviso && <div className="ct-ok" role="status">{aviso}</div>}

          {filtro === 'vendedores' ? (
            <VendedoresTab contactos={contactos} vendedores={vendedores} onAviso={mostrarAviso} onSumarClientes={sumarA}
              onVerClientes={(id) => { irA('clientes', { vendedor: id, canal: '' }); setBusqueda(''); }} />
          ) : (<>
          <div className="fz-barra" data-ir="contactos-buscar">
            <input
              className="fz-input ct-buscar" type="search" aria-label="Buscar contacto"
              value={busqueda} onChange={(e) => { setBusqueda(e.target.value); setPagina(1); }}
              placeholder="Buscar por nombre, alias, #etiqueta o teléfono"
            />
            <span className="fz-suave">{visibles.length} {visibles.length === 1 ? 'resultado' : 'resultados'}</span>
            <span className="fz-zona__sp" />
            <div role="group" aria-label="Vista" className="ct-arbol__barra" style={{ margin: 0 }}>
              <button type="button" className="fz-btn fz-btn--sec" aria-pressed={vista === 'lista'} onClick={() => cambiarVista('lista')}>Lista</button>
              <button type="button" className="fz-btn fz-btn--sec" data-ir="contactos-arbol" aria-pressed={vista === 'arbol'} onClick={() => cambiarVista('arbol')}>Árbol</button>
            </div>
            <button type="button" data-ir="contacto-nuevo" className="fz-btn" onClick={abrirNuevo}>+ Nuevo contacto</button>
          </div>

          {sinContacto.length > 0 && (
            <div className="ct-sin">
              <button type="button" className="ct-sin__cab" aria-expanded={panelSinContacto} onClick={() => setPanelSinContacto((v) => !v)}>
                <span>
                  <strong>{sinContacto.length} {sinContacto.length === 1 ? 'nombre' : 'nombres'} en saldos sin contacto</strong>
                  <span className="fz-suave ct-sin__ayuda">Pueden ser personas nuevas o el mismo nombre mal escrito. Unilos para ver todo junto en la ficha.</span>
                </span>
                <span className="ct-sin__flecha" aria-hidden="true">{panelSinContacto ? '▲' : '▼'}</span>
              </button>
              {panelSinContacto && sinContacto.map((item) => (
                <div key={item.clave} className="ct-sin__fila">
                  <div className="ct-sin__nombre">
                    <strong>{item.nombre}</strong>
                    <span className="fz-suave">{item.saldos} {item.saldos === 1 ? 'saldo' : 'saldos'}</span>
                  </div>
                  <button type="button" className="fz-btn" onClick={() => crearDesdeNombre(item)}>Crear contacto</button>
                  <button type="button" className="fz-btn fz-btn--sec" onClick={() => setNombreParaAlias(item.nombre)}>Es otro nombre de…</button>
                </div>
              ))}
            </div>
          )}

          {enClientes && (
            <div className="vd-filtros" role="group" aria-label="Filtrar clientes">
              <FiltrosVenta filtro={venta} onCambiar={filtrarVenta} vendedores={vendedores} rotuloCanal="Compra por" />
              {(venta.vendedor || venta.canal) && <button type="button" className="fz-btn fz-btn--sec" onClick={() => filtrarVenta(SIN_FILTRO)}>Sacar filtros</button>}
            </div>
          )}
          {enClientes && !enArbol && (marcados.size > 0 || destino) && (
            <div className="vd-pasar" role="group" aria-label="Pasar los clientes marcados">
              <strong>{marcados.size ? `${marcados.size} ${marcados.size === 1 ? 'marcado' : 'marcados'}` : 'Marcá los clientes en la lista'}</strong>
              {marcados.size < visibles.length && <button type="button" className="fz-btn fz-btn--sec" onClick={() => marcar(visibles.map((c) => c.id), true)}>Marcar los {visibles.length.toLocaleString('es-AR')}</button>}
              <select className="vd-sel" aria-label="A dónde pasan" value={destino} onChange={(e) => setDestino(e.target.value)}>
                <option value="">Pasarlos a…</option>
                <optgroup label="Vendedor">
                  {vendedores.map((v) => <option key={v.id} value={`v:${v.id}`}>{v.nombre}</option>)}
                  <option value="v:">Sin vendedor</option>
                </optgroup>
                <optgroup label="Compran por">{Object.entries(CANALES).map(([k, t]) => <option key={k} value={`c:${k}`}>{t}</option>)}</optgroup>
              </select>
              <button type="button" className="fz-btn" disabled={!marcados.size || !destino || pasando} onClick={pasarMarcados}>{pasando ? 'Guardando…' : 'Guardar'}</button>
              <button type="button" className="fz-btn fz-btn--sec" onClick={() => { setMarcados(new Set()); setDestino(''); }}>Cancelar</button>
            </div>
          )}

          {loading ? (
            <div className="fz-vacio">Cargando…</div>
          ) : error ? (
            <div className="fz-aviso" role="alert">No se pudieron cargar los contactos: {error}</div>
          ) : visibles.length === 0 ? (
            <div className="fz-vacio">
              {busqueda.trim() ? `Sin resultados para "${busqueda.trim()}".` : 'No hay contactos en esta vista.'}
              {busqueda.trim() && filtro !== 'archivados' && (
                <div style={{ marginTop: 12 }}>
                  <button type="button" className="fz-btn fz-btn--sec" onClick={abrirNuevo}>+ Crear "{busqueda.trim()}"</button>
                </div>
              )}
            </div>
          ) : enArbol ? (
            <ArbolContactos contactos={visibles} grupos={grupos || []} etiquetasExtra={catalogo.lista} onMover={moverEnArbol} onCrearRama={crearRama} onNuevoEn={abrirNuevoEn} criterio={criterio} onCriterio={setCriterio}
              pendientePorContacto={pendientePorContacto} dinero={dinero} onFicha={setFichaId} onEditar={abrirEditar} onEtiqueta={setBusqueda} />
          ) : (
            <div className="ct-scroll">
              <table className="fz-tabla ct-tabla">
                <thead>
                  <tr>
                    {enClientes && (
                      <th scope="col"><input type="checkbox" className="vd-check" aria-label="Marcar los de esta página"
                        checked={pag.items.every((c) => marcados.has(c.id))} onChange={(e) => marcar(pag.items.map((c) => c.id), e.target.checked)} /></th>
                    )}
                    <th scope="col">Nombre</th>
                    <th scope="col">{enClientes ? 'Vendedor' : 'Es'}</th>
                    <th scope="col">Teléfono y dirección</th>
                    <th scope="col" className="fz-der">A pagar</th>
                    <th scope="col"><span className="visually-hidden">Acciones</span></th>
                  </tr>
                </thead>
                <tbody>
                  {pag.items.map((c) => {
                    const archivado = c.activo === false;
                    const debo = pendientePorContacto[c.id]?.pendiente || 0;
                    const tels = telefonosConNombre(c).map(textoTelefono).join(' · ');
                    return (
                      <tr key={c.id} className={archivado ? 'ct-archivado' : ''}>
                        {enClientes && <td><input type="checkbox" className="vd-check" aria-label={`Marcar a ${c.nombre}`} checked={marcados.has(c.id)} onChange={(e) => marcar([c.id], e.target.checked)} /></td>}
                        <td>
                          <div className="ct-nombre">{c.nombre}</div>
                          {((c.etiquetas || []).length > 0 || (c.alias || []).length > 0) && (
                            <div className="ct-sub">
                              <Hashtags etiquetas={c.etiquetas || []} onClick={setBusqueda} />
                              {(c.alias || []).length > 0 && <span className="fz-suave">También: {c.alias.join(', ')}</span>}
                            </div>
                          )}
                        </td>
                        <td>
                          <div className="ct-roles">
                            {c.roles?.cliente && (enClientes || c.vendedorId) && <EtiquetaVendedor vendedor={vendedorDe(c.vendedorId)} titulo="Vendedor" />}
                            {enClientes && canalHabitual(c) === 'local' && <span className="fz-etq fz-etq--info">Local</span>}
                            {!enClientes && c.roles?.proveedor && <span className="fz-etq fz-etq--info">Proveedor</span>}
                            {!enClientes && c.roles?.cliente && <span className="fz-etq fz-etq--ok">Cliente</span>}
                            {archivado && <span className="fz-etq fz-etq--falta">Archivado</span>}
                          </div>
                        </td>
                        <td className="fz-suave">
                          {tels || c.contacto?.direccion ? (
                            <>
                              {tels && <div>{tels}</div>}
                              {c.contacto?.direccion && <div>{c.contacto.direccion}</div>}
                            </>
                          ) : '—'}
                        </td>
                        <td className="fz-der">
                          {debo > 0 ? <span className="fz-etq fz-etq--falta">{dinero(debo)}</span> : <span className="fz-suave">—</span>}
                        </td>
                        <td>
                          <div className="ct-acciones">
                            <button type="button" className="fz-btn" onClick={() => setFichaId(c.id)} title="Ver ficha: compras, saldo a pagar y comprobantes">Ficha</button>
                            <button type="button" className="fz-btn fz-btn--sec" onClick={() => abrirEditar(c)}>Editar</button>
                            {archivado ? (
                              <button type="button" className="fz-btn fz-btn--sec" onClick={() => reactivar(c)}>Reactivar</button>
                            ) : (
                              <button type="button" className="fz-btn fz-btn--sec" onClick={() => archivar(c)} title="Sale de los selectores; conserva el historial">Archivar</button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
              <Paginador datos={pag} onPagina={setPagina} singular="contacto" plural="contactos" />
            </div>
          )}
          </>)}
        </main>
      </div>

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
          facturas={facturas || []}
          personas={personas}
          movimientos={movimientos}
          cheques={cheques}
          desde={desde}
          cargando={cargandoCuentas || !facturas}
          onClose={() => setFichaId(null)}
          onEditar={() => { const c = contactos.find((x) => x.id === fichaId); setFichaId(null); if (c) abrirEditar(c); }}
        />
      )}

      {/* Modal crear / editar */}
      {modal && (
        <ContactoFormModal
          etiquetasUsadas={etiquetasUsadas}
          variante="facturacion"
          contacto={modal.contacto}
          nombreInicial={modal.nombre}
          etiquetasIniciales={modal.etiquetas || []}
          buscarExacto={buscarExacto}
          buscarParecidos={buscarParecidos}
          crearContacto={crearContacto}
          actualizarContacto={actualizarContacto}
          onClose={() => setModal(null)}
          onGuardado={({ id, nombre, creado }) => {
            const g = creado && modal.grupoId ? (grupos || []).find((x) => x.id === modal.grupoId) : null;
            if (g) cambiarGrupo(g.id, { miembros: [...new Set([...(g.miembros || []), id])] }).catch((e) => console.error(e));
            mostrarAviso(`"${nombre}" ${creado ? 'creado' : 'actualizado'}`);
          }}
        />
      )}
    </div>
  );
};

export default Contactos;


