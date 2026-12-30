import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import CuentasDelDia from '../components/hoy/CuentasDelDia';
import Plegable from '../components/hoy/Plegable';
import { esDeCuentas } from '../utils/cuentasDia';
import { getLocalDateString } from '../utils/date';
import {
  estaResuelto, fechaLarga, pendientesDe, sumarDias,
} from '../utils/pesadas';
import { MATCH_SEGURO, reconocerCorte } from '../utils/cortes';
import { normalizarNombre } from '../utils/nombres';
import { entradaDesdePesada } from '../acciones/pesadas';
import { usePesadas } from '../hooks/usePesadas';
import { useContactos } from '../hooks/useContactos';
import { useCortes } from '../hooks/useCortes';
import { usePreciosReferencia } from '../hooks/usePreciosReferencia';
import { useGestionSemanal } from '../firebase/hooks';
import { useFirebase, usePuede } from '../contexts/FirebaseContext';
import PesadaCard from '../components/hoy/PesadaCard';
import IngresarMercaderiaModal from '../components/hoy/IngresarMercaderiaModal';
import AgendaBloque from '../components/hoy/AgendaBloque';
import PedidosBloque from '../components/hoy/PedidosBloque';
import { usePedidos } from '../hooks/usePedidos';
import DeudoresBloque from '../components/hoy/DeudoresBloque';
import AlarmasAgenda from '../components/hoy/AlarmasAgenda';
import AvisoPedidosWeb from '../components/hoy/AvisoPedidosWeb';
import { useAgenda } from '../hooks/useAgenda';
import ConfirmModal from '../components/ConfirmModal';
import { IconChevronLeft, IconChevronRight, IconPlus } from '../components/gestionSemanal/icons';
import EncabezadoZona from '../components/marca/EncabezadoZona';
import './Hoy.css';

const capitalizar = (t) => t.charAt(0).toUpperCase() + t.slice(1);

// Chip de acción: pill suave con los tokens de NEWLOOK (no el azul de Bootstrap).
const chip = (activo = false) => ({
  display: 'inline-flex', alignItems: 'center', gap: 6,
  padding: '8px 14px', borderRadius: 4, fontSize: '0.88rem', fontWeight: 700,
  border: '1px solid #0f2336',
  background: activo ? '#b7892b' : '#0f2336',
  color: '#fff',
  cursor: 'pointer', transition: 'background .15s, transform .15s',
});

const Hoy = () => {
  const hoy = getLocalDateString();
  // Cada uno ve lo de su trabajo: el gerente todo; quien carga kilos, pedidos y pesadas; quien hace el reparto, los pedidos.
  const puede = usePuede();
  const esGerente = puede('gerente');
  const cargaKilos = puede('kilos');
  const [fecha, setFecha] = useState(hoy);
  const [activaId, setActivaId] = useState(null);
  const [mostrarForm, setMostrarForm] = useState(false);
  const [busquedaProv, setBusquedaProv] = useState('');
  const [remito, setRemito] = useState('');
  const [errorForm, setErrorForm] = useState('');
  const [aEliminar, setAEliminar] = useState(null);

  // Acceso directo "Nueva pesada" del inicio: /hoy?ir=pesada
  const [parametros] = useSearchParams();
  const irAPesada = parametros.get('ir') === 'pesada';
  useEffect(() => { if (irAPesada) setMostrarForm(true); }, [irAPesada]);

  const [ingreso, setIngreso] = useState(null); // { pesadaId, pendientes, autoResueltos }

  const {
    pesadas, loading, error, crearPesada, agregarKg, quitarKg,
    resolverTexto, marcarIngresada, eliminarPesadaVacia,
    cambiarEstado, habilitarReingreso, guardarRemito,
  } = usePesadas(fecha, { activo: cargaKilos });
  const agenda = useAgenda(fecha, { anteriores: true, activo: esGerente });
  const agendaHoy = useAgenda(hoy, { activo: esGerente }); // alarmas: siempre las de hoy, aunque se esté mirando otro día
  const pedidos = usePedidos(fecha);
  const { proveedores, activos: contactosActivos, buscarExacto, crearContacto } = useContactos();
  const clientes = useMemo(() => contactosActivos.filter((c) => c.roles?.cliente), [contactosActivos]);
  const { activos: cortesActivos, categorias, crearCorte, agregarAlias } = useCortes({ activo: cargaKilos });
  const { referenciaPara, usoCortesDe, usoGlobalCortes, listo: historialListo } = usePreciosReferencia({ activo: esGerente });
  const { user } = useFirebase();
  const { agregarMercaderia, semanaActiva } = useGestionSemanal(user?.uid, { activo: esGerente });
  const [aDescartar, setADescartar] = useState(null);
  const [verDescartadas, setVerDescartadas] = useState(false);

  const consulta = normalizarNombre(busquedaProv);
  const opcionesProv = useMemo(() => {
    const lista = consulta
      ? proveedores.filter((c) => normalizarNombre(c.nombre).includes(consulta)
        || (c.alias || []).some((a) => normalizarNombre(a).includes(consulta)))
      : proveedores;
    return lista.slice(0, 8);
  }, [consulta, proveedores]);
  const exactoProv = consulta ? buscarExacto(busquedaProv) : null;

  const cerrarForm = () => {
    setMostrarForm(false);
    setBusquedaProv('');
    setRemito('');
    setErrorForm('');
  };

  const crearConProveedor = async (contacto) => {
    try {
      const id = await crearPesada({
        proveedor: contacto.nombre,
        proveedorId: contacto.id || null,
        remitoNumero: remito,
      });
      setActivaId(id);
      cerrarForm();
    } catch (err) {
      console.error(err);
      setErrorForm('No se pudo crear la pesada. Probá de nuevo');
    }
  };

  const crearConNombreNuevo = async () => {
    try {
      const { id, nombre } = await crearContacto(busquedaProv, { proveedor: true });
      await crearConProveedor({ id, nombre });
    } catch (err) {
      setErrorForm(err.message || 'No se pudo crear el proveedor');
    }
  };

  const onEnterProveedor = (e) => {
    if (e.key !== 'Enter') return;
    e.preventDefault();
    if (exactoProv && exactoProv.activo !== false) return crearConProveedor(exactoProv);
    if (opcionesProv.length > 0) return crearConProveedor(opcionesProv[0]);
    if (consulta && esGerente) return crearConNombreNuevo();
    return undefined;
  };

  const confirmarEliminar = async () => {
    const p = aEliminar;
    setAEliminar(null);
    if (!p) return;
    try {
      await eliminarPesadaVacia(p.id);
      if (activaId === p.id) setActivaId(null);
    } catch (err) {
      console.error(err);
    }
  };

  /** Aplica una decisión (existente o nuevo) a un texto sin validar. Devuelve { corteId, corte }. */
  const aplicarDecision = async (pesadaId, pendiente, decision) => {
    let corteId;
    let nombre;
    if (decision.modo === 'nuevo') {
      const creado = await crearCorte(decision.nombreNuevo, decision.categoria);
      corteId = creado.id;
      nombre = creado.nombre;
    } else {
      const elegido = cortesActivos.find((c) => c.id === decision.corteId);
      if (!elegido) throw new Error('Elegí un corte');
      corteId = elegido.id;
      nombre = elegido.nombre;
    }
    await resolverTexto(pesadaId, pendiente.textoNorm, { corteId, corte: nombre });
    // Recordar el texto como alias: solo si es distinto del nombre del corte
    if (decision.recordar !== false && normalizarNombre(pendiente.texto) !== normalizarNombre(nombre)) {
      await agregarAlias(corteId, pendiente.texto);
    }
    return { corteId, corte: nombre };
  };

  const resolverDesdeTarjeta = (pesada, pendiente, decision) => aplicarDecision(pesada.id, pendiente, decision);

  /**
   * Al tocar "Ingresar": primero se vuelve a reconocer lo pendiente (el catálogo pudo cambiar);
   * lo que ahora coincide con seguridad se resuelve solo y el resto pasa a "Revisar cortes".
   */
  const abrirIngreso = async (pesada) => {
    const autoResueltos = {};
    const restantes = [];
    for (const p of pendientesDe(pesada.pesadas || [])) {
      const rec = reconocerCorte(p.texto, cortesActivos);
      if (rec && MATCH_SEGURO.includes(rec.match)) {
        autoResueltos[p.textoNorm] = { corteId: rec.corteId, corte: rec.corte };
        await resolverTexto(pesada.id, p.textoNorm, { corteId: rec.corteId, corte: rec.corte });
      } else {
        restantes.push({ ...p, candidatos: rec?.candidatos?.length ? rec.candidatos : p.candidatos });
      }
    }
    setIngreso({ pesadaId: pesada.id, pendientes: restantes, autoResueltos });
  };

  const confirmarIngreso = async ({ decisiones, precios }) => {
    const pesada = pesadas.find((p) => p.id === ingreso.pesadaId);
    if (!pesada) throw new Error('No se encontró la pesada');

    // 1) Resolver lo pendiente (puede crear cortes nuevos y guardar alias)
    const mapa = { ...ingreso.autoResueltos };
    for (const p of ingreso.pendientes) {
      mapa[p.textoNorm] = await aplicarDecision(pesada.id, p, decisiones[p.textoNorm]);
    }

    // 2) Totales con todo resuelto
    const items = (pesada.pesadas || []).map((it) => {
      if (estaResuelto(it)) return it;
      const r = mapa[normalizarNombre(it.texto || it.corte)];
      return r ? { ...it, corteId: r.corteId, corte: r.corte } : it;
    });

    // 3) Entrada de Mercadería (sin precio queda en 0 y se completa allá)
    const entrada = entradaDesdePesada(pesada, items, precios);
    await agregarMercaderia(entrada);
    await marcarIngresada(pesada.id, entrada.id, semanaActiva?.id || null);
    setIngreso(null);
  };

  const pesadaIngreso = ingreso ? pesadas.find((p) => p.id === ingreso.pesadaId) : null;

  // Descartadas fuera de la vista normal (no se borran)
  const visibles = pesadas.filter((p) => p.estado !== 'descartada');
  const descartadas = pesadas.filter((p) => p.estado === 'descartada');

  /** La entrada de Mercadería ya no figura en la semana en la que se ingresó. */
  const entradaEliminada = (p) => p.estado === 'ingresada'
    && !!p.mercaderiaId && !!p.semanaId
    && semanaActiva?.id === p.semanaId
    && !(semanaActiva.mercaderia || []).some((e) => e.id === p.mercaderiaId);

  const confirmarDescartar = async () => {
    const p = aDescartar;
    setADescartar(null);
    if (!p) return;
    try {
      await cambiarEstado(p.id, 'descartada');
      if (activaId === p.id) setActivaId(null);
    } catch (err) {
      console.error(err);
    }
  };

  const esHoy = fecha === hoy;
  const pendientesAgenda = agenda.tareas.filter((t) => !t.hecha && !esDeCuentas(t)).length;

  return (
    <>
    <EncabezadoZona titulo="HOJA DEL DÍA" subtitulo={esGerente ? 'Pedidos, cuentas, pesadas y deudores de la jornada.' : cargaKilos ? 'Pedidos y pesadas de la jornada.' : 'Pedidos de la jornada.'} />
    <div className="hoy-pagina">
      {esGerente && <AlarmasAgenda agendaHoy={agendaHoy} />}
      {/* Encabezado con fecha */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 18 }}>
        <div style={{ flex: 1, minWidth: 200 }}>
          <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.12em' }}>
            Hoja del día
          </div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: '#333' }}>
            {capitalizar(fechaLarga(fecha))}
          </h1>
        </div>
        <div className="hoy-fecha">
          <button type="button" className="hoy-fecha__flecha" onClick={() => setFecha(sumarDias(fecha, -1))} aria-label="Día anterior">
            <IconChevronLeft size={16} />
          </button>
          <input
            type="date"
            className="hoy-fecha__input"
            value={fecha}
            onChange={(e) => e.target.value && setFecha(e.target.value)}
          />
          <button type="button" className="hoy-fecha__flecha" onClick={() => setFecha(sumarDias(fecha, 1))} aria-label="Día siguiente">
            <IconChevronRight size={16} />
          </button>
        </div>
        {!esHoy && (
          <button type="button" style={chip(true)} onClick={() => setFecha(hoy)}>Hoy</button>
        )}
      </div>

      <AvisoPedidosWeb hoy={hoy} fecha={fecha} onIr={setFecha} />

      <div className="hoy-grid" style={esGerente ? undefined : { gridTemplateColumns: 'minmax(0, 1fr)' }}>
      <div className="hoy-main">
      <PedidosBloque datos={pedidos} clientes={clientes} buscarExacto={buscarExacto} puedeAnotar={cargaKilos} esGerente={esGerente} />
      {esGerente && <CuentasDelDia agenda={agenda} esHoy={esHoy} buscarExacto={buscarExacto} />}
      </div>

      {esGerente && (
        <aside className="hoy-side">
          <DeudoresBloque buscarExacto={buscarExacto} agenda={agendaHoy} />
        </aside>
      )}
      </div>

      <div className="hoy-abajo">
      {cargaKilos && <Plegable
        key={irAPesada ? 'pesada' : 'normal'}
        clave="pesadas"
        titulo="Pesadas"
        resumen={visibles.length ? `${visibles.length} ${visibles.length === 1 ? 'proveedor' : 'proveedores'}` : 'sin pesadas'}
        forzarAbierto={irAPesada}
      >
      {/* Pesadas del día */}
      <section className="hoy-zona hoy-zona--pesadas">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, color: '#3a5060', flex: 1 }}>
          Pesadas del día
          {pesadas.length > 0 && (
            <span style={{ marginLeft: 8, fontSize: '0.75rem', fontWeight: 600, color: '#6c757d' }}>
              {pesadas.length}
            </span>
          )}
        </div>
        {!mostrarForm && (
          <button
            type="button"
            data-ir="pesada-nueva"
            style={chip()}
            onClick={() => setMostrarForm(true)}
            onMouseEnter={(e) => { e.currentTarget.style.background = '#1b3a56'; }}
            onMouseLeave={(e) => { e.currentTarget.style.background = '#0f2336'; }}
          >
            <IconPlus size={13} /> Nueva pesada
          </button>
        )}
      </div>

      {mostrarForm && (
        <div style={{ background: 'var(--color-primary-soft)', borderRadius: 4, padding: 14, marginBottom: 12 }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.6fr) minmax(0, 1fr)', gap: 10 }}>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase' }}>Proveedor</div>
              <input
                autoFocus
                type="text"
                className="form-control"
                placeholder="Buscar proveedor…"
                value={busquedaProv}
                onChange={(e) => { setBusquedaProv(e.target.value); setErrorForm(''); }}
                onKeyDown={onEnterProveedor}
              />
            </div>
            <div>
              <div style={{ fontSize: '0.68rem', fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase' }}>Remito (opcional)</div>
              <input
                type="text"
                className="form-control"
                placeholder="N° de remito"
                value={remito}
                onChange={(e) => setRemito(e.target.value)}
              />
            </div>
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
            {opcionesProv.map((c) => (
              <button
                key={c.id}
                type="button"
                style={{ ...chip(), background: '#fff' }}
                onClick={() => crearConProveedor(c)}
              >
                {c.nombre}
              </button>
            ))}
            {esGerente && consulta && !exactoProv && (
              <button type="button" style={chip(true)} onClick={crearConNombreNuevo}>
                Crear proveedor «{busquedaProv.trim()}»
              </button>
            )}
          </div>
          {errorForm && <div style={{ color: '#b45309', fontSize: '0.82rem', marginTop: 8 }}>{errorForm}</div>}
          <div style={{ marginTop: 10 }}>
            <button type="button" style={{ ...chip(), background: '#fff' }} onClick={cerrarForm}>Cancelar</button>
          </div>
        </div>
      )}

      {error && <div className="alert alert-warning">No se pudieron cargar las pesadas: {error}</div>}

      {loading ? (
        <div style={{ color: '#6c757d', padding: 20 }}>Cargando…</div>
      ) : visibles.length === 0 ? (
        <div style={{ color: '#6c757d', padding: '18px 0 20px', textAlign: 'center', fontSize: '0.9rem' }}>
          Sin pesadas este día. Cuando llegue el camión, sumá una con <strong>Nueva pesada</strong>.
        </div>
      ) : (
        <div className="hoy-pesadas">
          {visibles.map((p) => (
            <PesadaCard
              key={p.id}
              pesada={p}
              activa={activaId === p.id}
              onActivar={setActivaId}
              onAgregar={agregarKg}
              onQuitar={quitarKg}
              onEliminar={setAEliminar}
              onResolverTexto={resolverDesdeTarjeta}
              onIngresar={esGerente ? abrirIngreso : null}
              onGuardarRemito={(pes, datos) => guardarRemito(pes.id, datos)}
              onCambiarEstado={(pes, estado) => cambiarEstado(pes.id, estado)}
              onDescartar={setADescartar}
              onHabilitarReingreso={(pes) => habilitarReingreso(pes.id)}
              entradaEliminada={entradaEliminada(p)}
              bloqueado={!!ingreso || !!aEliminar || !!aDescartar}
              cortesCatalogo={cortesActivos}
              categorias={categorias}
            />
          ))}
        </div>
      )}
        {descartadas.length > 0 && (
          <div style={{ marginTop: 10, borderTop: '1px solid var(--color-primary-soft)', paddingTop: 8 }}>
            <button
              type="button"
              onClick={() => setVerDescartadas((v) => !v)}
              style={{ border: 'none', background: 'none', color: '#9ca3af', fontSize: '0.8rem', fontWeight: 600, padding: 0 }}
            >
              {verDescartadas ? '▾' : '▸'} Descartadas ({descartadas.length})
            </button>
            {verDescartadas && (
              <div style={{ marginTop: 6 }}>
                {descartadas.map((p) => (
                  <div key={p.id} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '5px 0', fontSize: '0.86rem', color: '#6c757d' }}>
                    <span style={{ flex: 1 }}>{p.proveedor} · {(p.pesadas || []).length} pesadas</span>
                    <button type="button" style={{ ...chip(), background: '#fff', padding: '2px 10px' }} onClick={() => cambiarEstado(p.id, 'abierta')}>
                      Recuperar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </section>
      </Plegable>}

      {esGerente && <Plegable clave="agenda" titulo="Agenda" resumen={pendientesAgenda ? `${pendientesAgenda} ${pendientesAgenda === 1 ? 'pendiente' : 'pendientes'}` : 'nada pendiente'}>
        <AgendaBloque
          agenda={{ ...agenda, tareas: agenda.tareas.filter((t) => !esDeCuentas(t)), pendientesAnteriores: agenda.pendientesAnteriores.filter((t) => !esDeCuentas(t)) }}
          esHoy={esHoy}
          hoy={hoy}
        />
      </Plegable>}
      </div>

      {ingreso && pesadaIngreso && (
        <IngresarMercaderiaModal
          pesada={pesadaIngreso}
          pendientes={ingreso.pendientes}
          autoResueltos={ingreso.autoResueltos}
          catalogo={cortesActivos}
          categorias={categorias}
          referenciaPara={referenciaPara}
          usoCortesDe={usoCortesDe}
          usoGlobalCortes={usoGlobalCortes}
          historialListo={historialListo}
          onCancelar={() => setIngreso(null)}
          onConfirmar={confirmarIngreso}
        />
      )}

      <ConfirmModal
        isOpen={!!aDescartar}
        onClose={() => setADescartar(null)}
        onConfirm={confirmarDescartar}
        title="Descartar pesada"
        message={aDescartar ? `Se descarta la pesada de ${aDescartar.proveedor}. No se borra: queda en "Descartadas" y se puede recuperar.` : ''}
        confirmText="Descartar"
      />

      <ConfirmModal
        isOpen={!!aEliminar}
        onClose={() => setAEliminar(null)}
        onConfirm={confirmarEliminar}
        title="Eliminar pesada"
        message={aEliminar ? `Se elimina la pesada de ${aEliminar.proveedor}, que no tiene kg cargados.` : ''}
        confirmText="Eliminar"
      />
    </div>
    </>
  );
};

export default Hoy;
