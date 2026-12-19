// Pedidos: mensajes de WhatsApp a los clientes y recepción de lo que piden.
// Diseño: README-PEDIDOS-WHATSAPP.md (sección 6). Plan por fases: README-PEDIDOS-IMPLEMENTACION.md.
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLocation, useSearchParams } from 'react-router-dom';
import { getLocalDateString } from '../utils/date';
import { aAviso } from '../utils/avisos';
import { useContactos } from '../hooks/useContactos';
import { usePedidos } from '../hooks/usePedidos';
import { usePedidosMensajes } from '../hooks/usePedidosMensajes';
import { usePedidosWeb } from '../hooks/usePedidosWeb';
import { usePagosRecibidos } from '../hooks/usePagosRecibidos';
import EntrantesTab from '../components/pedidos/EntrantesTab';
import FijosTab from '../components/pedidos/fijos/FijosTab';
import RespuestasTab from '../components/pedidos/RespuestasTab';
import PagosTab from '../components/pedidos/PagosTab';
import ConexionTab from '../components/pedidos/ConexionTab';
import CatalogoTab from '../components/pedidos/catalogo/CatalogoTab';
import PedidosEncabezado from '../components/pedidos/PedidosEncabezado';
import PedidosTabs from '../components/pedidos/PedidosTabs';
import PedidosMenuLateral from '../components/pedidos/PedidosMenuLateral';
import { IndicadorConexion } from '../components/pedidos/ui';
import ContactoFormModal from '../components/ContactoFormModal';
import {
  IconCalendar, IconChat, IconClipboard, IconSettings, IconBox, IconBank,
} from '../components/gestionSemanal/icons';
import './Pedidos.css';

// Desde Pedidos casi siempre se crea un cliente: arranca con "Cliente" prendido y "Proveedor" apagado.
const ROLES_NUEVO = { proveedor: false, cliente: true };

const PESTANAS = [
  { clave: 'entrantes', titulo: 'Entrantes', Icono: IconBox },
  { clave: 'fijos', titulo: 'Clientes fijos', Icono: IconCalendar },
  { clave: 'respuestas', titulo: 'Respuestas', Icono: IconChat },
  { clave: 'pagos', titulo: 'Pagos recibidos', Icono: IconBank },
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
  // Formulario de la ficha (el mismo de "Nuevo" en Proveedores y Clientes): { contacto, nombreInicial, paraFijos }
  const [ficha, setFicha] = useState(null);

  const {
    activos, actualizarContacto, buscarExacto, buscarParecidos, crearContacto, guardarFijo, quitarFijo,
    loading: cargandoContactos,
  } = useContactos();
  const clientes = useMemo(() => activos.filter((c) => c.roles?.cliente), [activos]);

  const mensajes = usePedidosMensajes();
  const pedidosHoy = usePedidos(hoy);
  const web = usePedidosWeb();
  const pagos = usePagosRecibidos();

  // Cuándo escribió el bot por última vez (en cualquier pedido suyo)
  const ultimoDelBot = Math.max(0, ...[...web.pendientes, ...web.resueltos].map((p) => aAviso(p).momento));
  const contadores = { entrantes: web.pendientes.length, respuestas: mensajes.entrantesNuevos.length, pagos: pagos.porConfirmar.length };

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

  // Un cliente fijo es una ficha de Proveedores y Clientes con `fijo`: no se crea ni se guarda otra cosa.
  const agregarAFijos = (id) => guardarFijo(id, { dias: [2, 5], activo: true, baja: false });

  const guardarTelefono = async (id, telefono) => {
    const listo = await actualizarContacto(id, { telefono });
    if (!listo.ok) throw new Error(listo.motivo);
  };

  const alGuardarFicha = ({ id, roles, creado }) => {
    if (ficha?.paraFijos && creado && roles.cliente) agregarAFijos(id).catch((e) => console.error(e));
    if (!ficha?.paraFijos && roles.cliente) cambiarPestana('fijos');
  };

  const abrirAlta = () => {
    setMenuAbierto(false);
    setFicha({ contacto: null, nombreInicial: '', paraFijos: false });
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

  const cargando = cargandoContactos || mensajes.loading;
  const error = mensajes.error;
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
            clientes={clientes}
            todos={activos}
            onAgregar={agregarAFijos}
            onGuardarTelefono={guardarTelefono}
            onCrear={(nombreInicial) => setFicha({ contacto: null, nombreInicial, paraFijos: true })}
            onCambiar={guardarFijo}
            onEditarFicha={(id) => setFicha({ contacto: activos.find((c) => c.id === id) || null, nombreInicial: '', paraFijos: true })}
            onQuitar={quitarFijo}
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

        {pestana === 'pagos' && <PagosTab datos={pagos} />}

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

      {ficha && (
        <ContactoFormModal
          contacto={ficha.contacto}
          nombreInicial={ficha.nombreInicial}
          rolesIniciales={ROLES_NUEVO}
          telefonoObligatorio={ficha.paraFijos}
          titulo={ficha.paraFijos ? 'Cliente fijo nuevo' : null}
          buscarExacto={buscarExacto}
          buscarParecidos={buscarParecidos}
          crearContacto={crearContacto}
          actualizarContacto={actualizarContacto}
          onClose={() => setFicha(null)}
          onGuardado={alGuardarFicha}
        />
      )}
    </div>
  );
};

export default Pedidos;
