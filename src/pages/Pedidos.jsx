// Pedidos: mensajes de WhatsApp a los clientes y recepción de lo que piden.
// Diseño: README-PEDIDOS-WHATSAPP.md (sección 6). Plan por fases: README-PEDIDOS-IMPLEMENTACION.md.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getLocalDateString } from '../utils/date';
import { aAviso } from '../utils/avisos';
import { useContactos } from '../hooks/useContactos';
import { usePedidos } from '../hooks/usePedidos';
import { usePedidosProgramacion } from '../hooks/usePedidosProgramacion';
import { usePedidosMensajes } from '../hooks/usePedidosMensajes';
import { usePedidosWeb } from '../hooks/usePedidosWeb';
import EntrantesTab from '../components/pedidos/EntrantesTab';
import FijosTab from '../components/pedidos/fijos/FijosTab';
import RespuestasTab from '../components/pedidos/RespuestasTab';
import ConexionTab from '../components/pedidos/ConexionTab';
import CatalogoTab from '../components/pedidos/catalogo/CatalogoTab';
import PedidosEncabezado from '../components/pedidos/PedidosEncabezado';
import PedidosTabs from '../components/pedidos/PedidosTabs';
import PedidosMenuLateral from '../components/pedidos/PedidosMenuLateral';
import { IndicadorConexion } from '../components/pedidos/ui';
import ContactoFormModal from '../components/ContactoFormModal';
import {
  IconCalendar, IconChat, IconClipboard, IconSettings, IconBox,
} from '../components/gestionSemanal/icons';
import './Pedidos.css';

// Desde Pedidos casi siempre se crea un cliente: arranca con "Cliente" prendido y "Proveedor" apagado.
const ROLES_NUEVO = { proveedor: false, cliente: true };

const PESTANAS = [
  { clave: 'entrantes', titulo: 'Entrantes', Icono: IconBox },
  { clave: 'fijos', titulo: 'Clientes fijos', Icono: IconCalendar },
  { clave: 'respuestas', titulo: 'Respuestas', Icono: IconChat },
  { clave: 'catalogo', titulo: 'Lo que contesta el bot', Icono: IconClipboard },
  { clave: 'conexion', titulo: 'Estado del bot', Icono: IconSettings },
];

const Pedidos = () => {
  const hoy = getLocalDateString();
  // Los accesos directos del inicio entran con /pedidos?pestana=…
  const [parametros] = useSearchParams();
  const pedida = parametros.get('pestana');
  const inicial = Math.max(0, PESTANAS.findIndex((p) => p.clave === pedida));
  const [pestana, setPestana] = useState(PESTANAS[inicial].clave);
  const [direccion, setDireccion] = useState(1);
  const indiceAnterior = useRef(inicial);
  const [menuAbierto, setMenuAbierto] = useState(false);
  const [creando, setCreando] = useState(false);

  const {
    activos, actualizarContacto, buscarExacto, buscarParecidos, crearContacto, loading: cargandoContactos,
  } = useContactos();
  const clientes = useMemo(() => activos.filter((c) => c.roles?.cliente), [activos]);

  const programacion = usePedidosProgramacion();
  const mensajes = usePedidosMensajes();
  const pedidosHoy = usePedidos(hoy);
  const web = usePedidosWeb();

  // Cuándo escribió el bot por última vez (en cualquier pedido suyo)
  const ultimoDelBot = Math.max(0, ...[...web.pendientes, ...web.resueltos].map((p) => aAviso(p).momento));
  const contadores = { entrantes: web.pendientes.length, respuestas: mensajes.entrantesNuevos.length };

  const cambiarPestana = (clave) => {
    const nuevo = PESTANAS.findIndex((p) => p.clave === clave);
    setDireccion(nuevo >= indiceAnterior.current ? 1 : -1);
    indiceAnterior.current = nuevo;
    setPestana(clave);
    setMenuAbierto(false);
  };

  // Al tocar un aviso estando ya en Pedidos, se vuelve a Entrantes.
  const { key: navegacion, state: destino } = useLocation();
  useEffect(() => {
    if (destino?.pestana === 'entrantes') {
      indiceAnterior.current = 0;
      setDireccion(-1);
      setPestana('entrantes');
    }
  }, [navegacion, destino]);

  // Entra al grupo para los dos repartos. Si ya existe como contacto, se reutiliza y se le pone el número.
  const agregarAFijos = async (nombre, telefono, saludo) => {
    const { id, nombre: guardado } = await crearContacto(nombre, ROLES_NUEVO);
    const listo = await actualizarContacto(id, { telefono });
    if (!listo.ok) throw new Error(listo.motivo);
    await programacion.guardar(id, { cliente: guardado, dias: [2, 5], activo: true, baja: false, saludo });
  };

  const alCrearContacto = ({ roles }) => {
    if (roles.cliente) cambiarPestana('fijos');
  };

  const abrirAlta = () => {
    setMenuAbierto(false);
    setCreando(true);
  };

  const pasarAPedido = async (mensaje, renglones) => {
    const pedidoId = await pedidosHoy.crearPedido({
      cliente: mensaje.cliente,
      clienteId: mensaje.clienteId,
      origen: mensaje.origen === 'whatsapp' ? 'whatsapp' : 'manual',
      renglones,
      notas: 'Respuesta de WhatsApp',
      confirmado: true, // la leyó y la pasó una persona
    });
    await mensajes.marcarProcesado(mensaje.id, pedidoId);
  };

  const cargando = cargandoContactos || programacion.loading || mensajes.loading;
  const error = programacion.error || mensajes.error;
  const titulo = PESTANAS.find((p) => p.clave === pestana).titulo;

  return (
    <div className="pedidos-page">
      <PedidosEncabezado
        titulo={titulo}
        ultimo={ultimoDelBot}
        onMenu={() => setMenuAbierto(true)}
        onNuevo={abrirAlta}
        onIrAConexion={() => cambiarPestana('conexion')}
      />

      <div className="pedidos-solo-celular" style={{ marginBottom: 12 }}>
        <div style={{ flex: 1 }}>
          <IndicadorConexion ultimo={ultimoDelBot} onClick={() => cambiarPestana('conexion')} />
        </div>
      </div>

      {error && <div style={{ color: '#8b1c26', marginBottom: 12 }}>No se pudieron cargar los datos: {error}</div>}

      <PedidosTabs
        pestanas={PESTANAS}
        activa={pestana}
        onCambiar={cambiarPestana}
        contadores={contadores}
        direccion={direccion}
      >
        {pestana === 'entrantes' && <EntrantesTab datos={web} />}

        {cargando && pestana !== 'entrantes' && <div style={{ color: '#6c757d', padding: 12 }}>Cargando…</div>}

        {!cargando && pestana === 'fijos' && (
          <FijosTab
            contactos={clientes}
            programacion={programacion}
            onAgregar={agregarAFijos}
            onGuardarTelefono={(id, telefono) => actualizarContacto(id, { telefono })}
          />
        )}

        {!cargando && pestana === 'respuestas' && (
          <RespuestasTab
            nuevos={mensajes.entrantesNuevos}
            resueltos={mensajes.entrantesResueltos}
            onPasarAPedido={pasarAPedido}
            onDescartar={mensajes.descartar}
          />
        )}

        {pestana === 'catalogo' && <CatalogoTab />}

        {!cargando && pestana === 'conexion' && (
          <ConexionTab ultimo={ultimoDelBot} />
        )}
      </PedidosTabs>

      <PedidosMenuLateral
        abierto={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        pestanas={PESTANAS}
        activa={pestana}
        onElegir={cambiarPestana}
        contadores={contadores}
        ultimo={ultimoDelBot}
        onNuevo={abrirAlta}
        onIrAConexion={() => cambiarPestana('conexion')}
      />

      {creando && (
        <ContactoFormModal
          rolesIniciales={ROLES_NUEVO}
          buscarExacto={buscarExacto}
          buscarParecidos={buscarParecidos}
          crearContacto={crearContacto}
          actualizarContacto={actualizarContacto}
          onClose={() => setCreando(false)}
          onGuardado={alCrearContacto}
        />
      )}
    </div>
  );
};

export default Pedidos;
