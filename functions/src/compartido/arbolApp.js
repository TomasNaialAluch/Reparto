// COPIA AUTOMÁTICA de src/utils (no editar acá: se corre `npm run sync` en functions/).
// El mapa lógico de Mi Reparto, como un árbol: secciones → pantallas → acciones. ES LA ÚNICA FUENTE.
// De acá salen lo que el asistente sabe y puede hacer, la guía que lee, la app de gerentes y la lista de qué se puede.
// Es solo datos (nada de pantalla ni de base): lo comparten la página y el servidor (`npm run sync` en functions/).
// Si agregás una ruta, una función que guarda algo o una acción y no la ponés acá, `src/acciones/arbol.test.js` avisa.
//
// Una acción dice qué datos necesita (`campos`), quién puede (`permiso`), con qué función de src/acciones se guarda
// (`funcion`) y, si no se puede deshacer, por qué (`irreversible`). Si tiene `herramienta`, el asistente la prepara con esa
// herramienta propia (tarjeta más completa) en vez de la general.
//
// Para el buscador de la lupita (src/utils/buscarAccion.js), que no usa IA:
//  - `decir`: otras formas en que alguien del negocio pediría lo mismo. Toda acción y toda pantalla lleva alguna.
//  - `ir`: a dónde lleva adentro de la pantalla: marcas `data-ir` que se tocan en orden (la solapa y después el botón que abre).
//  - `seBusca` (en la pantalla): lo mismo para algo de `consultas` o `aMano`, nombrado por como empieza ese texto.
// Nada de esto se le manda a la IA: el asistente arma su resumen eligiendo qué datos lleva (functions/src/accionesArbol.js).

// ── Clases de datos que pide una acción ─────────────────────────────────────
const campo = (tipo) => (k, nombre, mas = {}) => ({ k, nombre, tipo, ...mas });
const texto = campo('texto');
const numero = campo('numero');
const monto = campo('monto');
const kg = campo('kg');
const fecha = campo('fecha');
const hora = campo('hora');
const siNo = campo('si_no');
const opcion = (k, nombre, opciones, mas = {}) => ({ k, nombre, tipo: 'opcion', opciones, ...mas });
const varias = (k, nombre, opciones, mas = {}) => ({ k, nombre, tipo: 'varias', opciones, ...mas });
const lista = (k, nombre, campos, mas = {}) => ({ k, nombre, tipo: 'lista', campos, ...mas });
/** Un documento que ya existe. `muestra`: con qué se lo nombra en la tarjeta. `porNombre`: se puede pedir por su nombre. */
const ref = (coleccion, muestra, base = {}) => (k, nombre, mas = {}) => ({ k, nombre, tipo: 'ref', coleccion, muestra, ...base, ...mas });
/** Un renglón de una lista que vive adentro de otro documento. `en`: 'semana.gastos' o '{campo}.renglones'. */
const item = (k, nombre, en, muestra, mas = {}) => ({ k, nombre, tipo: 'item', en, muestra, ...mas });

const contacto = ref('contactos', ['nombre'], { porNombre: true });
const cliente = (k = 'cliente', nombre = 'Cliente', mas = {}) => contacto(k, nombre, { rol: 'cliente', ...mas });
const proveedor = (k = 'proveedor', nombre = 'Proveedor', mas = {}) => contacto(k, nombre, { rol: 'proveedor', ...mas });
const corte = ref('cortes', ['nombre'], { porNombre: true });
const pedido = ref('pedidos', ['cliente', 'fecha']);
const repartoDia = ref('pedidos_repartos', ['numero', 'descripcion', 'fecha']);
const pesada = ref('pesadas', ['proveedor', 'fecha']);
const tarea = ref('agenda', ['texto', 'fecha', 'hora']);
const mensaje = ref('pedidos_mensajes', ['cliente', 'texto']);
const pago = ref('pagos_recibidos', ['cliente', 'nombre', 'monto']);
const boleta = ref('boletas_venta', ['clienteNombre', 'fecha', 'total']);
const factura = ref('facturacion_facturas', ['tipo', 'numero', 'clienteNombre', 'total']);
const listaDia = ref('repartos', ['nombre', 'date', 'total']);
const zona = ref('pedidos_zonas', ['nombre'], { porNombre: true });
const grupo = ref('pedidos_grupos', ['nombre'], { porNombre: true });
const promo = ref('pedidos_promociones', ['titulo'], { porNombre: true });
const faq = ref('pedidos_faq', ['tema'], { porNombre: true });
const tabla = ref('tablas_precios', ['nombre'], { porNombre: true });
const provLista = ref('proveedores', ['nombre'], { porNombre: true });
const paquete = ref('pronelis', ['nombre'], { porNombre: true });
const listaPrecios = ref('listasPrecios', ['proveedorNombre', 'nombrePrónelis', 'fecha']);
const saldo = ref('clientBalances', ['clientName', 'date', 'finalBalance']);
const transf = ref('TransferenciasClientes', ['nombreCliente', 'fecha', 'saldoFinal']);
const persona = ref('deudaPersonas', ['nombre'], { porNombre: true });
const movimiento = ref('deudaMovimientos', ['descripcion', 'monto', 'fecha']);
const cheque = ref('libroCheques', ['numero', 'librador', 'nroCheque', 'importe']);
const delEquipo = ref('equipo', ['nombre'], { porNombre: true });

export const DIAS = ['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
/** 'Lunes' → 1 … 'Sábado' → 6 (así se guardan los días). */
export const numeroDia = (nombre) => ['Domingo', ...DIAS].indexOf(nombre);
/** Qué documento guarda las paradas de un día (dos días unidos comparten uno). `uniones`: { '5': '2' }. */
export const docRecorrido = (dia, uniones = {}) => `semana-${Number(uniones[numeroDia(dia)] ?? numeroDia(dia))}`;
const dia = (k = 'dia', nombre = 'Día', mas = {}) => opcion(k, nombre, DIAS, mas);
const opcional = { opcional: true };
const motivo = texto('motivo', 'Motivo', { minimo: 5 });
const cuentaCliente = ref('clientes_cuentas', ['local', 'nombre'], { porNombre: true });
const PERMISOS = ['facturar', 'kilos', 'reparto'];

/** Una acción: id, nombre corto, qué hace, y lo demás. Sin `permiso`, solo la hace un gerente. */
const accion = (id, nombre, que, mas = {}) => ({ id, nombre, que, permiso: [], campos: [], ...mas });

const renglonesConPrecio = lista('renglones', 'Renglones', [corte('producto', 'Producto'), kg('kg', 'Kilos'), monto('precioKg', 'Precio por kg')], { minimo: 1 });
const SALDO_SECCIONES = ['boletas', 'ventas', 'plataFavor', 'efectivo', 'cheques', 'transferencias', 'deudas'];
const QUITAR_DEL_SALDO = { boletas: 'una boleta', ventas: 'una venta', plataFavor: 'plata a favor', efectivo: 'un pago en efectivo', cheques: 'un cheque', transferencias: 'una transferencia', deudas: 'una deuda' };

// ── El árbol ────────────────────────────────────────────────────────────────
export const ARBOL = [
  {
    id: 'inicio', nombre: 'Inicio', que: 'La entrada: accesos a todas las pantallas, avisos y el asistente.',
    pantallas: [
      {
        id: 'inicio', nombre: 'Inicio', decir: ['ir al inicio', 'volver al menú', 'pantalla principal', 'home'], ruta: '/', otras: ['/home-clasico', '/home-ai'], permiso: ['todos'],
        que: 'Botones para ir a cada pantalla y avisos de lo que entró por el bot. Su diseño se puede acomodar.',
        lleva: ['hoy', 'pedidos', 'mi_reparto', 'facturacion', 'gestion_semanal'], colecciones: [], consultas: ['Qué pedidos y mensajes entraron y nadie vio'],
        aMano: ['Mover los botones de lugar y elegir su dibujo: se hace arrastrando'],
        acciones: [
          accion('inicio_restaurar', 'Volver al Inicio original', 'Descarta el diseño guardado del Inicio y vuelve al original, para todos.', { decir: ['volver el inicio como estaba', 'resetear los botones del inicio'], funcion: 'equipo.restaurarInicio', irreversible: 'El diseño que armaron se pierde.' }),
        ],
      },
      {
        id: 'asistente', nombre: 'Asistente de mensajes', decir: ['escribir un mensaje', 'redactar un whatsapp', 'qué le contesto a un cliente', 'armar un texto para un proveedor'], ruta: '/asistente', que: 'Escribe mensajes para clientes y proveedores con el tono que uno elige.',
        lleva: [], colecciones: [], consultas: ['Redactar un mensaje para un cliente o proveedor (el asistente también lo escribe en el chat)'],
        aMano: ['Guardar los mensajes favoritos y corregirlos para que aprenda tu forma de escribir'], acciones: [],
      },
      {
        id: 'pantalla_negocio', nombre: 'Pantalla del negocio', decir: ['el monitor del local', 'la tele del negocio', 'segunda pantalla', 'lo que ven los clientes en el mostrador'], ruta: '/pantalla-control', otras: ['/pantalla'],
        que: 'El monitor del local, uno solo para todo: los pedidos y repartos del día para preparar y pesar, la publicidad para los clientes, y la boleta de quien está ahí, leída en voz alta. Se maneja desde el chat, también desde el celular; /pantalla es la que se ve en el monitor.',
        lleva: ['facturacion', 'pedidos'], colecciones: ['pedidos', 'pedidos_repartos'], consultas: ['Qué se puede mostrar y cómo se abre'],
        aMano: ['Abrir la pantalla y pasarla al monitor', 'Elegir qué muestra la publicidad, cada cuánto habla, el volumen y los precios del día: quedan guardados en esa computadora', 'Sacar una noticia del día de la publicidad'],
        seBusca: {
          'Elegir qué muestra la publicidad, cada cuánto habla, el volumen y los precios del día': { decir: ['poner precios en la tele', 'precios del día en el monitor', 'bajar el volumen de la tele', 'que la publicidad hable menos'], ir: ['pantalla-precios'] },
          'Sacar una noticia del día de la publicidad': { decir: ['no mostrar una noticia en la tele', 'quitar una noticia del monitor'], ir: ['pantalla-noticias'] },
        },
        acciones: [
          accion('pantalla_boleta', 'Mostrar una boleta en la pantalla', 'La ve el cliente en el monitor y se le lee en voz alta: quién es, el detalle y el total. Después se va sola y vuelve la publicidad. El saldo anterior no se muestra ni se lee, salvo que la persona lo pida para esa boleta.', { decir: ['poner la boleta en la tele', 'que el cliente vea la cuenta en el monitor', 'leer la factura en voz alta'], permiso: ['facturar'], funcion: 'pantalla.mostrarBoleta', campos: [boleta('boleta', 'Boleta'), siNo('leer', 'Leerla en voz alta', { porDefecto: true }), siNo('conSaldo', 'Con el saldo anterior', opcional)] }),
          accion('pantalla_cambiar', 'Cambiar lo que se ve en la pantalla', 'Pone los pedidos o los repartos de un día, un pedido o un reparto solo, la publicidad, o la deja en negro. Es en el momento, sin confirmar: no cambia ningún dato.', { decir: ['mostrar los pedidos en la tele', 'ver los repartos en el monitor', 'volver la pantalla a publicidad', 'volver a poner las animaciones', 'apagar el monitor', 'poner la pantalla en negro'], ir: ['pantalla-modo'], funcion: 'pantalla.cambiarPantalla', herramienta: 'cambiar_pantalla' }),
        ],
      },
      {
        id: 'celu', nombre: 'Asistente en el celular', ruta: '/celu', que: 'La app de los gerentes: el mismo asistente, para el teléfono.',
        lleva: [], colecciones: [], consultas: ['Lo mismo que el asistente de la computadora'], aMano: [], acciones: [],
      },
    ],
  },
  {
    id: 'dia', nombre: 'El día', que: 'Lo que pasa hoy: mercadería que llega, pedidos, repartos y tareas.',
    pantallas: [
      {
        id: 'hoy', nombre: 'Hoy', decir: ['hoja del día', 'lo de hoy', 'qué tengo que hacer hoy', 'resumen del día'], ruta: '/hoy', permiso: ['kilos', 'reparto'],
        que: 'Pesadas de la mercadería que llega, agenda, pedidos del día y quién debe. Con las flechas se cambia de día.',
        lleva: ['gestion_semanal', 'pedidos', 'contactos'], colecciones: ['pesadas', 'agenda', 'pedidos'],
        consultas: ['Qué mercadería entró, de quién y cuántos kilos por corte', 'Diferencia entre lo pesado y el remito', 'Tareas del día y las que quedaron pendientes', 'Saldos a cobrar'],
        aMano: [],
        seBusca: {
          'Saldos a cobrar': { decir: ['cuánto me debe', 'quién me debe', 'deudores', 'clientes que deben', 'quién no pagó', 'a quién le tengo que cobrar', 'me deben plata'], ir: ['hoy-deudores'] },
          'Tareas del día y las que quedaron pendientes': { decir: ['qué tengo anotado', 'recordatorios', 'pendientes de hoy'], ir: ['hoy-agenda', 'agenda-anotar'] },
        },
        acciones: [
          accion('pesada_cargar', 'Cargar mercadería que entró', 'Anota una pesada: proveedor, cortes y kilos.', { decir: ['llegó mercadería', 'pesar la carne que entró', 'recibir el camión', 'pesada nueva', 'entró media res', 'bajó el camión'], ir: ['hoy-pesadas', 'pesada-nueva'], permiso: ['kilos'], funcion: 'pesadas.crearPesadaDoc', herramienta: 'proponer_mercaderia' }),
          accion('pesada_quitar_kg', 'Quitar una pesada mal cargada', 'Saca un renglón de kilos de una pesada.', { decir: ['borrar kilos mal pesados', 'me equivoqué en una pesada', 'sacar un peso'], ir: ['hoy-pesadas'], permiso: ['kilos'], funcion: 'pesadas.quitarKg', campos: [pesada('pesada', 'Pesada'), item('renglon', 'Renglón', 'pesada.pesadas', ['corte', 'texto', 'kg'])] }),
          accion('pesada_decir_corte', 'Decir qué corte es', 'Un texto que no se reconoció pasa a ser un corte del catálogo.', { decir: ['no reconoce el corte', 'falta decir qué corte es'], ir: ['hoy-pesadas'], permiso: ['kilos'], funcion: 'pesadas.resolverTexto', campos: [pesada('pesada', 'Pesada'), item('renglon', 'Lo que se escribió', 'pesada.pesadas', ['texto', 'kg']), corte('corte', 'Es este corte')] }),
          accion('pesada_remito', 'Anotar el remito', 'Guarda el número y los kilos que dice el remito.', { decir: ['cargar el remito', 'número de remito', 'kilos del remito', 'no coincide con el remito'], ir: ['hoy-pesadas'], permiso: ['kilos'], funcion: 'pesadas.guardarRemito', algunoDe: ['numero', 'totalKg'], campos: [pesada('pesada', 'Pesada'), texto('numero', 'Número de remito', { ...opcional, antes: 'pesada.remito.numero' }), kg('totalKg', 'Kilos del remito', { ...opcional, antes: 'pesada.remito.totalKg' })] }),
          accion('pesada_estado', 'Cerrar, reabrir o descartar una pesada', 'Cambia el estado. Descartar no borra: se puede recuperar.', { decir: ['cerrar la pesada', 'reabrir una pesada', 'descartar pesada', 'recuperar una pesada'], ir: ['hoy-pesadas'], permiso: ['kilos'], funcion: 'pesadas.cambiarEstado', campos: [pesada('pesada', 'Pesada'), opcion('estado', 'Estado', ['abierta', 'cerrada', 'descartada'], { antes: 'pesada.estado' })] }),
          accion('pesada_ingresar', 'Ingresar una pesada a Mercadería', 'Pasa los kilos ya reconocidos a la semana, con su precio por kg. Lo que va sin precio se completa después.', { decir: ['pasar la pesada a la semana', 'ponerle precio a la mercadería pesada'], ir: ['hoy-pesadas'], funcion: 'pesadas.entradaDesdePesada', usaSemana: true, campos: [pesada('pesada', 'Pesada'), lista('precios', 'Precios', [texto('corte', 'Corte'), monto('precioKg', 'Precio por kg')], opcional)] }),
          accion('pesada_reingreso', 'Volver a habilitar el ingreso', 'Cuando la entrada de Mercadería se borró, la pesada vuelve a poder ingresarse.', { decir: ['volver a ingresar una pesada', 'la pesada quedó trabada'], ir: ['hoy-pesadas'], permiso: ['kilos'], funcion: 'pesadas.habilitarReingreso', campos: [pesada('pesada', 'Pesada')] }),
          accion('pesada_borrar', 'Borrar una pesada vacía', 'Solo si no tiene kilos cargados.', { decir: ['eliminar una pesada sin kilos'], ir: ['hoy-pesadas'], permiso: ['kilos'], funcion: 'pesadas.eliminarPesadaVacia', irreversible: 'La pesada se borra.', campos: [pesada('pesada', 'Pesada')] }),
          accion('tarea_crear', 'Anotar en la agenda', 'Una tarea para un día, con hora y alarma si se quiere. También sirve para "cobrar a…" o "pagar a…".', { decir: ['recordarme algo', 'poner una alarma', 'agendar', 'anotar una tarea', 'acordarme de llamar', 'recordatorio nuevo'], ir: ['hoy-agenda', 'agenda-anotar'], funcion: 'agenda.agregarTarea', campos: [texto('texto', 'Tarea'), fecha('fecha', 'Día', { porDefecto: 'hoy' }), hora('hora', 'Hora', opcional), siNo('alarma', 'Con alarma', opcional)] }),
          accion('tarea_hecha', 'Marcar una tarea', 'La marca como hecha o la vuelve a dejar pendiente.', { decir: ['ya lo hice', 'tachar una tarea', 'tarea lista'], ir: ['hoy-agenda', 'agenda-anotar'], funcion: 'agenda.alternarHecha', campos: [tarea('tarea', 'Tarea'), siNo('hecha', 'Hecha', { antes: 'tarea.hecha' })] }),
          accion('tarea_alarma', 'Prender o apagar la alarma', 'La alarma de una tarea que tiene hora.', { decir: ['sacar la alarma', 'que no suene', 'poner aviso a una tarea'], ir: ['hoy-agenda', 'agenda-anotar'], funcion: 'agenda.alternarAlarma', campos: [tarea('tarea', 'Tarea'), siNo('alarma', 'Alarma', { antes: 'tarea.alarma' })] }),
          accion('tarea_posponer', 'Posponer una tarea', 'Vuelve a avisar dentro de unos minutos.', { decir: ['recordármelo más tarde', 'avisame en un rato'], ir: ['hoy-agenda', 'agenda-anotar'], funcion: 'agenda.posponer', campos: [tarea('tarea', 'Tarea'), numero('minutos', 'Minutos', { porDefecto: 10, minimo: 1, maximo: 720 })] }),
          accion('tarea_mover', 'Pasar una tarea a otro día', 'Cambia la fecha de la tarea.', { decir: ['pasar la tarea para mañana', 'dejarlo para otro día'], ir: ['hoy-agenda', 'agenda-anotar'], funcion: 'agenda.moverAFecha', campos: [tarea('tarea', 'Tarea'), fecha('fecha', 'Nuevo día', { antes: 'tarea.fecha' })] }),
          accion('tarea_borrar', 'Borrar una tarea', 'La saca de la agenda.', { decir: ['eliminar un recordatorio', 'sacar algo de la agenda'], ir: ['hoy-agenda', 'agenda-anotar'], funcion: 'agenda.eliminarTarea', irreversible: 'La tarea se borra y no se recupera.', campos: [tarea('tarea', 'Tarea')] }),
        ],
      },
      {
        id: 'pedidos', nombre: 'Pedidos', decir: ['los pedidos', 'qué pidieron', 'lo que entró por whatsapp', 'lista para armar'], ruta: '/pedidos', solapas: ['dia', 'entrantes', 'respuestas', 'pagos'],
        que: 'Los pedidos del día para armar y pesar, lo que entró por el bot, las respuestas de WhatsApp y los pagos informados.',
        lleva: ['mi_reparto', 'facturacion', 'zonas', 'bot'], colecciones: ['pedidos', 'pedidos_repartos', 'pedidos_mensajes', 'pagos_recibidos'],
        consultas: ['Pedidos de un día y cómo van', 'Qué falta pesar', 'Mensajes sin revisar', 'Pagos por confirmar'], aMano: ['Imprimir las listas y los comprobantes', 'Ver la foto del comprobante de un pago'],
        seBusca: {
          'Mensajes sin revisar': { decir: ['qué contestaron los clientes', 'respuestas de whatsapp', 'mensajes nuevos'], ir: ['pedidos-respuestas'] },
          'Pagos por confirmar': { decir: ['comprobantes de transferencia que mandaron', 'pagos informados', 'avisaron que pagaron'], ir: ['pedidos-pagos'] },
        },
        acciones: [
          accion('pedido_crear', 'Cargar un pedido', 'Un pedido de un cliente para un día.', { decir: ['pedido nuevo', 'me pidieron', 'tomar un pedido', 'un cliente quiere', 'anotar un pedido', 'encargo'], ir: ['pedidos-dia', 'pedido-nuevo'], funcion: 'pedidos.crearPedido', herramienta: 'proponer_pedido' }),
          accion('pedido_agregar_renglon', 'Agregar algo a un pedido', 'Suma un renglón, como "12 kg de nalga".', { decir: ['sumarle algo a un pedido', 'el cliente pidió algo más', 'agregar un corte al pedido'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.agregarRenglon', campos: [pedido('pedido', 'Pedido'), texto('texto', 'Renglón nuevo')] }),
          accion('pedido_corregir_renglon', 'Corregir un renglón', 'Cambia lo que dice un renglón del pedido.', { decir: ['cambiar un pedido', 'me equivoqué en el pedido', 'editar pedido'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.corregirRenglon', campos: [pedido('pedido', 'Pedido'), item('renglon', 'Renglón', 'pedido.renglones', ['texto', 'kg']), texto('texto', 'Queda así', { antes: 'renglon.texto' })] }),
          accion('pedido_quitar_renglon', 'Quitar un renglón', 'Saca un renglón del pedido.', { decir: ['sacar un corte del pedido', 'ya no quiere un producto'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.quitarRenglon', irreversible: 'El renglón se borra del pedido.', campos: [pedido('pedido', 'Pedido'), item('renglon', 'Renglón', 'pedido.renglones', ['texto', 'kg'])] }),
          accion('pedido_tildar', 'Tildar un renglón', 'Marca un renglón como preparado, o lo destilda.', { decir: ['marcar preparado', 'ya lo armé', 'tachar un renglón'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.marcarRenglon', campos: [pedido('pedido', 'Pedido'), item('renglon', 'Renglón', 'pedido.renglones', ['texto', 'kg']), siNo('hecha', 'Preparado', { antes: 'renglon.hecha' })] }),
          accion('pedido_tildar_todo', 'Tildar el pedido entero', 'Marca todo como preparado, o lo destilda.', { decir: ['el pedido está listo', 'pedido armado completo'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.armarTodo', campos: [pedido('pedido', 'Pedido'), siNo('hecha', 'Preparado')] }),
          accion('pedido_pesar', 'Pesar un renglón', 'Anota los kilos reales y lo tilda.', { decir: ['poner los kilos del pedido', 'pesar un pedido', 'kilos reales'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.pesarRenglon', campos: [pedido('pedido', 'Pedido'), item('renglon', 'Renglón', 'pedido.renglones', ['texto', 'kg']), kg('kg', 'Kilos', { antes: 'renglon.kg' })] }),
          accion('pedido_completar_kilos', 'Completar los kilos de un pedido', 'Anota los kilos reales de varios renglones juntos y los tilda.', { decir: ['cargar todos los kilos de un pedido', 'completar los kilos', 'pesar varios renglones juntos'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.pesarRenglones', campos: [pedido('pedido', 'Pedido'), lista('kilos', 'Kilos', [item('renglon', 'Renglón', 'pedido.renglones', ['texto', 'kg']), kg('kg', 'Kilos')], { minimo: 1 })] }),
          accion('pedido_entregado', 'Marcar un pedido entregado', 'Lo da por entregado (o resuelto), o lo vuelve atrás.', { decir: ['ya se lo llevó', 'pedido entregado', 'lo retiró'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.marcarEntregado', campos: [pedido('pedido', 'Pedido'), siNo('entregado', 'Entregado')] }),
          accion('pedido_confirmar', 'Confirmar un pedido del bot', 'Alguien habló con la persona y es de verdad: pasa a los pedidos para armar.', { decir: ['aceptar un pedido de whatsapp', 'pedido web por confirmar', 'entró un pedido del bot'], ir: ['pedidos-entrantes'], permiso: ['kilos'], funcion: 'pedidos.confirmarPedido', campos: [pedido('pedido', 'Pedido')] }),
          accion('pedido_visto', 'Marcar un aviso como visto', 'Deja de sonar y de avisar por ese pedido.', { decir: ['que deje de sonar', 'ya vi el pedido', 'sacar el aviso'], ir: ['pedidos-entrantes'], permiso: ['kilos'], funcion: 'pedidos.marcarVisto', campos: [pedido('pedido', 'Pedido')] }),
          accion('pedido_renombrar', 'Cambiar el cliente de un pedido', 'Cambia el nombre que lleva el pedido.', { decir: ['el pedido es de otro cliente', 'corregir nombre en el pedido'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.renombrarPedido', campos: [pedido('pedido', 'Pedido'), texto('cliente', 'Nombre', { antes: 'pedido.cliente' })] }),
          accion('pedido_borrar', 'Borrar un pedido', 'Lo saca del todo.', { decir: ['cancelar un pedido', 'eliminar pedido', 'se arrepintió', 'no quiere más el pedido'], ir: ['pedidos-dia'], funcion: 'pedidos.eliminarPedido', irreversible: 'El pedido se borra con todos sus renglones y no se recupera.', campos: [pedido('pedido', 'Pedido')] }),
          accion('pedido_a_reparto', 'Poner pedidos en un reparto', 'Asigna uno o varios pedidos a un reparto del día.', { decir: ['asignar pedidos al reparto', 'cargar pedidos en la camioneta', 'qué pedidos van en cada viaje'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.asignarPedidosAReparto', campos: [lista('pedidos', 'Pedidos', [pedido('pedido', 'Pedido')], { minimo: 1 }), repartoDia('reparto', 'Reparto')] }),
          accion('pedido_sacar_reparto', 'Sacar pedidos de su reparto', 'Quedan sin reparto.', { decir: ['bajar un pedido del reparto', 'no va en este viaje'], ir: ['pedidos-dia'], permiso: ['kilos'], funcion: 'pedidos.asignarPedidosAReparto', campos: [lista('pedidos', 'Pedidos', [pedido('pedido', 'Pedido')], { minimo: 1 })] }),
          accion('pedido_a_boleta', 'Pasar un pedido a boleta', 'Hace la boleta con los kilos pesados. No factura: queda "Sin facturar".', { decir: ['hacer la boleta de un pedido', 'facturar un pedido', 'convertir pedido en boleta'], ir: ['pedidos-dia'], funcion: 'boletas.boletaDePedido', campos: [pedido('pedido', 'Pedido'), cliente(), renglonesConPrecio] }),
          accion('reparto_dia_crear', 'Crear un reparto del día', 'Reparto 1, 2, 3… con descripción y pedidos.', { decir: ['nuevo reparto', 'armar el viaje de hoy', 'reparto 2', 'otra salida de la camioneta'], ir: ['pedidos-dia'], funcion: 'pedidos.crearReparto', herramienta: 'proponer_reparto' }),
          accion('reparto_dia_descripcion', 'Cambiar la descripción de un reparto', 'Por ejemplo "A la ciudad".', { decir: ['ponerle nombre al reparto', 'a dónde va el reparto'], ir: ['pedidos-dia'], funcion: 'pedidos.cambiarDescripcion', campos: [repartoDia('reparto', 'Reparto'), texto('descripcion', 'Descripción', { vacio: true, antes: 'reparto.descripcion' })] }),
          accion('reparto_dia_borrar', 'Borrar un reparto del día', 'Sus pedidos no se borran: quedan sin reparto.', { decir: ['eliminar un reparto', 'cancelar el viaje'], ir: ['pedidos-dia'], funcion: 'pedidos.borrarReparto', irreversible: 'El reparto se borra. Los pedidos quedan sueltos.', campos: [repartoDia('reparto', 'Reparto')] }),
          accion('reparto_dia_a_lista', 'Armar la lista en Mi Reparto', 'Con los pedidos del reparto que ya tienen boleta, arma la lista de clientes y montos.', { decir: ['pasar el reparto a mi reparto', 'lista de cobro del reparto'], ir: ['pedidos-dia'], funcion: 'miReparto.armarListaMiReparto', campos: [repartoDia('reparto', 'Reparto')] }),
          accion('mensaje_a_pedido', 'Pasar un mensaje a pedido', 'Convierte una respuesta de WhatsApp en un pedido de hoy.', { decir: ['el cliente contestó con su pedido', 'convertir un whatsapp en pedido'], ir: ['pedidos-respuestas'], funcion: 'mensajes.marcarProcesado', campos: [mensaje('mensaje', 'Mensaje'), lista('renglones', 'Renglones', [texto('texto', 'Renglón')], { minimo: 1 })] }),
          accion('mensaje_descartar', 'Descartar mensajes', 'Los saca de "sin revisar". Quedan en el historial.', { decir: ['ignorar un mensaje', 'limpiar mensajes', 'sacar mensajes de sin revisar'], ir: ['pedidos-respuestas'], funcion: 'mensajes.descartarVarios', campos: [lista('mensajes', 'Mensajes', [mensaje('mensaje', 'Mensaje')], { minimo: 1 })] }),
          accion('pago_recibido', 'Confirmar o rechazar un pago informado', 'Después de mirarlo en el banco. No mueve ningún saldo.', { decir: ['me transfirieron', 'llegó la transferencia', 'me avisaron que pagaron', 'aprobar un pago', 'verificar un comprobante de pago'], ir: ['pedidos-pagos'], funcion: 'mensajes.cambiarEstadoPago', campos: [pago('pago', 'Pago'), opcion('estado', 'Queda', ['confirmado', 'rechazado', 'por_confirmar'], { antes: 'pago.estado' })] }),
        ],
      },
      {
        id: 'zonas', nombre: 'Zonas y recorridos', decir: ['mapa', 'recorridos', 'rutas de reparto', 'qué barrio va cada día'], ruta: '/zonas', otras: ['/pedidos/zonas'], permiso: ['reparto'],
        que: 'El mapa: zonas de reparto, qué localidades van cada día y el orden de las paradas.',
        lleva: ['contactos', 'pedidos'], colecciones: ['pedidos_zonas', 'pedidos_recorridos', 'pedidos_grupos', 'pedidos_config'],
        consultas: ['Qué paradas tiene un día y en qué orden', 'Qué días se reparte en una localidad', 'Quiénes están en un grupo'], aMano: ['Dibujar una zona o ubicar una dirección: se hace en el mapa', 'Pedirle a Google el mejor orden'],
        seBusca: {
          'Dibujar una zona o ubicar una dirección': { decir: ['crear una zona nueva', 'marcar un barrio en el mapa', 'poner un cliente en el mapa'], ir: ['zonas-zonas', 'zona-dibujar'] },
          'Pedirle a Google el mejor orden': { decir: ['mejor camino', 'ruta más corta', 'optimizar el recorrido'], ir: ['zonas-recorridos'] },
        },
        acciones: [
          accion('zona_cambiar', 'Cambiar una zona', 'Nombre, días, o apagarla sin borrarla.', { decir: ['editar zona', 'cambiar los días de una zona', 'apagar una zona'], ir: ['zonas-zonas'], funcion: 'zonas.cambiarZona', algunoDe: ['nombre', 'dias', 'activa'], campos: [zona('zona', 'Zona'), texto('nombre', 'Nombre', { ...opcional, antes: 'zona.nombre' }), varias('dias', 'Días', DIAS, { ...opcional, numeros: true, antes: 'zona.dias' }), siNo('activa', 'Prendida', { ...opcional, antes: 'zona.activa' })] }),
          accion('zona_borrar', 'Borrar una zona', 'Borra el dibujo de la zona.', { decir: ['eliminar una zona del mapa'], ir: ['zonas-zonas'], funcion: 'zonas.borrarZona', irreversible: 'El dibujo de la zona se pierde: para tenerla de nuevo hay que volver a dibujarla.', campos: [zona('zona', 'Zona')] }),
          accion('dias_localidades', 'Decir qué se reparte un día', 'Las localidades de un día. El bot lo usa para contestar.', { decir: ['qué localidades van cada día', 'qué día vamos a un barrio', 'días de reparto'], ir: ['zonas-zonas'], funcion: 'zonas.guardarDias', campos: [dia(), texto('localidades', 'Localidades', { vacio: true, antes: 'localidades.{dia}' })] }),
          accion('recorrido_agregar', 'Agregar un cliente al recorrido', 'Lo suma al final del recorrido de un día. Tiene que tener la dirección ubicada en el mapa.', { decir: ['sumar una parada', 'agregar un cliente a la ruta', 'meter un cliente en el recorrido'], ir: ['zonas-recorridos'], funcion: 'zonas.escribirRecorrido', campos: [dia(), cliente()] }),
          accion('recorrido_quitar', 'Sacar una parada', 'La saca del recorrido de ese día.', { decir: ['sacar un cliente de la ruta', 'no pasar por un cliente', 'borrar una parada'], ir: ['zonas-recorridos'], funcion: 'zonas.escribirRecorrido', campos: [dia(), item('parada', 'Parada', 'recorrido.paradas', ['nombre', 'detalle'])] }),
          accion('recorrido_ordenar', 'Ordenar el recorrido', 'Deja las paradas en el orden que se diga. Las que no se nombran quedan al final.', { decir: ['cambiar el orden de las paradas', 'cambiar el orden del reparto', 'a quién le llevo primero', 'armar la ruta'], ir: ['zonas-recorridos'], funcion: 'zonas.escribirRecorrido', campos: [dia(), lista('orden', 'Orden', [item('parada', 'Parada', 'recorrido.paradas', ['nombre'])], { minimo: 1 })] }),
          accion('recorrido_vaciar', 'Vaciar un recorrido', 'Saca todas las paradas de ese día.', { decir: ['borrar toda la ruta', 'empezar el recorrido de cero'], ir: ['zonas-recorridos'], funcion: 'zonas.escribirRecorrido', irreversible: 'Se pierden todas las paradas de ese día y su orden.', campos: [dia()] }),
          accion('recorrido_unir', 'Unir dos días', 'Los dos días pasan a compartir el mismo recorrido.', { decir: ['juntar dos días de reparto', 'mismo recorrido dos días'], ir: ['zonas-recorridos'], funcion: 'zonas.unirDias', campos: [dia('dia', 'Este día'), dia('con', 'Usa el recorrido del')] }),
          accion('recorrido_separar', 'Separar un día', 'Vuelve a tener su propio recorrido, con una copia de las paradas.', { decir: ['que un día tenga su propia ruta'], ir: ['zonas-recorridos'], funcion: 'zonas.separarDia', campos: [dia()] }),
          accion('recorrido_copiar', 'Copiar un recorrido', 'Copia las paradas de un día a otro.', { decir: ['usar la misma ruta otro día', 'duplicar recorrido'], ir: ['zonas-recorridos'], funcion: 'zonas.copiarRecorrido', irreversible: 'Lo que tenía el día de destino se reemplaza.', campos: [dia('origen', 'Copiar del'), dia('destino', 'Al')] }),
          accion('mapa_ajustes', 'Cambiar los ajustes del reparto', 'Hora de salida, hora de corte, minutos por parada y topes.', { decir: ['hora de salida de la camioneta', 'hasta qué hora se toman pedidos', 'cuánto se tarda por parada', 'configurar el mapa'], ir: ['zonas-ajustes'], funcion: 'zonas.guardarMapa', algunoDe: ['horaSalida', 'horaCorte', 'minutosParada', 'maxParadas'], campos: [hora('horaSalida', 'Hora de salida', { ...opcional, antes: 'mapa.horaSalida' }), hora('horaCorte', 'Hora de corte', { ...opcional, antes: 'mapa.horaCorte' }), numero('minutosParada', 'Minutos por parada', { ...opcional, minimo: 1, maximo: 120, antes: 'mapa.minutosParada' }), numero('maxParadas', 'Máximo de paradas', { ...opcional, minimo: 1, maximo: 100, antes: 'mapa.maxParadas' })] }),
        ],
      },
      {
        id: 'bot', nombre: 'Bot de WhatsApp', decir: ['configurar el bot', 'whatsapp automático', 'lo que contesta el bot'], ruta: '/bot', solapas: ['catalogo', 'fijos', 'conexion'],
        que: 'Lo que el bot sabe y manda: precios, promociones, preguntas frecuentes, clientes fijos y la conexión.',
        lleva: ['pedidos', 'contactos'], colecciones: ['pedidos_precios', 'pedidos_promociones', 'pedidos_faq', 'pedidos_config', 'pedidos_fijos_envios', 'pedidos_fijos_respuestas'],
        consultas: ['Qué precio le da el bot a cada corte', 'Qué promociones están prendidas', 'A quiénes les escribe solo y qué contestaron'], aMano: ['El trámite con WhatsApp: se hace en su página, acá solo se tildan los pasos'],
        seBusca: {
          'El trámite con WhatsApp': { decir: ['conectar whatsapp', 'el bot no anda', 'estado de la conexión', 'vincular el número'], ir: ['pedidos-conexion'] },
          'Qué promociones están prendidas': { decir: ['ofertas activas', 'qué promos hay'], ir: ['pedidos-catalogo', 'bot-promociones'] },
          'Qué precio le da el bot a cada corte': { decir: ['precios del bot', 'lista de precios del whatsapp'], ir: ['pedidos-catalogo', 'bot-precios'] },
          'A quiénes les escribe solo y qué contestaron': { decir: ['clientes fijos', 'qué contestaron los fijos'], ir: ['pedidos-fijos'] },
        },
        acciones: [
          accion('bot_precio', 'Cambiar un precio del bot', 'El precio por kg que el bot le dice a la gente.', { decir: ['actualizar precios del whatsapp', 'subir los precios del bot', 'cuánto dice el bot que sale', 'aumentar precio en el bot'], ir: ['pedidos-catalogo', 'bot-precios'], funcion: 'bot.guardarPrecio', campos: [corte('corte', 'Corte'), monto('precioKg', 'Precio por kg'), siNo('disponible', 'Lo ofrece', { porDefecto: true })] }),
          accion('bot_quitar_precio', 'Quitar un precio del bot', 'El bot deja de tener precio para ese corte.', { decir: ['que el bot no diga el precio', 'sacar un precio del whatsapp'], ir: ['pedidos-catalogo', 'bot-precios'], funcion: 'bot.quitarPrecio', irreversible: 'El precio se borra: para ofrecerlo de nuevo hay que volver a cargarlo.', campos: [corte('corte', 'Corte')] }),
          accion('bot_ocultar', 'Ocultar o mostrar un corte en el bot', 'Lo saca de la lista del bot sin borrarlo del catálogo.', { decir: ['que el bot no ofrezca un corte', 'no hay más de un corte', 'sin stock en el bot'], ir: ['pedidos-catalogo', 'bot-precios'], funcion: 'bot.ocultarCorte', campos: [corte('corte', 'Corte'), siNo('oculto', 'Oculto')] }),
          accion('promo_crear', 'Crear una promoción', 'El bot la cuenta mientras esté vigente.', { decir: ['nueva oferta', 'hacer una promo', 'poner un descuento', 'oferta de la semana'], ir: ['pedidos-catalogo', 'bot-promociones'], funcion: 'bot.guardarPromocion', campos: [texto('titulo', 'Título'), texto('descripcion', 'Detalle', opcional), fecha('desde', 'Desde', opcional), fecha('hasta', 'Hasta', opcional)] }),
          accion('promo_cambiar', 'Corregir una promoción', 'Cambia el título, el detalle o las fechas.', { decir: ['editar una oferta', 'cambiar la fecha de la promo'], ir: ['pedidos-catalogo', 'bot-promociones'], funcion: 'bot.guardarPromocion', algunoDe: ['titulo', 'descripcion', 'desde', 'hasta'], campos: [promo('promocion', 'Promoción'), texto('titulo', 'Título', { ...opcional, antes: 'promocion.titulo' }), texto('descripcion', 'Detalle', { ...opcional, antes: 'promocion.descripcion' }), fecha('desde', 'Desde', { ...opcional, antes: 'promocion.desde' }), fecha('hasta', 'Hasta', { ...opcional, antes: 'promocion.hasta' })] }),
          accion('promo_activar', 'Prender o apagar una promoción', 'Apagada, el bot no la nombra.', { decir: ['pausar una oferta', 'activar promo', 'desactivar promo'], ir: ['pedidos-catalogo', 'bot-promociones'], funcion: 'bot.activarPromocion', campos: [promo('promocion', 'Promoción'), siNo('activa', 'Prendida', { antes: 'promocion.activa' })] }),
          accion('promo_borrar', 'Borrar una promoción', 'La saca del todo.', { decir: ['eliminar una oferta', 'sacar la promo'], ir: ['pedidos-catalogo', 'bot-promociones'], funcion: 'bot.quitarPromocion', irreversible: 'La promoción se borra. Si puede servir después, conviene apagarla.', campos: [promo('promocion', 'Promoción')] }),
          accion('faq_crear', 'Enseñarle una respuesta al bot', 'Una pregunta frecuente y qué contestar.', { decir: ['que el bot conteste algo nuevo', 'agregar pregunta frecuente', 'que el bot sepa responder'], ir: ['pedidos-catalogo', 'bot-faq'], funcion: 'bot.guardarFaq', campos: [texto('tema', 'Pregunta o tema'), texto('respuesta', 'Respuesta')] }),
          accion('faq_cambiar', 'Corregir una respuesta del bot', 'Cambia el tema o lo que contesta.', { decir: ['el bot contesta mal', 'el bot contesta cualquier cosa', 'cambiar lo que dice el bot', 'editar pregunta frecuente'], ir: ['pedidos-catalogo', 'bot-faq'], funcion: 'bot.guardarFaq', algunoDe: ['tema', 'respuesta'], campos: [faq('pregunta', 'Pregunta'), texto('tema', 'Tema', { ...opcional, antes: 'pregunta.tema' }), texto('respuesta', 'Respuesta', { ...opcional, antes: 'pregunta.respuesta' })] }),
          accion('faq_activar', 'Prender o apagar una respuesta', 'Apagada, el bot no la usa.', { decir: ['que el bot deje de decir algo', 'pausar una respuesta automática'], ir: ['pedidos-catalogo', 'bot-faq'], funcion: 'bot.activarFaq', campos: [faq('pregunta', 'Pregunta'), siNo('activa', 'Prendida', { antes: 'pregunta.activa' })] }),
          accion('faq_borrar', 'Borrar una respuesta del bot', 'La saca del todo.', { decir: ['eliminar pregunta frecuente'], ir: ['pedidos-catalogo', 'bot-faq'], funcion: 'bot.quitarFaq', irreversible: 'La respuesta se borra. Si puede servir después, conviene apagarla.', campos: [faq('pregunta', 'Pregunta')] }),
          accion('fijos_envio', 'Prender, apagar o cambiar el mensaje automático', 'El mensaje que sale solo a los clientes fijos antes de cada reparto.', { decir: ['mensaje a los clientes fijos', 'recordatorio automático a los clientes', 'que el bot les escriba antes del reparto'], ir: ['pedidos-fijos'], funcion: 'bot.guardarEnvioFijos', algunoDe: ['activo', 'mensaje'], campos: [siNo('activo', 'Prendido', { ...opcional, antes: 'fijos.activo' }), texto('mensaje', 'Mensaje', { ...opcional, antes: 'fijos.mensaje' })], aviso: 'Prendido, el bot les escribe solo a todos los clientes fijos. Si cambia el texto, WhatsApp lo tiene que aprobar antes de que salga.' }),
          accion('bot_pagina', 'Mandar gente a la página y elegir a quién contactar', 'Si el bot ofrece el chat de la página cuando no entiende, si recomienda crear la cuenta al terminar un pedido, y desde cuántos kilos toma los datos para un presupuesto.', { decir: ['recomendar la página', 'que el bot mande a la página', 'link al chat de la página', 'mínimo de kilos para un presupuesto', 'desde cuántos kilos es un cliente grande'], ir: ['pedidos-catalogo', 'bot-pagina'], funcion: 'bot.guardarPagina', algunoDe: ['enlaceChat', 'recomendarCuenta', 'minimoPresupuestoKg'], campos: [siNo('enlaceChat', 'Ofrecer el chat de la página', { ...opcional, antes: 'bot.enlaceChat' }), siNo('recomendarCuenta', 'Recomendar crear la cuenta', { ...opcional, antes: 'bot.recomendarCuenta' }), numero('minimoPresupuestoKg', 'Kilos desde los que se arma un presupuesto', { ...opcional, minimo: 1, antes: 'bot.minimoPresupuestoKg' })] }),
          accion('fijo_guardar', 'Poner un cliente como fijo', 'El bot le escribe antes de cada reparto. También cambia sus días o lo pausa.', { decir: ['cliente fijo nuevo', 'cliente que pide siempre', 'pausar un cliente fijo', 'cliente de vacaciones'], ir: ['pedidos-fijos'], funcion: 'contactos.guardarFijo', campos: [cliente(), varias('dias', 'Días de reparto', ['Martes', 'Viernes'], { ...opcional, numeros: true, antes: 'cliente.fijo.dias' }), siNo('activo', 'Le escribe', { porDefecto: true }), texto('saludo', 'Nombre para saludarlo', { ...opcional, antes: 'cliente.fijo.saludo' }), fecha('pausadoHasta', 'Pausado hasta', opcional)] }),
          accion('fijo_quitar', 'Sacar un cliente de los fijos', 'Su ficha queda como está.', { decir: ['que el bot no le escriba más', 'ya no es cliente fijo'], ir: ['pedidos-fijos'], funcion: 'contactos.quitarFijo', campos: [cliente()] }),
        ],
      },
      {
        id: 'mi_reparto', nombre: 'Mi Reparto', decir: ['lista del reparto', 'cobranza del reparto', 'repartos guardados'], ruta: '/mi-reparto', otras: ['/reparto'], permiso: ['reparto'],
        que: 'La lista de clientes de un reparto con lo que hay que cobrarle a cada uno, y las listas guardadas.',
        lleva: ['facturacion', 'pedidos'], colecciones: ['repartos'], consultas: ['Cuánto se repartió en un día, una semana o un mes', 'Quién pagó y quién debe'], aMano: ['Imprimir la lista'],
        seBusca: {
          'Quién pagó y quién debe': { decir: ['deudores del reparto', 'quién quedó debiendo en el reparto'], ir: ['reparto-deudores'] },
        },
        acciones: [
          accion('lista_crear', 'Armar una lista de reparto', 'Clientes con su monto, para un día.', { decir: ['nuevo reparto con montos', 'armar la lista de cobranza', 'lista de clientes para cobrar'], ir: ['reparto-cliente'], permiso: ['reparto'], funcion: 'miReparto.agregarReparto', campos: [fecha('fecha', 'Día', { porDefecto: 'hoy' }), lista('clientes', 'Clientes', [texto('nombre', 'Cliente'), monto('monto', 'Monto')], { minimo: 1 })] }),
          accion('lista_agregar_cliente', 'Agregar un cliente a una lista', 'Suma una fila con su monto.', { decir: ['sumar un cliente al reparto', 'falta un cliente en la lista'], ir: ['reparto-cliente'], permiso: ['reparto'], funcion: 'miReparto.guardarLista', campos: [listaDia('lista', 'Lista'), texto('nombre', 'Cliente'), monto('monto', 'Monto')] }),
          accion('lista_corregir_cliente', 'Corregir un cliente de una lista', 'Cambia el nombre o el monto.', { decir: ['cambiar el monto de un cliente del reparto', 'me equivoqué en la lista'], permiso: ['reparto'], funcion: 'miReparto.guardarLista', algunoDe: ['nombre', 'monto'], campos: [listaDia('lista', 'Lista'), item('fila', 'Cliente', 'lista.clientes', ['clientName', 'billAmount']), texto('nombre', 'Nombre', { ...opcional, antes: 'fila.clientName' }), monto('monto', 'Monto', { ...opcional, antes: 'fila.billAmount' })] }),
          accion('lista_cobrar', 'Anotar un cobro', 'Cuánto pagó un cliente de la lista: todo, una parte o nada.', { decir: ['cobrarle a un cliente', 'me pagaron', 'me pagó un cliente', 'pagó una parte', 'a cuenta', 'cobranza', 'entrada de plata de un cliente', 'marcar pagado'], permiso: ['reparto'], funcion: 'miReparto.guardarLista', campos: [listaDia('lista', 'Lista'), item('fila', 'Cliente', 'lista.clientes', ['clientName', 'billAmount']), monto('cobrado', 'Cobrado', { cero: true, antes: 'fila.paymentAmount' })] }),
          accion('lista_quitar_cliente', 'Sacar un cliente de una lista', 'Saca la fila y vuelve a sumar el total.', { decir: ['sacar un cliente del reparto', 'borrar una fila de la lista'], permiso: ['reparto'], funcion: 'miReparto.guardarLista', irreversible: 'La fila se borra, con lo que tenía cobrado.', campos: [listaDia('lista', 'Lista'), item('fila', 'Cliente', 'lista.clientes', ['clientName', 'billAmount'])] }),
          accion('lista_fecha', 'Cambiar la fecha de una lista', 'Pasa la lista a otro día.', { decir: ['el reparto era de otro día', 'pasar la lista a otro día'], permiso: ['reparto'], funcion: 'miReparto.guardarLista', campos: [listaDia('lista', 'Lista'), fecha('fecha', 'Nuevo día', { antes: 'lista.date' })] }),
          accion('lista_borrar', 'Borrar una lista de reparto', 'La saca entera.', { decir: ['eliminar un reparto guardado', 'borrar la lista entera'], permiso: ['reparto'], funcion: 'miReparto.eliminarReparto', irreversible: 'Se borra la lista con todos sus clientes y cobros. Las boletas ya hechas quedan.', campos: [listaDia('lista', 'Lista')] }),
        ],
      },
      {
        id: 'entregas', nombre: 'Entregas y cobros', decir: ['dónde está el chofer', 'seguir la camioneta', 'qué cobró el chofer', 'cómo va el reparto'], ruta: '/entregas', permiso: ['reparto'],
        que: 'Cómo va el reparto: dónde está la camioneta, qué entregó y cobró el chofer, y cuánto efectivo tiene que traer.',
        lleva: ['mi_reparto', 'pedidos'], colecciones: ['pedidos', 'pedidos_repartos', 'chofer_ubicaciones', 'repartos'],
        consultas: ['Qué se entregó y qué falta (en cada pedido: entrega.estado)', 'Cuánto cobró el chofer, en efectivo y por transferencia (en cada pedido: cobros)', 'Quién quedó debiendo', 'Dónde está la camioneta'], aMano: ['Ver la camioneta moverse en el mapa'],
        acciones: [
          accion('cobros_a_lista', 'Pasar los cobros del chofer a Mi Reparto', 'La lista queda con quién pagó y quién debe. No toca lo que se cargó a mano.', { decir: ['traer lo que cobró el chofer', 'rendición del chofer', 'pasar la cobranza del chofer'], permiso: ['reparto'], funcion: 'entregas.pasarCobrosALista', campos: [repartoDia('reparto', 'Reparto')] }),
        ],
      },
      {
        id: 'chofer', nombre: 'Mis entregas', decir: ['pantalla del chofer', 'lo que ve el repartidor'], ruta: '/chofer', permiso: ['chofer'], que: 'La pantalla del chofer, en el celular (se abre desde la página de La Trinidad): sus clientes en orden, entregar, cobrar y compartir por dónde va.',
        lleva: ['entregas'], colecciones: ['pedidos', 'pedidos_repartos', 'pedidos_recorridos'], consultas: ['Qué clientes faltan', 'Cuánto tiene que pagar cada uno'], aMano: ['Compartir por dónde va: lo hace el celular del chofer durante el reparto', 'Avisar que llegó o que descargó: lo toca el chofer'],
        acciones: [
          accion('entrega_informar', 'Anotar una entrega', 'Lo que pasó en la puerta del cliente: se entregó, no se pudo, o todavía falta. El cliente lo ve en su cuenta.', { decir: ['ya entregué', 'no había nadie', 'no se pudo entregar'], permiso: ['chofer'], funcion: 'entregas.informarEntrega', campos: [pedido('pedido', 'Pedido'), opcion('estado', 'Queda', ['entregado', 'no-entregado', 'por-entregar'], { antes: 'pedido.entrega.estado' }), texto('nota', 'Nota', opcional)] }),
          accion('cobro_anotar', 'Anotar un cobro del reparto', 'Lo que pagó el cliente al recibir, en efectivo o por transferencia. Se suma a lo anterior.', { decir: ['el chofer cobró', 'cobré en la puerta', 'me dio efectivo en la entrega'], permiso: ['chofer'], funcion: 'entregas.informarCobro', campos: [pedido('pedido', 'Pedido'), monto('monto', 'Pagó'), opcion('medio', 'Cómo pagó', ['efectivo', 'transferencia'])] }),
          accion('cobro_anular', 'Anular un cobro del reparto', 'Para corregir uno mal anotado.', { decir: ['anoté mal lo que cobré', 'corregir un cobro del chofer'], permiso: ['chofer'], funcion: 'entregas.anularCobro', irreversible: 'Ese cobro deja de contar. Queda anotado que se anuló.', campos: [pedido('pedido', 'Pedido'), item('cobro', 'Cobro', 'pedido.cobros', ['monto', 'medio'])] }),
        ],
      },
      {
        id: 'operario', nombre: 'Kilos y stock', decir: ['pantalla del operario', 'stock de la cámara', 'qué hay en la heladera'], ruta: '/operario', permiso: ['kilos'], que: 'La pantalla del operario, en el celular (se abre desde la página de La Trinidad): los kilos de cada pedido y lo que hay en la cámara.',
        lleva: ['pedidos'], colecciones: ['pedidos', 'cortes', 'stock_real', 'stock_conteos'], consultas: ['Cuánto hay de cada corte según el último conteo', 'Quién contó y cuándo', 'Qué pedidos falta pesar'], aMano: [],
        acciones: [
          accion('stock_contar', 'Anotar lo que hay en la cámara', 'Los kilos contados de un corte. Queda en el historial; no cambia ningún otro dato.', { decir: ['contar stock', 'inventario', 'cuánta carne queda', 'qué hay en la cámara', 'conteo de la heladera'], permiso: ['kilos'], funcion: 'stock.contarStock', campos: [corte('corte', 'Corte'), kg('kg', 'Hay', { cero: true, maximo: 50000 }), texto('nota', 'Nota', opcional)] }),
        ],
      },
    ],
  },
  {
    id: 'ventas', nombre: 'Ventas y facturación', que: 'Boletas, facturas y precios de los clientes.',
    pantallas: [
      {
        id: 'facturacion', nombre: 'Facturación', decir: ['facturas', 'boletas', 'comprobantes', 'facturar', 'afip', 'arca'], ruta: '/facturacion', permiso: ['facturar'], solapas: ['boletas', 'facturacion', 'clientes', 'productos', 'actividad'],
        que: 'Boletas de venta, facturas, los datos y precios de cada cliente, los productos y el registro de quién hizo qué.',
        lleva: ['contactos', 'mi_reparto'], colecciones: ['boletas_venta', 'facturacion_facturas', 'facturacion_notas_credito', 'facturacion_actividad', 'cortes', 'contactos'],
        consultas: ['Boletas sin facturar de un cliente', 'Facturas de un mes o de un cliente', 'Quién anuló o borró algo', 'A qué precio le vendemos a cada uno'], aMano: ['Imprimir o bajar el comprobante', 'Mandarlo por WhatsApp'],
        seBusca: {
          'Facturas de un mes o de un cliente': { decir: ['buscar una factura', 'facturas emitidas', 'facturas viejas', 'facturas para el contador'], ir: ['fz-facturacion'] },
          'Boletas sin facturar de un cliente': { decir: ['qué falta facturar', 'boletas pendientes de facturar', 'buscar una boleta'], ir: ['fz-boletas', 'boletas-buscar'] },
          'Quién anuló o borró algo': { decir: ['registro de actividad', 'quién hizo qué', 'historial de cambios'], ir: ['fz-actividad'] },
          'A qué precio le vendemos a cada uno': { decir: ['precios de un cliente', 'cuánto vale un corte', 'cuánto sale un corte', 'a cuánto le vendo', 'lista de precios de clientes'], ir: ['fz-clientes', 'fz-clientes-buscar'] },
          'Imprimir o bajar el comprobante': { decir: ['imprimir una boleta', 'imprimir una factura', 'descargar pdf', 'comprobante en papel'], ir: ['fz-boletas', 'boletas-buscar'] },
          'Mandarlo por WhatsApp': { decir: ['mandar la boleta por whatsapp', 'enviar la factura al cliente', 'pasarle el comprobante'], ir: ['fz-boletas', 'boletas-buscar'] },
        },
        acciones: [
          accion('boleta_crear', 'Hacer una boleta', 'Cliente, productos, kilos y precios. Se puede facturar en el mismo paso, solo si se pide.', { decir: ['boleta nueva', 'nueva venta', 'vender', 'hacer una venta', 'remito para un cliente', 'le vendí a un cliente', 'cargar una boleta', 'nota de venta'], ir: ['fz-boletas', 'boleta-nueva'], permiso: ['facturar'], funcion: 'boletas.crearBoletaDeVenta', herramienta: 'proponer_boleta_nueva' }),
          accion('boleta_corregir', 'Corregir una boleta', 'Cambia la fecha, el cliente o los renglones de una boleta sin facturar. Van todos los renglones como tienen que quedar.', { decir: ['editar una boleta', 'me equivoqué en la boleta', 'cambiar una boleta'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'boletas.editarBoleta', algunoDe: ['cliente', 'fecha', 'renglones'], campos: [boleta('boleta', 'Boleta'), cliente('cliente', 'Cliente', { ...opcional, antes: 'boleta.clienteNombre' }), fecha('fecha', 'Fecha', { ...opcional, antes: 'boleta.fecha' }), { ...renglonesConPrecio, ...opcional, antes: 'boleta.renglones' }] }),
          accion('boleta_kilos', 'Cargarle los kilos a una boleta', 'Una boleta que tenía solo el monto pasa a tener el detalle de productos.', { decir: ['agregar el detalle a la boleta', 'boleta con solo el monto'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'boletas.cargarKilos', campos: [boleta('boleta', 'Boleta'), cliente(), renglonesConPrecio], aviso: 'El total pasa a ser el que sale de los kilos y los precios.' }),
          accion('boleta_venta', 'Cambiar el vendedor o el canal de una boleta', 'Es para las cuentas de ganancia. No cambia el importe ni lo que ve el cliente.', { decir: ['esa venta fue en el local', 'esa boleta es de otro vendedor'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'boletas.corregirVenta', algunoDe: ['vendedor', 'canal'], campos: [boleta('boleta', 'Boleta'), texto('vendedor', 'Vendedor', opcional), opcion('canal', 'Canal', ['Reparto', 'Local'], opcional)] }),
          accion('boleta_anular', 'Anular una boleta', 'Queda marcada como anulada y no suma. Si venía de un pedido, el pedido vuelve a estar libre.', { decir: ['dejar sin efecto una boleta', 'cancelar una venta'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'boletas.anularBoleta', irreversible: 'Una boleta anulada no se puede volver a activar.', campos: [boleta('boleta', 'Boleta'), motivo] }),
          accion('boleta_borrar', 'Borrar una boleta', 'La saca del todo. Una facturada no se puede borrar.', { decir: ['eliminar una boleta', 'sacar una boleta mal hecha'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'boletas.borrarBoleta', irreversible: 'La boleta se borra de verdad, sin copia. Si dudás, conviene anularla.', campos: [boleta('boleta', 'Boleta')] }),
          accion('boleta_al_chat', 'Mandar el comprobante al cliente', 'Le llega al chat de su cuenta en la página de La Trinidad.', { decir: ['enviar la boleta al chat del cliente', 'que le llegue el comprobante a su cuenta'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'equipo.mandarAlChat', campos: [boleta('boleta', 'Boleta')], irreversible: 'Lo que se manda no se puede sacar del chat del cliente.' }),
          accion('factura_emitir', 'Facturar boletas', 'Emite la factura de las boletas que la persona elija. Nunca se factura solo.', { decir: ['facturar una boleta', 'pasar boletas a factura', 'factura de lo que ya vendí', 'facturar a un cliente'], ir: ['fz-boletas', 'boletas-buscar'], permiso: ['facturar'], funcion: 'boletas.emitirFacturaBoletas', herramienta: 'proponer_factura', irreversible: 'Una factura emitida no se borra ni se edita: se anula con una nota de crédito.' }),
          accion('factura_manual', 'Hacer una factura sin boleta', 'Una factura suelta, con los productos que se digan.', { decir: ['factura nueva', 'nueva factura', 'hacer factura', 'crear factura', 'cargar factura', 'factura suelta'], ir: ['fz-facturacion', 'factura-nueva'], permiso: ['facturar'], funcion: 'boletas.emitirFacturaManual', irreversible: 'Una factura emitida no se borra ni se edita: se anula con una nota de crédito.', campos: [cliente(), opcion('ivaPct', 'IVA', [0, 10.5, 21]), renglonesConPrecio] }),
          accion('factura_anular', 'Anular una factura', 'Hace la nota de crédito y libera sus boletas.', { decir: ['nota de crédito', 'cancelar una factura', 'factura mal hecha', 'borrar una factura'], ir: ['fz-facturacion'], permiso: ['facturar'], funcion: 'boletas.anularFactura', irreversible: 'Se emite una nota de crédito: la factura queda anulada para siempre.', campos: [factura('factura', 'Factura'), motivo] }),
          accion('precio_cliente', 'Cambiar el precio de un cliente', 'El precio por kg que se le cobra a ese cliente por un producto.', { decir: ['subirle el precio a un cliente', 'aumento a un cliente', 'precio especial', 'cambiar a cuánto le vendo'], ir: ['fz-clientes', 'fz-clientes-buscar'], funcion: 'contactos.guardarPrecioKg', campos: [cliente(), corte('producto', 'Producto'), monto('precioKg', 'Precio por kg', { antes: 'cliente.precios.{producto}.precioKg' })] }),
          accion('precio_cliente_quitar', 'Quitar el precio de un cliente', 'Ese cliente queda sin precio para el producto.', { decir: ['sacar el precio especial de un cliente'], ir: ['fz-clientes', 'fz-clientes-buscar'], funcion: 'contactos.guardarPrecioKg', irreversible: 'El precio se borra de su ficha.', campos: [cliente(), corte('producto', 'Producto')] }),
          accion('producto_crear', 'Agregar un producto', 'Lo suma al catálogo con su código de facturación.', { decir: ['producto nuevo', 'dar de alta un producto', 'falta un producto en la boleta'], ir: ['fz-productos', 'producto-nuevo'], funcion: 'cortes.agregarProducto', campos: [texto('nombre', 'Producto'), texto('categoria', 'Categoría', opcional)] }),
          accion('producto_codigo', 'Cambiar el código de un producto', 'El número con el que sale en la factura.', { decir: ['número de producto', 'código de facturación'], ir: ['fz-productos'], funcion: 'cortes.ponerCodigo', campos: [corte('producto', 'Producto'), numero('codigo', 'Código', { minimo: 1, maximo: 99999, antes: 'producto.codigoFacturacion' })] }),
          accion('producto_unir', 'Unir dos productos repetidos', 'Uno queda archivado y su nombre pasa a ser otro nombre del que se conserva.', { decir: ['productos duplicados', 'el mismo producto está dos veces', 'unificar productos'], ir: ['fz-productos', 'productos-unir'], funcion: 'cortes.aplicarOrden', irreversible: 'Después de unirlos no se separan solos.', campos: [corte('repetido', 'El repetido'), corte('queda', 'El que queda')] }),
        ],
      },
      {
        id: 'precios_clientes', nombre: 'Precios de clientes', decir: ['calculadora de precios', 'calcular a cuánto vender', 'márgenes'], ruta: '/precios-clientes', que: 'Una calculadora de precios por cliente. No guarda nada.',
        lleva: ['facturacion'], colecciones: [], consultas: ['Calcular precios de venta a partir de un costo'], aMano: ['Imprimir la lista'], acciones: [],
      },
      {
        id: 'tablas_precios', nombre: 'Tablas de precios', decir: ['planilla de precios', 'excel de precios', 'tabla a mano'], ruta: '/tablas-precios', que: 'Planillas armadas a mano, con las filas y columnas que uno quiera.',
        lleva: [], colecciones: ['tablas_precios'], consultas: ['Qué dice una tabla'], aMano: ['Cambiar el orden arrastrando', 'Imprimir'],
        acciones: [
          accion('tabla_crear', 'Crear una tabla', 'Una planilla nueva.', { decir: ['planilla nueva', 'nueva tabla de precios', 'armar un cuadro'], ir: ['tabla-nueva'], funcion: 'tablas.crearTabla', campos: [texto('nombre', 'Nombre')] }),
          accion('tabla_renombrar', 'Cambiar el nombre de una tabla', 'Solo el título.', { decir: ['ponerle otro título a la planilla'], funcion: 'tablas.renombrarTabla', campos: [tabla('tabla', 'Tabla'), texto('nombre', 'Nombre', { antes: 'tabla.nombre' })] }),
          accion('tabla_columna_agregar', 'Agregar una columna', 'Al final de la tabla.', { decir: ['sumar columna a la planilla'], funcion: 'tablas.agregarColumna', campos: [tabla('tabla', 'Tabla'), texto('columna', 'Columna')] }),
          accion('tabla_columna_renombrar', 'Cambiar el título de una columna', 'Solo el título.', { decir: ['cambiar encabezado de la planilla'], funcion: 'tablas.renombrarColumna', campos: [tabla('tabla', 'Tabla'), item('columna', 'Columna', 'tabla.columnas', ['']), texto('nombre', 'Queda', { antes: 'columna.' })] }),
          accion('tabla_columna_borrar', 'Borrar una columna', 'Con todo lo que tiene escrito.', { decir: ['sacar una columna de la planilla'], funcion: 'tablas.eliminarColumna', irreversible: 'Se pierde todo lo escrito en esa columna.', campos: [tabla('tabla', 'Tabla'), item('columna', 'Columna', 'tabla.columnas', [''])] }),
          accion('tabla_fila_agregar', 'Agregar una fila', 'Con sus valores, en el orden de las columnas.', { decir: ['sumar renglón a la planilla'], funcion: 'tablas.agregarFila', campos: [tabla('tabla', 'Tabla'), lista('valores', 'Valores', [texto('valor', 'Valor', { vacio: true })], opcional)] }),
          accion('tabla_fila_borrar', 'Borrar una fila', 'Con todo lo que tiene escrito.', { decir: ['sacar un renglón de la planilla'], funcion: 'tablas.eliminarFila', irreversible: 'Se pierde lo escrito en esa fila.', campos: [tabla('tabla', 'Tabla'), item('fila', 'Fila', 'tabla.filas', ['valores'])] }),
          accion('tabla_celda', 'Escribir en una casilla', 'Cambia un valor de la tabla.', { decir: ['cambiar un valor de la planilla', 'completar la tabla'], funcion: 'tablas.actualizarCelda', campos: [tabla('tabla', 'Tabla'), item('fila', 'Fila', 'tabla.filas', ['valores']), item('columna', 'Columna', 'tabla.columnas', ['']), texto('valor', 'Queda', { vacio: true })] }),
          accion('tabla_borrar', 'Borrar una tabla', 'La saca entera.', { decir: ['eliminar la planilla'], funcion: 'tablas.eliminarTabla', irreversible: 'Se borra la tabla completa.', campos: [tabla('tabla', 'Tabla')] }),
        ],
      },
    ],
  },
  {
    id: 'personas', nombre: 'Clientes, proveedores y equipo', que: 'Las fichas de todos y quién puede entrar a la app.',
    pantallas: [
      {
        id: 'contactos', nombre: 'Proveedores y clientes', decir: ['clientes', 'proveedores', 'agenda de clientes', 'fichas', 'teléfonos', 'direcciones', 'buscar un cliente', 'buscar un proveedor'], ruta: '/contactos',
        que: 'La ficha de cada uno: teléfonos, dirección, datos para facturar, etiquetas, compras y deuda. Hay una vista de árbol por etiqueta o grupo.',
        lleva: ['facturacion', 'saldo_proveedores', 'zonas'], colecciones: ['contactos', 'pedidos_grupos'],
        consultas: ['Datos de un cliente o proveedor', 'Quiénes tienen una etiqueta', 'Qué se le compró y su saldo a pagar', 'Último precio que cobró un proveedor'], aMano: ['Ubicar la dirección en el mapa'],
        seBusca: {
          'Datos de un cliente o proveedor': { decir: ['teléfono de un cliente', 'dirección de un cliente', 'cuit de un cliente', 'buscar un contacto'], ir: ['contactos-buscar'] },
          'Quiénes tienen una etiqueta': { decir: ['ver clientes por etiqueta', 'árbol de contactos', 'clientes por barrio'], ir: ['contactos-arbol'] },
        },
        acciones: [
          accion('contacto_crear', 'Agregar un cliente o proveedor', 'Crea la ficha, o le suma el rol si ya existe.', { decir: ['cliente nuevo', 'agregar cliente', 'nuevo proveedor', 'dar de alta un cliente', 'alta de cliente', 'agendar un cliente', 'tengo un cliente nuevo'], ir: ['contacto-nuevo'], funcion: 'contactos.crearContacto', herramienta: 'proponer_contacto' }),
          accion('contacto_corregir', 'Corregir una ficha', 'Nombre, teléfono, dirección o notas. Solo cambia lo que se diga.', { decir: ['cambiar el teléfono de un cliente', 'cambió de dirección', 'editar un cliente', 'actualizar datos de un proveedor'], ir: ['contactos-buscar'], funcion: 'contactos.actualizarContacto', algunoDe: ['nombre', 'telefono', 'direccion', 'notas'], campos: [contacto('contacto', 'Contacto'), texto('nombre', 'Nombre', { ...opcional, antes: 'contacto.nombre' }), texto('telefono', 'Teléfono principal', { ...opcional, vacio: true, antes: 'contacto.contacto.telefono' }), texto('direccion', 'Dirección', { ...opcional, vacio: true, antes: 'contacto.contacto.direccion' }), texto('notas', 'Notas', { ...opcional, vacio: true, antes: 'contacto.notas' })] }),
          accion('contacto_fiscal', 'Cargar los datos para facturar', 'CUIT o DNI, condición de IVA, domicilio y mail.', { decir: ['poner el cuit', 'datos fiscales', 'condición de iva', 'responsable inscripto', 'monotributista', 'razón social'], ir: ['contactos-buscar'], funcion: 'contactos.actualizarContacto', algunoDe: ['tipoDoc', 'nroDoc', 'condicionIVA', 'domicilioFiscal', 'email'], campos: [cliente(), opcion('tipoDoc', 'Documento', ['CUIT', 'DNI', 'CUIL'], { ...opcional, antes: 'cliente.fiscal.tipoDoc' }), texto('nroDoc', 'Número', { ...opcional, antes: 'cliente.fiscal.nroDoc' }), opcion('condicionIVA', 'Condición de IVA', ['RESP. INSCRIPTO', 'MONOTRIBUTO', 'EXENTO', 'CONSUMIDOR FINAL', 'NO RESPONSABLE'], { ...opcional, antes: 'cliente.fiscal.condicionIVA' }), texto('domicilioFiscal', 'Domicilio fiscal', { ...opcional, antes: 'cliente.fiscal.domicilioFiscal' }), texto('email', 'Mail', { ...opcional, antes: 'cliente.fiscal.email' })] }),
          accion('contacto_roles', 'Decir si es cliente, proveedor o los dos', 'Cambia qué es ese contacto.', { decir: ['un cliente que también es proveedor'], ir: ['contactos-buscar'], funcion: 'contactos.actualizarContacto', campos: [contacto('contacto', 'Contacto'), siNo('cliente', 'Es cliente', { antes: 'contacto.roles.cliente' }), siNo('proveedor', 'Es proveedor', { antes: 'contacto.roles.proveedor' })] }),
          accion('contacto_alias', 'Agregar otro nombre', 'Otra forma en que lo llaman, para que se lo reconozca.', { decir: ['apodo de un cliente', 'lo conocemos por otro nombre', 'sobrenombre'], ir: ['contactos-buscar'], funcion: 'contactos.actualizarContacto', campos: [contacto('contacto', 'Contacto'), texto('alias', 'También se llama')] }),
          accion('contacto_etiqueta', 'Poner o sacar una etiqueta', 'Las etiquetas agrupan contactos, como "Saavedra".', { decir: ['etiquetar un cliente', 'marcar clientes de un barrio'], ir: ['contactos-buscar'], funcion: 'contactos.actualizarContacto', campos: [contacto('contacto', 'Contacto'), texto('etiqueta', 'Etiqueta'), siNo('poner', 'Ponerla', { porDefecto: true })] }),
          accion('etiqueta_crear', 'Crear una etiqueta', 'Queda lista aunque todavía no la tenga nadie.', { decir: ['etiqueta nueva'], ir: ['contactos-arbol', 'arbol-etiquetas', 'arbol-nueva'], funcion: 'contactos.crearEtiqueta', campos: [texto('nombre', 'Etiqueta')] }),
          accion('contacto_archivar', 'Archivar un contacto', 'Deja de aparecer en las listas. No se borra nada.', { decir: ['borrar un cliente', 'eliminar un proveedor', 'ya no me compra', 'dar de baja un cliente', 'ocultar un contacto'], ir: ['contactos-buscar'], funcion: 'contactos.archivarContacto', campos: [contacto('contacto', 'Contacto')] }),
          accion('contacto_reactivar', 'Reactivar un contacto archivado', 'Vuelve a aparecer.', { decir: ['volvió un cliente viejo', 'recuperar un cliente borrado', 'desarchivar'], ir: ['contactos-buscar'], funcion: 'contactos.reactivarContacto', campos: [contacto('contacto', 'Contacto', { archivados: true })] }),
          accion('contacto_fusionar', 'Unir dos fichas repetidas', 'Todo lo del repetido pasa al que queda, y el repetido se archiva.', { decir: ['cliente duplicado', 'el mismo cliente está dos veces', 'juntar dos clientes', 'unificar contactos'], ir: ['contactos-buscar'], funcion: 'fusionContactos.fusionarContactos', irreversible: 'Las compras, pesadas y saldos del repetido pasan al otro, y no se separan solos.', campos: [contacto('repetido', 'El repetido'), contacto('queda', 'El que queda'), texto('nombre', 'Nombre final', { ...opcional, antes: 'queda.nombre' })] }),
          accion('vendedor_crear', 'Agregar un vendedor', 'Alguien que tiene sus propios clientes, para ver cuánto deja cada uno.', { decir: ['vendedor nuevo', 'cartera de clientes nueva'], ir: ['contactos-vendedores', 'vendedor-nuevo'], funcion: 'vendedores.crearVendedor', campos: [texto('nombre', 'Nombre'), opcion('mercaderia', 'De dónde saca la mercadería', ['De La Trinidad, al costo', 'La compra afuera'], { porDefecto: 'De La Trinidad, al costo' }), opcion('ganancia', 'Su ganancia', ['Es del negocio', 'Es suya, aparte'], { porDefecto: 'Es del negocio' })] }),
          accion('vendedor_cambiar', 'Corregir un vendedor', 'Su nombre, de dónde saca la mercadería o de quién es su ganancia.', { decir: ['cambiar el nombre de un vendedor'], ir: ['contactos-vendedores'], funcion: 'vendedores.cambiarVendedor', algunoDe: ['nombre', 'mercaderia', 'ganancia'], campos: [texto('vendedor', 'Vendedor'), texto('nombre', 'Nombre nuevo', opcional), opcion('mercaderia', 'De dónde saca la mercadería', ['De La Trinidad, al costo', 'La compra afuera'], opcional), opcion('ganancia', 'Su ganancia', ['Es del negocio', 'Es suya, aparte'], opcional)] }),
          accion('vendedor_quitar', 'Quitar un vendedor', 'Solo si ya no tiene clientes. Lo que vendió queda a su nombre.', { decir: ['sacar un vendedor'], ir: ['contactos-vendedores'], funcion: 'vendedores.quitarVendedor', campos: [texto('vendedor', 'Vendedor')] }),
          accion('cliente_vendedor', 'Decir de qué vendedor es un cliente', 'Las boletas nuevas quedan a nombre de ese vendedor. Las de antes no cambian.', { decir: ['pasar un cliente a otro vendedor', 'este cliente es mío', 'asignar clientes a un vendedor'], ir: ['contactos-clientes'], funcion: 'vendedores.ponerVendedor', campos: [cliente(), texto('vendedor', 'Vendedor')] }),
          accion('cliente_canal', 'Decir si un cliente es de reparto o del local', 'Es el canal de sus boletas nuevas.', { decir: ['le vendo en el local', 'pasarlo a reparto'], ir: ['contactos-clientes'], funcion: 'vendedores.ponerCanal', campos: [cliente(), opcion('canal', 'Canal', ['Reparto', 'Local'])] }),
          accion('grupo_crear', 'Crear un grupo de clientes', 'Por zona, por empresa o por lo que haga falta.', { decir: ['nuevo grupo', 'agrupar clientes'], ir: ['contactos-arbol', 'arbol-grupos', 'arbol-nueva'], funcion: 'contactos.crearGrupo', campos: [texto('nombre', 'Nombre'), opcion('tipo', 'Tipo', ['zona', 'empresa', 'barrio', 'otro'], { porDefecto: 'otro' }), texto('descripcion', 'Detalle', opcional)] }),
          accion('grupo_cambiar', 'Corregir un grupo', 'Nombre o detalle.', { decir: ['editar un grupo', 'renombrar un grupo'], ir: ['contactos-arbol', 'arbol-grupos'], funcion: 'contactos.cambiarGrupo', algunoDe: ['nombre', 'descripcion'], campos: [grupo('grupo', 'Grupo'), texto('nombre', 'Nombre', { ...opcional, antes: 'grupo.nombre' }), texto('descripcion', 'Detalle', { ...opcional, antes: 'grupo.descripcion' })] }),
          accion('grupo_cliente', 'Poner o sacar un cliente de un grupo', 'Un cliente puede estar en varios.', { decir: ['meter un cliente en un grupo', 'cambiar de grupo a un cliente'], ir: ['contactos-arbol', 'arbol-grupos'], funcion: 'contactos.cambiarGrupo', campos: [grupo('grupo', 'Grupo'), cliente(), siNo('poner', 'Ponerlo', { porDefecto: true })] }),
          accion('grupo_borrar', 'Borrar un grupo', 'Los clientes no se borran.', { decir: ['eliminar un grupo de clientes'], ir: ['contactos-arbol', 'arbol-grupos'], funcion: 'contactos.borrarGrupo', irreversible: 'El grupo se borra. Las fichas de los clientes quedan igual.', campos: [grupo('grupo', 'Grupo')] }),
        ],
      },
      {
        id: 'cuentas_clientes', nombre: 'Cuentas de clientes', decir: ['clientes registrados en la página', 'usuarios de la página', 'mi cuenta de los clientes'], ruta: '/cuentas-clientes', que: 'Las cuentas que los clientes se crean en la página de La Trinidad. Hasta que un gerente las vincula a su ficha, no ven ningún dato.',
        lleva: ['contactos'], colecciones: ['clientes_cuentas', 'clientes_envios', 'clientes_ajustes'], consultas: ['Quién se registró y falta vincular', 'Si un cliente tiene cuenta', 'Qué comprobantes se mandaron al chat'], aMano: [],
        acciones: [
          accion('cuenta_vincular', 'Vincular una cuenta a su ficha', 'Desde ahí ve sus pedidos y comprobantes, y solo los suyos.', { decir: ['un cliente se registró en la página', 'habilitar a un cliente en la página', 'que vea sus pedidos en la página'], funcion: 'cuentasClientes.actualizarCuenta', campos: [cuentaCliente('cuenta', 'Cuenta'), cliente('cliente', 'Es este cliente')], aviso: 'Antes llamalo al teléfono de la ficha y confirmá que es quien dice ser y que ese es su mail. Si tenía otra ficha, se borra su charla.' }),
          accion('cuenta_desvincular', 'Desvincular una cuenta', 'Deja de ver pedidos y comprobantes.', { decir: ['sacarle a un cliente el acceso a sus pedidos en la página'], funcion: 'cuentasClientes.actualizarCuenta', irreversible: 'Se borra la charla de esa cuenta.', campos: [cuentaCliente('cuenta', 'Cuenta')] }),
          accion('cuenta_bloquear', 'Bloquear o habilitar una cuenta', 'Bloqueada no puede entrar.', { decir: ['que un cliente no entre más a la página', 'desbloquear la cuenta de un cliente'], funcion: 'cuentasClientes.actualizarCuenta', campos: [cuentaCliente('cuenta', 'Cuenta'), siNo('bloqueada', 'Bloqueada')] }),
          accion('cuenta_pedir_mail', 'Pedir o no que confirmen el mail', 'Prendido, quien crea una cuenta con mail y clave primero toca un enlace que le llega.', { decir: ['validar el mail de los clientes nuevos', 'que los clientes entren sin confirmar el mail'], funcion: 'cuentasClientes.ajustesDeCuentas', campos: [siNo('pedir', 'Pedir que confirmen el mail')] }),
        ],
      },
      {
        id: 'equipo', nombre: 'Equipo y accesos', decir: ['usuarios', 'claves', 'quién puede entrar', 'permisos del personal', 'empleados con acceso'], ruta: '/equipo', que: 'Quién entra a la app, qué puede hacer y en qué horario. Solo gerentes.',
        lleva: [], colecciones: ['equipo'], consultas: ['Quién tiene acceso y con qué permisos', 'Desde qué aparatos entró cada uno'],
        seBusca: { 'Desde qué aparatos entró cada uno': { decir: ['desde dónde entraron', 'aparatos nuevos', 'quién entró'], ir: ['aparatos'] } },
        aMano: [],
        acciones: [
          accion('equipo_crear', 'Crear un usuario', 'Alguien del equipo para que entre con usuario y clave: chofer, operario, quien factura o un gerente. Poné lo que te dijeron; lo que falte se completa en la tarjeta. La clave no se pide ni se escribe en el chat: la escribe la persona en la tarjeta.', { decir: ['agregar una persona al equipo', 'nuevo usuario', 'dar de alta un empleado', 'crear acceso para alguien', 'crear un chofer', 'usuario para el operario'], ir: ['persona-nueva'], funcion: 'equipo.crearPersona', formulario: 'persona', campos: [texto('nombre', 'Nombre', opcional), texto('usuario', 'Usuario', opcional), varias('permisos', 'Qué puede hacer', ['gerente', 'facturar', 'kilos', 'reparto', 'chofer'], opcional), hora('desde', 'Entra desde', opcional), hora('hasta', 'Hasta', opcional), varias('dias', 'Días', ['Domingo', ...DIAS], opcional)] }),
          accion('equipo_clave', 'Cambiar la clave de una persona', 'Se olvidó la clave o hay que ponerle otra. La clave no se pide ni se escribe en el chat: la escribe la persona en la tarjeta. Se le cierran las sesiones abiertas.', { decir: ['se olvidó la contraseña', 'cambiar contraseña', 'resetear clave', 'no puede entrar un empleado'], funcion: 'equipo.actualizarPersona', formulario: 'persona', campos: [delEquipo('persona', 'Persona')] }),
          accion('equipo_cerrar_aparato', 'Cerrar la sesión de un aparato', 'Cierra ahí la sesión de una persona. Sin decir cuál, muestra desde qué aparatos entró.', { decir: ['cerrar sesión en otra compu', 'me robaron el celular', 'sacar un aparato'], ir: ['aparatos'], funcion: 'equipo.cerrarAparato', campos: [delEquipo('persona', 'Persona'), item('aparato', 'Aparato', 'aparatos', ['aparato', 'lugar', 'desde'])], aviso: 'Con la clave puede volver a entrar. Si no sabés quién fue, cambiá también la clave.' }),
          accion('equipo_permisos', 'Cambiar los permisos de una persona', 'Qué puede hacer en la app.', { decir: ['darle permiso a un empleado', 'que pueda facturar', 'hacer gerente a alguien', 'sacarle permisos'], funcion: 'equipo.actualizarPersona', campos: [delEquipo('persona', 'Persona'), varias('permisos', 'Permisos', ['gerente', 'facturar', 'kilos', 'reparto', 'chofer'], { antes: 'persona.permisos' })], aviso: 'Con "gerente" puede ver y cambiar todo.' }),
          accion('equipo_horario', 'Cambiar el horario de una persona', 'Fuera de su horario no puede entrar.', { decir: ['en qué horario puede entrar un empleado', 'limitar el horario'], funcion: 'equipo.actualizarPersona', campos: [delEquipo('persona', 'Persona'), hora('desde', 'Desde'), hora('hasta', 'Hasta'), varias('dias', 'Días', ['Domingo', ...DIAS], { numeros: true, desde: 0 })] }),
          accion('equipo_sin_horario', 'Sacarle el horario a una persona', 'Puede entrar a cualquier hora.', { decir: ['que pueda entrar siempre', 'sin límite de horario'], funcion: 'equipo.actualizarPersona', campos: [delEquipo('persona', 'Persona')] }),
          accion('equipo_bloquear', 'Bloquear o habilitar a una persona', 'Bloqueada no puede entrar y se le cierra la sesión.', { decir: ['echar a un empleado', 'sacarle el acceso a alguien', 'se fue un empleado', 'desbloquear a alguien'], funcion: 'equipo.actualizarPersona', campos: [delEquipo('persona', 'Persona'), siNo('activo', 'Puede entrar', { antes: 'persona.activo' })] }),
          accion('equipo_nombre', 'Corregir el nombre de una persona', 'Solo el nombre que se muestra.', { decir: ['está mal escrito el nombre de un empleado'], funcion: 'equipo.actualizarPersona', campos: [delEquipo('persona', 'Persona'), texto('nombre', 'Nombre', { antes: 'persona.nombre' })] }),
        ],
      },
    ],
  },
  {
    id: 'semana', nombre: 'Semana y balance', que: 'Lo que se compró, se gastó y se pagó en la semana, y cuánto quedó.',
    pantallas: [
      {
        id: 'gestion_semanal', nombre: 'Gestión semanal', decir: ['la semana', 'compras de la semana', 'lo que entró y salió', 'caja de la semana'], ruta: '/gestion-semanal', solapas: ['mercaderia', 'embutidos', 'empleados', 'gastos', 'clientes', 'pagos-proveedores'],
        que: 'La semana en curso: mercadería, embutidos, empleados, gastos, clientes con cuenta y pagos a proveedores.',
        lleva: ['balance', 'contactos', 'saldo_proveedores'], colecciones: ['gestion_semanal', 'cortes'],
        consultas: ['Todo lo cargado en la semana', 'Cuánto se le compró a cada proveedor', 'Adelantos y sueldos', 'Qué boletas de proveedores faltan pagar'], aMano: ['Imprimir'],
        seBusca: {
          'Adelantos y sueldos': { decir: ['cuánto le pagué a un empleado', 'sueldos de la semana', 'vales de los empleados'], ir: ['semana-empleados', 'empleados-resumen'] },
          'Qué boletas de proveedores faltan pagar': { decir: ['compras que falta pagar', 'proveedores sin pagar', 'deudas con proveedores de la semana'], ir: ['semana-pagos-proveedores'] },
        },
        acciones: [
          accion('mercaderia_agregar', 'Cargar mercadería a la semana', 'Directo a la semana, con cortes, kilos y precio por kg.', { decir: ['compré mercadería', 'le compré a un proveedor', 'compra nueva', 'cargar una compra', 'entrada de carne con precio', 'boleta de un proveedor'], ir: ['semana-mercaderia', 'semana-form-mercaderia'], funcion: 'semana.agregarMercaderia', usaSemana: true, campos: [proveedor(), dia(), lista('cortes', 'Cortes', [corte('corte', 'Corte'), kg('kg', 'Kilos'), monto('precioKg', 'Precio por kg', { cero: true })], { minimo: 1 })] }),
          accion('mercaderia_corregir_corte', 'Corregir un corte de la semana', 'Cambia los kilos o el precio de un corte ya cargado.', { decir: ['cambiar el precio de una compra', 'me equivoqué en los kilos de la compra', 'falta el precio de la mercadería'], ir: ['semana-mercaderia'], funcion: 'semana.actualizarMercaderia', usaSemana: true, algunoDe: ['kg', 'precioKg'], campos: [item('entrada', 'Entrada', 'semana.mercaderia', ['proveedor', 'dia']), item('corte', 'Corte', 'entrada.cortes', ['corte', 'kg', 'precioKg']), kg('kg', 'Kilos', { ...opcional, antes: 'corte.kg' }), monto('precioKg', 'Precio por kg', { ...opcional, cero: true, antes: 'corte.precioKg' })] }),
          accion('mercaderia_dia', 'Cambiar el día de una entrada', 'Pasa la entrada de mercadería a otro día.', { decir: ['la compra fue otro día', 'mover una compra'], ir: ['semana-mercaderia'], funcion: 'semana.actualizarMercaderia', usaSemana: true, campos: [item('entrada', 'Entrada', 'semana.mercaderia', ['proveedor', 'dia']), dia('dia', 'Día', { antes: 'entrada.dia' })] }),
          accion('mercaderia_borrar_corte', 'Borrar un corte de una entrada', 'Si era el único, se va la entrada entera.', { decir: ['sacar un corte de la compra'], ir: ['semana-mercaderia'], funcion: 'semana.eliminarCorteDeMercaderia', usaSemana: true, irreversible: 'Los kilos de ese corte se borran de la semana.', campos: [item('entrada', 'Entrada', 'semana.mercaderia', ['proveedor', 'dia']), item('corte', 'Corte', 'entrada.cortes', ['corte', 'kg', 'precioKg'])] }),
          accion('mercaderia_borrar', 'Borrar una entrada de mercadería', 'Con todos sus cortes.', { decir: ['eliminar una compra', 'borrar mercadería'], ir: ['semana-mercaderia'], funcion: 'semana.eliminarMercaderia', usaSemana: true, irreversible: 'Se borra la compra entera de la semana y cambia el balance.', campos: [item('entrada', 'Entrada', 'semana.mercaderia', ['proveedor', 'dia'])] }),
          accion('embutidos_agregar', 'Cargar embutidos', 'Día, tipo, kilos y precio por kg.', { decir: ['chorizos', 'morcilla', 'salchicha', 'hicimos embutidos', 'anotar embutidos'], ir: ['semana-embutidos', 'semana-form-embutidos'], funcion: 'semana.agregarEmbutidos', usaSemana: true, campos: [dia(), lista('embutidos', 'Embutidos', [texto('tipo', 'Tipo'), kg('kg', 'Kilos'), monto('precioKg', 'Precio por kg', { cero: true })], { minimo: 1 })] }),
          accion('embutidos_corregir', 'Corregir un embutido', 'Cambia los kilos o el precio.', { decir: ['cambiar kilos de chorizo'], ir: ['semana-embutidos'], funcion: 'semana.actualizarEmbutidos', usaSemana: true, algunoDe: ['kg', 'precioKg'], campos: [item('entrada', 'Entrada', 'semana.embutidos', ['dia']), item('embutido', 'Embutido', 'entrada.embutidos', ['tipo', 'kg', 'precioKg']), kg('kg', 'Kilos', { ...opcional, antes: 'embutido.kg' }), monto('precioKg', 'Precio por kg', { ...opcional, cero: true, antes: 'embutido.precioKg' })] }),
          accion('embutidos_borrar', 'Borrar una entrada de embutidos', 'Con todo lo que tiene.', { decir: ['eliminar embutidos cargados'], ir: ['semana-embutidos'], funcion: 'semana.eliminarEmbutidos', usaSemana: true, irreversible: 'Se borra de la semana y cambia el balance.', campos: [item('entrada', 'Entrada', 'semana.embutidos', ['dia'])] }),
          accion('corte_crear', 'Agregar un corte al catálogo', 'Queda disponible para siempre.', { decir: ['corte nuevo', 'no está el corte en la lista'], ir: ['semana-mercaderia', 'semana-cortes'], funcion: 'cortes.crearCorte', campos: [texto('nombre', 'Corte'), texto('categoria', 'Categoría', opcional)] }),
          accion('corte_renombrar', 'Cambiar el nombre de un corte', 'Lo ya cargado conserva el nombre que tenía.', { decir: ['está mal escrito un corte', 'renombrar corte'], ir: ['semana-mercaderia', 'semana-cortes'], funcion: 'cortes.renombrarCorte', campos: [corte('corte', 'Corte'), texto('nombre', 'Nombre', { antes: 'corte.nombre' })] }),
          accion('corte_categoria', 'Cambiar la categoría de un corte', 'Por ejemplo Cerdo o Embutidos.', { decir: ['pasar un corte a cerdo', 'a pollo o a vaca'], ir: ['semana-mercaderia', 'semana-cortes'], funcion: 'cortes.cambiarCategoria', campos: [corte('corte', 'Corte'), texto('categoria', 'Categoría', { vacio: true, antes: 'corte.categoria' })] }),
          accion('corte_alias', 'Agregar otro nombre a un corte', 'Para que se reconozca solo la próxima vez.', { decir: ['el corte se llama de otra forma', 'sinónimo de un corte'], ir: ['semana-mercaderia', 'semana-cortes'], funcion: 'cortes.agregarAlias', campos: [corte('corte', 'Corte'), texto('alias', 'También se dice')] }),
          accion('corte_archivar', 'Archivar un corte', 'Deja de aparecer. No se borra.', { decir: ['sacar un corte de la lista', 'eliminar un corte', 'ya no vendemos ese corte'], ir: ['semana-mercaderia', 'semana-cortes'], funcion: 'cortes.archivarCorte', campos: [corte('corte', 'Corte')] }),
          accion('corte_reactivar', 'Reactivar un corte', 'Vuelve a aparecer.', { decir: ['volver a usar un corte'], ir: ['semana-mercaderia', 'semana-cortes'], funcion: 'cortes.reactivarCorte', campos: [corte('corte', 'Corte', { archivados: true })] }),
          accion('empleado_sueldo', 'Poner el sueldo de un empleado', 'El sueldo de la semana. Si no estaba, lo agrega.', { decir: ['pagar sueldos', 'cuánto gana un empleado', 'empleado nuevo en la semana', 'jornal', 'aumento de sueldo'], ir: ['semana-empleados', 'empleado-sueldo'], funcion: 'semana.gestionarEmpleado', usaSemana: true, campos: [texto('nombre', 'Empleado'), monto('sueldo', 'Sueldo semanal')] }),
          accion('empleado_dias', 'Anotar los días trabajados', 'Qué días vino en la semana.', { decir: ['faltó', 'faltó un empleado', 'qué días vino', 'asistencia', 'presentismo'], ir: ['semana-empleados', 'empleados-resumen'], funcion: 'semana.gestionarEmpleado', usaSemana: true, campos: [item('empleado', 'Empleado', 'semana.empleados', ['nombre']), varias('dias', 'Días que vino', DIAS, { vacio: true, antes: 'empleado.diasTrabajados' })] }),
          accion('adelanto_agregar', 'Anotar un adelanto', 'Dinero entregado a un empleado a cuenta.', { decir: ['le di plata a un empleado', 'vale', 'anticipo', 'me pidió un adelanto', 'plata a cuenta del sueldo'], ir: ['semana-empleados', 'empleado-adelanto'], funcion: 'semana.agregarAdelanto', usaSemana: true, campos: [texto('empleado', 'Empleado'), monto('monto', 'Monto'), dia(), texto('descripcion', 'Detalle', opcional)] }),
          accion('adelanto_borrar', 'Borrar un adelanto', 'Lo saca de la semana.', { decir: ['eliminar un vale', 'anoté mal un adelanto'], ir: ['semana-empleados', 'empleados-resumen'], funcion: 'semana.eliminarAdelanto', usaSemana: true, irreversible: 'El adelanto se borra y deja de descontarse del sueldo.', campos: [item('adelanto', 'Adelanto', 'semana.adelantos', ['empleado', 'monto', 'dia', 'descripcion'])] }),
          accion('gasto_agregar', 'Anotar un gasto', 'Descripción, monto y fecha.', { decir: ['gasté plata', 'nafta', 'luz', 'pagué un arreglo', 'compré bolsas', 'gasto nuevo', 'salida de plata', 'pagar un servicio', 'alquiler'], ir: ['semana-gastos', 'semana-form-gastos'], funcion: 'semana.agregarGasto', herramienta: 'proponer_gasto' }),
          accion('gasto_borrar', 'Borrar un gasto', 'Lo saca de la semana.', { decir: ['eliminar un gasto', 'anoté mal un gasto'], ir: ['semana-gastos'], funcion: 'semana.eliminarGasto', usaSemana: true, irreversible: 'El gasto se borra y cambia el balance.', campos: [item('gasto', 'Gasto', 'semana.gastos', ['descripcion', 'monto', 'fecha'])] }),
          accion('cuenta_agregar', 'Anotar una boleta a un cliente con cuenta', 'Suma lo que se llevó en la semana.', { decir: ['fiar', 'cliente con cuenta corriente', 'se llevó sin pagar', 'anotar en la cuenta', 'le fié a un cliente'], ir: ['semana-clientes', 'semana-form-clientes'], funcion: 'semana.agregarBoletaCliente', usaSemana: true, campos: [texto('cliente', 'Cliente'), dia(), monto('monto', 'Monto')] }),
          accion('cuenta_corregir', 'Corregir una boleta de la cuenta', 'Cambia el monto o el día.', { decir: ['cambiar el monto en la cuenta corriente'], ir: ['semana-clientes'], funcion: 'semana.actualizarCliente', usaSemana: true, algunoDe: ['monto', 'dia'], campos: [item('cliente', 'Cliente', 'semana.clientesCuenta', ['nombre']), item('boleta', 'Boleta', 'cliente.boletas', ['dia', 'monto']), monto('monto', 'Monto', { ...opcional, antes: 'boleta.monto' }), dia('dia', 'Día', { ...opcional, antes: 'boleta.dia' })] }),
          accion('cuenta_renombrar', 'Corregir el nombre de un cliente con cuenta', 'Solo en la semana.', { decir: ['nombre mal escrito en la cuenta corriente'], ir: ['semana-clientes'], funcion: 'semana.actualizarCliente', usaSemana: true, campos: [item('cliente', 'Cliente', 'semana.clientesCuenta', ['nombre']), texto('nombre', 'Nombre', { antes: 'cliente.nombre' })] }),
          accion('cuenta_borrar_boleta', 'Borrar una boleta de la cuenta', 'Si era la única, se va el cliente de la semana.', { decir: ['sacar una boleta de la cuenta corriente'], ir: ['semana-clientes'], funcion: 'semana.eliminarBoletaCliente', usaSemana: true, irreversible: 'La boleta se borra de la cuenta de la semana.', campos: [item('cliente', 'Cliente', 'semana.clientesCuenta', ['nombre']), item('boleta', 'Boleta', 'cliente.boletas', ['dia', 'monto'])] }),
          accion('cuenta_borrar', 'Borrar un cliente con cuenta', 'Con todas sus boletas de la semana.', { decir: ['eliminar un cliente de la cuenta corriente'], ir: ['semana-clientes'], funcion: 'semana.eliminarCliente', usaSemana: true, irreversible: 'Se borran todas sus boletas de la semana.', campos: [item('cliente', 'Cliente', 'semana.clientesCuenta', ['nombre'])] }),
          accion('dinero_disponible', 'Registrar el dinero disponible para pagar', 'Efectivo, transferencia y cheques disponibles para proveedores.', { decir: ['cuánta plata tengo', 'efectivo disponible', 'plata en caja para proveedores'], ir: ['semana-pagos-proveedores', 'semana-form-pagos-proveedores'], funcion: 'semana.guardarDineroDisponible', usaSemana: true, algunoDe: ['efectivo', 'transferencia', 'cheques'], campos: [monto('efectivo', 'Efectivo', { ...opcional, cero: true, antes: 'semana.pagosProveedoresEstado.dineroDisponible.efectivo' }), monto('transferencia', 'Transferencia', { ...opcional, cero: true, antes: 'semana.pagosProveedoresEstado.dineroDisponible.transferencia' }), monto('cheques', 'Cheques', { ...opcional, cero: true, antes: 'semana.pagosProveedoresEstado.dineroDisponible.cheques' })] }),
          accion('proveedor_pagar', 'Pagarle a un proveedor', 'Anota con qué se pagó una boleta de mercadería, la marca pagada y lo descuenta del dinero disponible.', { decir: ['pago a proveedor', 'le pagué al frigorífico', 'saldar con un proveedor', 'pagarle', 'pagarle a un proveedor', 'pagarle la carne', 'pagar una compra'], ir: ['semana-pagos-proveedores'], funcion: 'semana.pagarBoletaProveedor', usaSemana: true, algunoDe: ['efectivo', 'transferencia', 'cheques'], campos: [item('entrada', 'Boleta de mercadería', 'semana.mercaderia', ['proveedor', 'dia']), monto('efectivo', 'Efectivo', opcional), monto('transferencia', 'Transferencia', opcional), monto('cheques', 'Cheques', opcional)] }),
          accion('proveedor_marcar_pagada', 'Marcar pagada una boleta de proveedor', 'La tilda o la destilda, sin anotar un pago.', { decir: ['tildar como pagada la compra', 'ya está paga la mercadería'], ir: ['semana-pagos-proveedores'], funcion: 'semana.marcarBoletasPagadas', usaSemana: true, campos: [item('entrada', 'Boleta de mercadería', 'semana.mercaderia', ['proveedor', 'dia']), siNo('pagada', 'Pagada')] }),
          accion('proveedor_pago_borrar', 'Borrar un pago a proveedor', 'Saca el pago anotado. La boleta sigue marcada como estaba.', { decir: ['anoté mal un pago a un proveedor', 'eliminar un pago'], ir: ['semana-pagos-proveedores'], funcion: 'semana.eliminarPagoProveedor', usaSemana: true, irreversible: 'El pago se borra de la semana.', campos: [item('pago', 'Pago', 'semana.pagosProveedores', ['proveedor', 'monto', 'metodoPago', 'fecha'])] }),
        ],
      },
      {
        id: 'ganancias', nombre: 'Ganancias', decir: ['ganancia por vendedor', 'cuánto dejó cada vendedor', 'cuánto ganó Tommy', 'ganancia de reparto y local', 'ganancia del mes'], ruta: '/ganancias', que: 'Cuánto dejó cada vendedor y cada canal, por semana o por mes: lo cobrado menos lo que costaron los kilos.',
        lleva: ['facturacion', 'contactos', 'gestion_semanal'], colecciones: ['boletas_venta', 'gestion_semanal', 'costos_cortes'], consultas: ['Ganancia por vendedor y por canal', 'Ganancia por cliente', 'Qué boletas no se pueden calcular'], aMano: [],
        acciones: [
          accion('costo_corte', 'Cargar el costo de un corte', 'Para un corte que no viene suelto del proveedor. Si hay un precio de ingreso, se usa ese.', { decir: ['cuánto me cuesta un corte', 'poner el costo por kilo'], ir: ['ganancias-periodo'], funcion: 'costos.guardarCosto', campos: [corte('corte', 'Corte'), monto('precioKg', 'Costo por kg'), fecha('desde', 'Vale desde', { porDefecto: 'hoy' })] }),
        ],
      },
      {
        id: 'balance', nombre: 'Balance', decir: ['cuánto gané', 'ganancia', 'resultado de la semana', 'cómo cerramos', 'números de la semana'], ruta: '/balance', que: 'Cuánto se compró, se gastó y quedó en la semana, y las semanas ya cerradas.',
        lleva: ['gestion_semanal'], colecciones: ['gestion_semanal'], consultas: ['Ganancia estimada de la semana', 'Comparar con semanas anteriores'], aMano: ['Imprimir'],
        acciones: [
          accion('semana_cerrar', 'Cerrar la semana', 'Cierra la semana en curso y abre una nueva vacía.', { decir: ['terminar la semana', 'cierre de caja', 'cierre semanal', 'cerrar la caja'], ir: ['semana-cerrar'], funcion: 'semana.cerrarYAbrirSemana', usaSemana: true, irreversible: 'La semana cerrada queda en el historial y no se vuelve a abrir. Todo lo nuevo va a la semana siguiente.' }),
          accion('semana_nueva', 'Abrir una semana', 'Solo si no hay ninguna abierta.', { decir: ['empezar la semana', 'semana nueva', 'no hay semana abierta'], funcion: 'semana.crearNuevaSemana' }),
          accion('balance_ganancia', 'Cambiar la ganancia por defecto', 'Los pesos por kg que se suponen de ganancia al calcular el balance. Es de cada usuario.', { decir: ['cuánto gano por kilo', 'margen por kilo'], ir: ['balance-ganancia'], funcion: 'semana.guardarConfiguracionesUsuario', algunoDe: ['mercaderia', 'embutidos'], campos: [monto('mercaderia', 'Mercadería, por kg', opcional), monto('embutidos', 'Embutidos, por kg', opcional)] }),
        ],
      },
    ],
  },
  {
    id: 'plata', nombre: 'Cuentas y saldos', que: 'Saldos con proveedores, deudas, cheques y transferencias.',
    pantallas: [
      {
        id: 'saldo_proveedores', nombre: 'Saldo de proveedores', decir: ['cuenta con un proveedor', 'cuánto le debo a un proveedor', 'saldo a favor', 'cuenta corriente del proveedor'], ruta: '/saldo-proveedores', otras: ['/saldo-clientes'],
        que: 'Cuentas con cada proveedor: sus boletas contra lo que se le vendió o pagó. Da el saldo a favor o en contra.',
        lleva: ['gestion_semanal', 'contactos'], colecciones: ['clientBalances', 'saldoProveedorVinculaciones'], consultas: ['El último saldo de un proveedor y su detalle'], aMano: ['Imprimir', 'Traer las boletas de la semana tildándolas en una lista'],
        acciones: [
          accion('saldo_crear', 'Hacer un saldo', 'Se cargan boletas y pagos y se calcula el saldo.', { decir: ['saldo nuevo', 'hacer cuentas con un proveedor', 'cuánto le quedo debiendo a un proveedor', 'sacar la cuenta con un proveedor'], ir: ['saldo-nuevo'], funcion: 'saldos.crearSaldo', campos: [proveedor(), fecha('fecha', 'Fecha', { porDefecto: 'hoy' }), lista('movimientos', 'Movimientos', [opcion('seccion', 'Qué es', SALDO_SECCIONES), monto('monto', 'Monto'), fecha('fecha', 'Fecha', opcional), texto('numero', 'N° de cheque', opcional)], { minimo: 1 })] }),
          accion('saldo_agregar', 'Agregar un movimiento a un saldo', 'Suma una boleta, un pago o una deuda y recalcula.', { decir: ['sumar un pago al saldo', 'agregar una boleta a la cuenta del proveedor'], funcion: 'saldos.editarSaldo', campos: [saldo('saldo', 'Saldo'), opcion('seccion', 'Qué es', SALDO_SECCIONES), monto('monto', 'Monto'), fecha('fecha', 'Fecha', opcional), texto('numero', 'N° de cheque', opcional)] }),
          ...SALDO_SECCIONES.map((s) => accion(`saldo_quitar_${s.toLowerCase()}`, `Quitar un movimiento de un saldo (${s === 'plataFavor' ? 'saldo a favor' : s})`, 'Lo saca y recalcula el saldo.', { decir: [`sacar ${QUITAR_DEL_SALDO[s]} del saldo`, `borrar ${QUITAR_DEL_SALDO[s]} de la cuenta del proveedor`], funcion: 'saldos.editarSaldo', irreversible: 'El movimiento se borra del saldo.', seccion: s, campos: [saldo('saldo', 'Saldo'), item('movimiento', 'Movimiento', `saldo.${s}`, ['date', 'id', 'amount'])] })),
          accion('saldo_borrar', 'Borrar un saldo', 'Lo saca de los guardados.', { decir: ['eliminar una cuenta de proveedor'], funcion: 'saldos.eliminarSaldo', irreversible: 'Se borra el saldo con todo su detalle.', campos: [saldo('saldo', 'Saldo')] }),
        ],
      },
      {
        id: 'transferencias', nombre: 'Transferencias', decir: ['plata que me transfirieron', 'comparar transferencias con boletas', 'depósitos de clientes'], ruta: '/transferencias', que: 'Compara lo que un cliente transfirió con las boletas que se le vendieron.',
        lleva: ['contactos'], colecciones: ['TransferenciasClientes'], consultas: ['Cuánto quedó a favor o debe un cliente'], aMano: ['Imprimir'],
        acciones: [
          accion('transferencia_crear', 'Hacer una cuenta de transferencias', 'Lo que mandó contra lo que se le vendió.', { decir: ['me mandó transferencias', 'cuenta nueva de transferencias', 'cruzar transferencias con boletas'], ir: ['transferencia-nueva'], funcion: 'saldos.crearTransferencia', campos: [texto('cliente', 'Cliente'), lista('transferencias', 'Transferencias', [texto('descripcion', 'Detalle', opcional), monto('monto', 'Monto')], opcional), lista('boletas', 'Boletas', [texto('descripcion', 'Detalle', opcional), monto('monto', 'Monto'), fecha('fecha', 'Fecha', opcional)], opcional)] }),
          accion('transferencia_agregar', 'Agregar a una cuenta guardada', 'Suma una transferencia o una boleta y recalcula.', { decir: ['sumar otra transferencia', 'mandó otra transferencia'], funcion: 'saldos.editarTransferencia', campos: [transf('cuenta', 'Cuenta'), opcion('que', 'Qué es', ['transferencia', 'boleta']), monto('monto', 'Monto'), texto('descripcion', 'Detalle', opcional), fecha('fecha', 'Fecha', opcional)] }),
          accion('transferencia_quitar', 'Quitar una transferencia de una cuenta', 'La saca y recalcula.', { decir: ['sacar una transferencia mal cargada'], funcion: 'saldos.editarTransferencia', irreversible: 'Se borra de la cuenta.', campos: [transf('cuenta', 'Cuenta'), item('transferencia', 'Transferencia', 'cuenta.transferencias', ['descripcion', 'monto'])] }),
          accion('transferencia_quitar_boleta', 'Quitar una boleta de una cuenta', 'La saca y recalcula.', { decir: ['sacar una boleta de las transferencias'], funcion: 'saldos.editarTransferencia', irreversible: 'Se borra de la cuenta.', campos: [transf('cuenta', 'Cuenta'), item('boleta', 'Boleta', 'cuenta.boletas', ['descripcion', 'fecha', 'monto'])] }),
          accion('transferencia_borrar', 'Borrar una cuenta de transferencias', 'La saca entera.', { decir: ['eliminar la cuenta de transferencias'], funcion: 'saldos.eliminarTransferencia', irreversible: 'Se borra la cuenta con todo su detalle.', campos: [transf('cuenta', 'Cuenta')] }),
        ],
      },
      {
        id: 'deudas', nombre: 'Deudas', decir: ['préstamos', 'quién me debe', 'a quién le debo', 'cuentas con personas', 'fiado'], ruta: '/gestion-deudas', que: 'Personas con saldos a cobrar o a pagar y sus movimientos.',
        lleva: [], colecciones: ['deudaPersonas', 'deudaMovimientos'], consultas: ['Saldo a cobrar o a pagar de cada persona', 'Sus últimos movimientos'], aMano: [],
        acciones: [
          accion('deuda_persona_crear', 'Agregar una persona', 'Para empezar a anotarle movimientos.', { decir: ['persona nueva en deudas', 'empezar una cuenta con alguien'], ir: ['deuda-persona'], funcion: 'deudas.agregarPersona', campos: [texto('nombre', 'Nombre')] }),
          accion('deuda_movimiento', 'Anotar una deuda o un pago', 'Suma o resta en la cuenta de una persona.', { decir: ['presté plata', 'me prestaron', 'le debo a alguien', 'me devolvieron', 'pagué una deuda', 'anotar un préstamo'], funcion: 'deudas.agregarMovimiento', herramienta: 'proponer_movimiento_deuda' }),
          accion('deuda_movimiento_borrar', 'Borrar un movimiento', 'Lo saca de la cuenta de la persona.', { decir: ['anoté mal una deuda', 'sacar un movimiento de deuda'], funcion: 'deudas.eliminarMovimiento', irreversible: 'El movimiento se borra y el saldo cambia.', campos: [movimiento('movimiento', 'Movimiento')] }),
          accion('deuda_persona_borrar', 'Borrar una persona', 'Con toda su cuenta.', { decir: ['eliminar a alguien de las deudas'], funcion: 'deudas.eliminarPersona', irreversible: 'Se borra la persona y TODOS sus movimientos. No se recupera.', campos: [persona('persona', 'Persona')] }),
        ],
      },
      {
        id: 'arranque', nombre: 'Saldos iniciales', decir: ['arrancar los saldos de cero', 'limpiar los saldos', 'empezar las cuentas de nuevo', 'saldo inicial'], ruta: '/saldos-iniciales',
        que: 'Empezar las cuentas de clientes y proveedores desde un día, cada uno con lo que se debe de verdad. Lo anterior se guarda y deja de sumar.',
        lleva: ['contactos', 'deudas', 'saldo_proveedores'], colecciones: ['saldos_arranque', 'config'], consultas: [],
        aMano: ['Revisar y corregir la lista de saldos', 'Descargar la copia de los datos', 'Aplicar o anular los saldos iniciales'], acciones: [],
      },
      {
        id: 'cheques', nombre: 'Libro de cheques', decir: ['libro de cheques', 'cheques en cartera', 'valores'], ruta: '/libro-cheques', que: 'Los cheques que entraron y a quién se le dieron.',
        lleva: [], colecciones: ['libroCheques'], consultas: ['Buscar un cheque por librador, banco o número', 'Qué cheques vencen pronto', 'Cuántos quedan sin entregar'], aMano: ['Traer cheques desde un Excel'],
        seBusca: {
          'Traer cheques desde un Excel': { decir: ['importar cheques', 'subir planilla de cheques'], ir: ['cheques-importar'] },
        },
        acciones: [
          accion('cheque_crear', 'Cargar un cheque', 'Librador, banco, número, importe y fechas.', { decir: ['cheque nuevo', 'me dieron un cheque', 'recibí un cheque', 'me pagaron con cheque', 'anotar un cheque'], ir: ['cheque-nuevo'], funcion: 'cheques.agregarCheque', herramienta: 'proponer_cheque' }),
          accion('cheque_varios', 'Cargar varios cheques seguidos', 'Con los mismos datos y números consecutivos.', { decir: ['me dieron muchos cheques', 'tanda de cheques', 'cheques en cuotas', 'carga masiva de cheques'], ir: ['cheques-varios'], funcion: 'cheques.agregarChequesJuntos', campos: [texto('primero', 'Primer número'), numero('cantidad', 'Cantidad', { minimo: 2, maximo: 200 }), monto('importe', 'Importe de cada uno'), texto('librador', 'Librador'), texto('banco', 'Banco', opcional), fecha('fechaEntrada', 'Recibidos', { porDefecto: 'hoy' }), fecha('fechaCheque', 'Fecha del cheque', opcional)] }),
          accion('cheque_corregir', 'Corregir un cheque', 'Solo cambia lo que se diga.', { decir: ['editar un cheque', 'me equivoqué en un cheque'], funcion: 'cheques.editarCheque', algunoDe: ['librador', 'banco', 'nroCheque', 'importe', 'fechaCheque', 'fechaEntrada', 'fechaSalida', 'endosadoA'], campos: [cheque('cheque', 'Cheque'), texto('librador', 'Librador', { ...opcional, antes: 'cheque.librador' }), texto('banco', 'Banco', { ...opcional, antes: 'cheque.banco' }), texto('nroCheque', 'Número', { ...opcional, antes: 'cheque.nroCheque' }), monto('importe', 'Importe', { ...opcional, antes: 'cheque.importe' }), fecha('fechaCheque', 'Fecha del cheque', { ...opcional, antes: 'cheque.fechaCheque' }), fecha('fechaEntrada', 'Recibido', { ...opcional, antes: 'cheque.fechaEntrada' }), fecha('fechaSalida', 'Entregado', { ...opcional, antes: 'cheque.fechaSalida' }), texto('endosadoA', 'Endosado a', { ...opcional, vacio: true, antes: 'cheque.endosadoA' })] }),
          accion('cheque_entregar', 'Anotar que se entregó un cheque', 'A quién se le dio y qué día.', { decir: ['le di un cheque a un proveedor', 'endosar un cheque', 'pagué con un cheque', 'depositar un cheque', 'salida de un cheque'], funcion: 'cheques.editarCheque', campos: [cheque('cheque', 'Cheque'), texto('endosadoA', 'Se le dio a', { antes: 'cheque.endosadoA' }), fecha('fechaSalida', 'Día', { porDefecto: 'hoy', antes: 'cheque.fechaSalida' })] }),
          accion('cheque_borrar', 'Borrar un cheque', 'Lo saca del libro.', { decir: ['eliminar un cheque', 'sacar un cheque del libro'], funcion: 'cheques.eliminarCheque', irreversible: 'El cheque se borra del libro y no se recupera.', campos: [cheque('cheque', 'Cheque')] }),
        ],
      },
      {
        id: 'lista_precios', nombre: 'Lista de precios', decir: ['comparar precios de proveedores', 'quién vende más barato', 'cotizaciones'], ruta: '/lista-precios', que: 'Lo que cotiza cada proveedor, para comparar quién tiene mejor precio.',
        lleva: ['contactos'], colecciones: ['listasPrecios', 'proveedores', 'pronelis'], consultas: ['Quién tiene más barato un corte', 'La última lista de un proveedor'], aMano: ['Imprimir'],
        seBusca: {
          'Quién tiene más barato un corte': { decir: ['comparar precios', 'comparar proveedores', 'mejor precio', 'qué proveedor conviene'], ir: ['precios-comparacion'] },
          'La última lista de un proveedor': { decir: ['a cuánto cotizó un proveedor', 'lista de precios de un proveedor'], ir: ['precios-listas'] },
        },
        acciones: [
          accion('cotizacion_crear', 'Cargar una lista de precios', 'Lo que cotizó un proveedor un día.', { decir: ['el proveedor me pasó precios', 'nueva lista de un proveedor', 'cotización nueva', 'ingresar precios'], ir: ['precios-listas'], funcion: 'listas.crearLista', campos: [provLista('proveedor', 'Proveedor'), texto('paquete', 'Paquete o lista'), fecha('fecha', 'Fecha', { porDefecto: 'hoy' }), lista('productos', 'Productos', [texto('nombre', 'Producto'), monto('precio', 'Precio')], { minimo: 1 }), texto('notas', 'Notas', opcional)] }),
          accion('cotizacion_precio', 'Corregir un precio de una lista', 'Cambia el precio de un producto.', { decir: ['el proveedor cambió el precio', 'cambiar un precio cotizado'], ir: ['precios-listas'], funcion: 'listas.actualizarLista', campos: [listaPrecios('lista', 'Lista'), item('producto', 'Producto', 'lista.productos', ['nombre', 'precio']), monto('precio', 'Precio', { antes: 'producto.precio' })] }),
          accion('cotizacion_borrar', 'Borrar una lista de precios', 'La saca entera.', { decir: ['eliminar una cotización'], ir: ['precios-listas'], funcion: 'listas.eliminarLista', irreversible: 'Se borra la lista con todos sus precios.', campos: [listaPrecios('lista', 'Lista')] }),
          accion('paquete_crear', 'Crear un paquete', 'Un grupo de cortes que se cotizan juntos.', { decir: ['paquete nuevo', 'prónelis', 'geriátrico', 'combo de cortes'], ir: ['precios-pronelis'], funcion: 'listas.crearPronelis', campos: [texto('nombre', 'Nombre'), lista('productos', 'Cortes', [texto('nombre', 'Corte')], { minimo: 1 })] }),
          accion('paquete_cambiar', 'Corregir un paquete', 'El nombre o los cortes. Van todos los cortes como tienen que quedar.', { decir: ['editar los cortes de un paquete'], ir: ['precios-pronelis'], funcion: 'listas.actualizarPronelis', algunoDe: ['nombre', 'productos'], campos: [paquete('paquete', 'Paquete'), texto('nombre', 'Nombre', { ...opcional, antes: 'paquete.nombre' }), lista('productos', 'Cortes', [texto('nombre', 'Corte')], opcional)] }),
          accion('paquete_borrar', 'Borrar un paquete', 'Las listas ya cargadas quedan.', { decir: ['eliminar un combo'], ir: ['precios-pronelis'], funcion: 'listas.eliminarPronelis', irreversible: 'El paquete se borra.', campos: [paquete('paquete', 'Paquete')] }),
          accion('proveedor_lista_crear', 'Agregar un proveedor a las listas', 'Nombre y contacto. Es la lista de esta pantalla, aparte de las fichas.', { decir: ['proveedor nuevo para comparar precios'], ir: ['precios-proveedores'], funcion: 'listas.crearProveedor', campos: [texto('nombre', 'Nombre'), texto('contacto', 'Contacto', opcional)] }),
          accion('proveedor_lista_cambiar', 'Corregir un proveedor de las listas', 'Nombre o contacto.', { decir: ['editar proveedor de las cotizaciones'], ir: ['precios-proveedores'], funcion: 'listas.actualizarProveedor', algunoDe: ['nombre', 'contacto'], campos: [provLista('proveedor', 'Proveedor'), texto('nombre', 'Nombre', { ...opcional, antes: 'proveedor.nombre' }), texto('contacto', 'Contacto', { ...opcional, vacio: true, antes: 'proveedor.contacto' })] }),
          accion('proveedor_lista_borrar', 'Borrar un proveedor de las listas', 'Su ficha de contacto no se toca.', { decir: ['eliminar proveedor de las cotizaciones'], ir: ['precios-proveedores'], funcion: 'listas.eliminarProveedor', irreversible: 'El proveedor se borra de esta pantalla.', campos: [provLista('proveedor', 'Proveedor')] }),
        ],
      },
      {
        id: 'contador', nombre: 'Contador', decir: ['contar billetes', 'contar plata', 'contar la caja', 'etiquetas con montos'], ruta: '/contador', que: 'Contar billetes e imprimir etiquetas con montos. No guarda nada.',
        lleva: [], colecciones: [], consultas: ['Sumar billetes: decís cuántos hay de cada uno y te da el total'], aMano: ['Imprimir las etiquetas'], acciones: [],
      },
      {
        id: 'dolar', nombre: 'Dólar', decir: ['precio del dólar', 'cotización del dólar', 'dólar blue', 'a cuánto está el dólar'], ruta: '/dolar', que: 'La cotización del dólar de hoy.', lleva: [], colecciones: [],
        consultas: ['A cuánto está el dólar'], aMano: [], acciones: [],
      },
    ],
  },
];

// ── Quién puede leer cada colección (lo mismo que reglas/firestore.plantilla) ──
// Lo que no está acá lo ve solo un gerente.
const FACTURA = ['facturar'];
const LEEN = {
  facturacion_facturas: FACTURA, facturacion_notas_credito: FACTURA, facturacion_actividad: FACTURA, facturacion_config: FACTURA, boletas_venta: FACTURA,
  pesadas: ['kilos'], cortes: ['kilos', 'facturar'], stock_real: ['kilos'], stock_conteos: ['kilos'], chofer_ubicaciones: ['chofer', 'reparto'],
  repartos: ['reparto'], pedidos_repartos: ['reparto', 'chofer', 'kilos'], pedidos_recorridos: ['reparto', 'chofer'], pedidos_zonas: ['reparto'], pedidos_grupos: ['reparto'],
  contactos: PERMISOS, pedidos: [...PERMISOS, 'chofer'], listasPrecios: PERMISOS, pedidos_config: PERMISOS,
};

const alguno = (pide, tiene = []) => tiene.includes('gerente') || pide.includes('todos') || pide.some((p) => tiene.includes(p));

export const puedeLeer = (coleccion, permisos) => alguno(LEEN[coleccion] || [], permisos);
export const puedeHacer = (acc, permisos) => alguno(acc?.permiso || [], permisos);
export const puedeVer = (pantalla, permisos) => alguno(pantalla?.permiso || [], permisos);

// ── Para recorrerlo ─────────────────────────────────────────────────────────
export const PANTALLAS = ARBOL.flatMap((s) => s.pantallas.map((p) => ({ ...p, seccion: s.id })));
export const ACCIONES = PANTALLAS.flatMap((p) => p.acciones.map((a) => ({ ...a, pantalla: p.id })));
export const buscarAccion = (id) => ACCIONES.find((a) => a.id === id) || null;
export const buscarPantalla = (id) => PANTALLAS.find((p) => p.id === id || p.ruta === id || p.otras?.includes(id)) || null;
