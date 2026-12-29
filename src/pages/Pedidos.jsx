// Pedidos: mensajes de WhatsApp a los clientes y recepción de lo que piden.
// Diseño: README-PEDIDOS-WHATSAPP.md (sección 6). Plan por fases: README-PEDIDOS-IMPLEMENTACION.md.
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { getLocalDateString } from '../utils/date';
import { useContactos } from '../hooks/useContactos';
import { usePedidos } from '../hooks/usePedidos';
import { usePedidosMensajes } from '../hooks/usePedidosMensajes';
import { usePedidosWeb } from '../hooks/usePedidosWeb';
import { usePagosRecibidos } from '../hooks/usePagosRecibidos';
import EntrantesTab from '../components/pedidos/EntrantesTab';
import FijosTab from '../components/pedidos/fijos/FijosTab';
import RespuestasTab from '../components/pedidos/RespuestasTab';
import PagosTab from '../components/pedidos/PagosTab';
import PedidosDiaTab from '../components/pedidos/dia/PedidosDiaTab';
import PedidosBarra from '../components/pedidos/PedidosBarra';
import PedidosLateral from '../components/pedidos/PedidosLateral';
import { ChipWhatsApp, FichaWhatsApp } from '../components/pedidos/EstadoWhatsApp';
import { useEstadoWhatsApp } from '../hooks/useEstadoWhatsApp';
import CatalogoTab from '../components/pedidos/catalogo/CatalogoTab';
import PedidosEncabezado from '../components/pedidos/PedidosEncabezado';
import PedidosTabs from '../components/pedidos/PedidosTabs';
import PedidosMenuLateral from '../components/pedidos/PedidosMenuLateral';
import NuevoCorteModal from '../components/pedidos/catalogo/NuevoCorteModal';
import { useCortes } from '../hooks/useCortes';
import ContactoFormModal from '../components/ContactoFormModal';
import {
  IconCalendar, IconChat, IconClipboard, IconSettings, IconBox, IconBank, IconReceipt,
} from '../components/gestionSemanal/icons';
import './Pedidos.css';

// Desde Pedidos casi siempre se crea un cliente: arranca con "Cliente" prendido y "Proveedor" apagado.
const ROLES_NUEVO = { proveedor: false, cliente: true };

// Dos páginas: /pedidos junta LO QUE ENTRA (lo que mandan los clientes) y /bot LO QUE SALE
// (lo que el bot les manda y contesta, y se configura). Las dos usan este mismo componente.
const TODAS = [
  { clave: 'dia', titulo: 'Pedidos del día', Icono: IconReceipt, grupo: 'entra' },
  { clave: 'entrantes', titulo: 'Entrantes del bot', Icono: IconBox, grupo: 'entra' },
  { clave: 'respuestas', titulo: 'Respuestas de clientes', Icono: IconChat, grupo: 'entra' },
  { clave: 'pagos', titulo: 'Pagos recibidos', Icono: IconBank, grupo: 'entra' },
  { clave: 'catalogo', titulo: 'Precios y respuestas', Icono: IconClipboard, grupo: 'sale' },
  { clave: 'fijos', titulo: 'Mensaje a clientes fijos', Icono: IconCalendar, grupo: 'sale' },
  { clave: 'conexion', titulo: 'Conexión con WhatsApp', Icono: IconSettings, grupo: 'sale' },
];

const RUTA_DE = { entra: '/pedidos', sale: '/bot' };
const grupoDe = (clave) => TODAS.find((p) => p.clave === clave)?.grupo;

const Pedidos = ({ zona = 'entra' }) => {
  const PESTANAS = useMemo(() => TODAS.filter((p) => p.grupo === zona), [zona]);
  const hoy = getLocalDateString();
  const navigate = useNavigate();
  // Los accesos directos del inicio entran con /pedidos?pestana=… o /bot?pestana=…
  const [parametros] = useSearchParams();
  const pedida = parametros.get('pestana');
  const otraZona = pedida && grupoDe(pedida) && grupoDe(pedida) !== zona ? grupoDe(pedida) : null;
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
  const etiquetasUsadas = useMemo(() => [...new Set(activos.flatMap((c) => c.etiquetas || []))].sort((a, b) => a.localeCompare(b, 'es')), [activos]);
  const clientes = useMemo(() => activos.filter((c) => c.roles?.cliente), [activos]);

  const mensajes = usePedidosMensajes();
  const pedidosHoy = usePedidos(hoy);
  const web = usePedidosWeb();
  const pagos = usePagosRecibidos();
  const whatsapp = useEstadoWhatsApp();

  // Cuándo escribió el bot por última vez (en cualquier pedido suyo)
  const ultimoDelBot = web.ultimoDelBot;
  const contadores = { entrantes: web.pendientes.length, respuestas: mensajes.totalNuevos, pagos: pagos.totalPorConfirmar };

  const cambiarPestana = (clave) => {
    const nuevo = PESTANAS.findIndex((p) => p.clave === clave);
    setDireccion(nuevo >= indiceAnterior.current ? 1 : -1);
    indiceAnterior.current = nuevo;
    setPestana(clave);
    setMenuAbierto(false);
  };

  const irAConexion = () => (zona === 'sale' ? cambiarPestana('conexion') : navigate('/bot?pestana=conexion'));

  // Al tocar un aviso estando ya en Pedidos, se vuelve a Entrantes.
  const { key: navegacion, state: destino } = useLocation();
  useEffect(() => {
    if (destino?.pestana === 'entrantes' && zona === 'entra') {
      indiceAnterior.current = PESTANAS.findIndex((p) => p.clave === 'entrantes');
      setDireccion(-1);
      setPestana('entrantes');
    }
  }, [navegacion, destino, zona, PESTANAS]);

  // Un cliente fijo es una ficha de Proveedores y Clientes con `fijo`: no se crea ni se guarda otra cosa.
  const agregarAFijos = (id) => guardarFijo(id, { dias: [2, 5], activo: true, baja: false });

  const guardarTelefono = async (id, telefono) => {
    const listo = await actualizarContacto(id, { telefono });
    if (!listo.ok) throw new Error(listo.motivo);
  };

  const alGuardarFicha = ({ id, roles, creado }) => {
    if (ficha?.paraFijos && creado && roles.cliente) agregarAFijos(id).catch((e) => console.error(e));
    if (!ficha?.paraFijos && roles.cliente && zona === 'sale') cambiarPestana('fijos');
  };

  // En Precios del bot el botón de agregar suma un corte al catálogo; en el resto, un cliente.
  const [corteNuevo, setCorteNuevo] = useState(false);
  const { cortes: todosLosCortes, categorias: categoriasCortes, crearCorte } = useCortes();
  const agregaCorte = zona === 'sale' && pestana === 'catalogo';
  const etiquetaNuevo = agregaCorte ? 'Nuevo corte' : 'Nuevo cliente';

  const abrirAlta = () => {
    setMenuAbierto(false);
    if (agregaCorte) { setCorteNuevo(true); return; }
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
  const actual = PESTANAS.find((p) => p.clave === pestana);
  const titulo = actual.titulo;
  const cerebro = zona === 'sale';

  // Un enlace viejo (/pedidos?pestana=catalogo) se manda a la página que corresponde.
  if (otraZona) return <Navigate to={`${RUTA_DE[otraZona]}?pestana=${pedida}`} replace />;

  return (
    <div className={`pedidos-page${cerebro ? ' es-cerebro' : ''}`}>
      <PedidosBarra
        cerebro={cerebro}
        estado={whatsapp.estado}
        verificando={whatsapp.verificando}
        onIrAConexion={irAConexion}
      />
      <div className="pedidos-cuerpo">
      <PedidosLateral
        pestanas={PESTANAS}
        activa={pestana}
        onElegir={cambiarPestana}
        contadores={contadores}
        onNuevo={abrirAlta}
        etiquetaNuevo={etiquetaNuevo}
        zona={zona}
      />
      <div className="pedidos-contenido">
      {cerebro && (
        <div className="pedidos-aviso-cerebro" role="note">
          <strong>Estás configurando el bot.</strong> Lo que cambies acá es lo que el bot les manda y les contesta a los clientes, y se aplica enseguida.
          {' '}Los pedidos y respuestas que llegan están en <Link to="/pedidos">Pedidos</Link>.
        </div>
      )}
      <PedidosEncabezado
        titulo={titulo}
        zona={zona}
        ultimo={ultimoDelBot}
        onMenu={() => setMenuAbierto(true)}
        onNuevo={abrirAlta}
        etiquetaNuevo={etiquetaNuevo}
        onIrAConexion={irAConexion}
      />

      <div className="pedidos-solo-celular" style={{ marginBottom: 12 }}>
        <ChipWhatsApp estado={whatsapp.estado} verificando={whatsapp.verificando} onClick={irAConexion} />
      </div>

      {error && <div style={{ color: '#8b1c26', marginBottom: 12 }}>No se pudieron cargar los datos: {error}</div>}

      <PedidosTabs
        pestanas={PESTANAS}
        activa={pestana}
        onCambiar={cambiarPestana}
        contadores={contadores}
        direccion={direccion}
      >
        {pestana === 'dia' && <PedidosDiaTab />}

        {pestana === 'entrantes' && <EntrantesTab datos={web} />}

        {cargando && !['entrantes', 'dia', 'conexion', 'catalogo', 'pagos'].includes(pestana) && <div style={{ color: '#6c757d', padding: 12 }}>Cargando…</div>}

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
            totalNuevos={mensajes.totalNuevos}
            onPasarAPedido={pasarAPedido}
            onDescartarVarios={mensajes.descartarVarios}
          />
        )}

        {pestana === 'pagos' && <PagosTab datos={pagos} />}

        {pestana === 'catalogo' && <CatalogoTab />}

        {pestana === 'conexion' && (
          <FichaWhatsApp
            estado={whatsapp.estado}
            verificando={whatsapp.verificando}
            onActualizar={whatsapp.actualizar}
            ultimoAnotado={ultimoDelBot}
          />
        )}
      </PedidosTabs>
      </div>
      </div>

      <PedidosMenuLateral
        abierto={menuAbierto}
        onCerrar={() => setMenuAbierto(false)}
        pestanas={PESTANAS}
        activa={pestana}
        onElegir={cambiarPestana}
        contadores={contadores}
        ultimo={ultimoDelBot}
        onNuevo={abrirAlta}
        etiquetaNuevo={etiquetaNuevo}
        onIrAConexion={irAConexion}
        zona={zona}
      />

      {corteNuevo && (
        <NuevoCorteModal
          cortes={todosLosCortes}
          categorias={categoriasCortes}
          crearCorte={crearCorte}
          onClose={() => setCorteNuevo(false)}
        />
      )}

      {ficha && (
        <ContactoFormModal
          etiquetasUsadas={etiquetasUsadas}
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
