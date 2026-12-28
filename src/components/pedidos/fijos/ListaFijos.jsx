// "Mis clientes fijos": se eligen entre los clientes que ya existen en Proveedores y Clientes.
// Un cliente es uno solo en todo el programa: acá no se carga una lista aparte, solo se marca cuáles son fijos.
import { useMemo, useState } from 'react';
import { coincideTelefono, normalizarTelefonoAR, telefonosConNombre, telefonosDe } from '../../../utils/whatsapp';
import { normalizarNombre } from '../../../utils/nombres';
import { nombreDia } from '../../../utils/clientesFijos';
import { input, ETIQUETAS } from '../estilos';
import { BotonGhost, BotonPrimario } from '../ui';
import { COLORES } from '../colores';

const DIAS_REPARTO = [2, 5];
const GRANDE = { minHeight: 44, padding: '8px 14px', fontSize: '0.85rem' }; // 44 px: se toca con el pulgar
const OSCURO = '#3a5060'; // acero oscuro: el blanco sobre el acero claro no llega a 4.5:1
const TEXTO_CHICO = '#566069';
const ERROR = '#991b1b';

const dias = (activo) => ({
  display: 'inline-flex', alignItems: 'center', justifyContent: 'center', minHeight: 44, minWidth: 84,
  padding: '8px 14px', borderRadius: 999, fontSize: '0.85rem', fontWeight: 700, cursor: 'pointer',
  border: `1px solid ${OSCURO}`, background: activo ? OSCURO : '#fff', color: activo ? '#fff' : OSCURO,
});

const telefonoDe = (c) => c.contacto?.telefono || '';

const coincide = (c, texto) => {
  const q = normalizarNombre(texto);
  if (q && [c.nombre, ...(c.alias || []), ...(c.etiquetas || [])].some((n) => normalizarNombre(n).includes(q))) return true;
  return coincideTelefono(c, texto);
};

/** Pide el WhatsApp de un cliente que todavía no lo tiene y lo guarda en su ficha. */
const PedirWhatsApp = ({ cliente, todos, onGuardar, onCancelar }) => {
  const [valor, setValor] = useState('');
  const [error, setError] = useState('');
  const [guardando, setGuardando] = useState(false);

  const guardar = async (e) => {
    e?.preventDefault();
    const numero = normalizarTelefonoAR(valor);
    if (!numero) { setError('Revisá el WhatsApp. Con código de área, por ejemplo 11 4567-8901.'); return; }
    // El bot reconoce al cliente por su número: no puede estar en dos fichas.
    const otro = todos.find((c) => c.id !== cliente.id && telefonosDe(c).some((t) => normalizarTelefonoAR(t) === numero));
    if (otro) { setError(`Ese número ya está en la ficha de "${otro.nombre}".`); return; }
    setGuardando(true);
    setError('');
    try {
      await onGuardar(valor);
    } catch (err) {
      console.error(err);
      setError('No se pudo guardar. Probá de nuevo.');
      setGuardando(false);
    }
  };

  return (
    <form onSubmit={guardar} style={{ display: 'flex', flexDirection: 'column', gap: 8, padding: '8px 0 4px' }}>
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem', fontWeight: 700, color: OSCURO, margin: 0 }}>
        WhatsApp de {cliente.nombre} (obligatorio)
        <input
          type="tel" required aria-required="true" autoFocus value={valor} onChange={(e) => setValor(e.target.value)}
          placeholder="11 4567-8901" style={{ ...input, minHeight: 44, maxWidth: 280 }}
        />
        <span style={{ fontWeight: 500, color: TEXTO_CHICO }}>Se guarda en su ficha de Proveedores y Clientes.</span>
      </label>
      {error && <div role="alert" style={{ color: ERROR, fontSize: '0.85rem', fontWeight: 600 }}>{error}</div>}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <BotonPrimario disabled={guardando} onClick={guardar} style={{ minHeight: 44, ...(guardando ? {} : { background: OSCURO }) }}>
          {guardando ? 'Guardando…' : 'Guardar y agregar'}
        </BotonPrimario>
        <BotonGhost onClick={onCancelar} style={GRANDE}>Cancelar</BotonGhost>
      </div>
    </form>
  );
};

/** Buscador: elige entre los clientes de la ficha general, o abre el mismo formulario "Nuevo". */
const Agregar = ({ clientes, miembros, todos, onAgregar, onGuardarTelefono, onCrear }) => {
  const [texto, setTexto] = useState('');
  const [pidiendo, setPidiendo] = useState(null); // id del cliente al que le falta el WhatsApp
  const [error, setError] = useState('');
  const idsFijos = useMemo(() => new Set(miembros.map((m) => m.id)), [miembros]);
  const resultados = useMemo(() => (texto.trim() ? clientes.filter((c) => coincide(c, texto)).slice(0, 8) : []), [clientes, texto]);

  const agregar = async (id) => {
    setError('');
    try {
      await onAgregar(id);
      setTexto('');
      setPidiendo(null);
    } catch (err) {
      console.error(err);
      setError('No se pudo agregar. Probá de nuevo.');
    }
  };

  return (
    <div style={{ background: COLORES.gris, borderRadius: 12, padding: '12px 14px' }}>
      <label htmlFor="fijos-buscar" style={{ display: 'block', fontSize: '0.88rem', fontWeight: 700, color: OSCURO, margin: '0 0 6px' }}>
        Agregar un cliente a la lista
      </label>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
        <input
          id="fijos-buscar" type="search" value={texto} onChange={(e) => { setTexto(e.target.value); setPidiendo(null); }}
          placeholder="Buscar por nombre, alias o teléfono" autoComplete="off"
          style={{ ...input, minHeight: 44, flex: '1 1 240px' }}
        />
        <BotonGhost onClick={() => onCrear(texto.trim())} style={GRANDE}>+ Crear cliente nuevo</BotonGhost>
      </div>

      {texto.trim() && (
        <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }} aria-label="Clientes encontrados">
          {resultados.length === 0 && (
            <li style={{ padding: '8px 0', fontSize: '0.88rem', color: TEXTO_CHICO }}>
              No hay ningún cliente que se llame así. Si es nuevo, tocá “Crear cliente nuevo”.
            </li>
          )}
          {resultados.map((c) => {
            const tiene = !!normalizarTelefonoAR(telefonoDe(c));
            return (
              <li key={c.id} style={{ borderTop: `1px solid ${COLORES.divisor}`, padding: '6px 0' }}>
                <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                  <div style={{ flex: '1 1 160px', minWidth: 0 }}>
                    <div style={{ fontWeight: 700, color: COLORES.texto }}>{c.nombre}</div>
                    <div style={{ fontSize: '0.82rem', color: tiene ? TEXTO_CHICO : ERROR }}>
                      {tiene ? telefonosConNombre(c).map((t) => (t.nombre ? `${t.numero} (${t.nombre})` : t.numero)).join(' · ') : 'No tiene WhatsApp cargado'}
                    </div>
                  </div>
                  {idsFijos.has(c.id) ? (
                    <span style={{ ...ETIQUETAS.neutra, fontSize: '0.8rem', padding: '6px 12px' }}>Ya está en la lista</span>
                  ) : (
                    <BotonGhost
                      onClick={() => (tiene ? agregar(c.id) : setPidiendo(pidiendo === c.id ? null : c.id))}
                      style={GRANDE} color={OSCURO} borde={OSCURO}
                    >
                      {tiene ? 'Agregar a la lista' : 'Agregar y cargar WhatsApp'}
                    </BotonGhost>
                  )}
                </div>
                {pidiendo === c.id && (
                  <PedirWhatsApp
                    cliente={c} todos={todos} onCancelar={() => setPidiendo(null)}
                    onGuardar={async (numero) => { await onGuardarTelefono(c.id, numero); await agregar(c.id); }}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
      {error && <div role="alert" style={{ color: ERROR, fontSize: '0.85rem', fontWeight: 600, marginTop: 8 }}>{error}</div>}
    </div>
  );
};

const Saludo = ({ miembro, onGuardar, onCerrar }) => {
  const [valor, setValor] = useState(miembro.saludo || '');
  return (
    <form
      onSubmit={(e) => { e.preventDefault(); onGuardar(valor.trim()); onCerrar(); }}
      style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'flex-end', padding: '8px 0 2px' }}
    >
      <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: '0.85rem', fontWeight: 700, color: OSCURO, margin: 0 }}>
        Nombre para el saludo (opcional)
        <input
          autoFocus value={valor} onChange={(e) => setValor(e.target.value)} placeholder="Ej.: Jorge"
          style={{ ...input, minHeight: 44, width: 240 }}
        />
        <span style={{ fontWeight: 500, color: TEXTO_CHICO }}>
          Sale como “Hola {valor.trim() || miembro.nombre}”. Vacío: usa el nombre del cliente.
        </span>
      </label>
      <BotonPrimario onClick={() => { onGuardar(valor.trim()); onCerrar(); }} style={{ minHeight: 44, background: OSCURO }}>Guardar</BotonPrimario>
      <BotonGhost onClick={onCerrar} style={GRANDE}>Cancelar</BotonGhost>
    </form>
  );
};

const Fila = ({ miembro, onCambiar, onEditarFicha, onQuitar }) => {
  const [saludando, setSaludando] = useState(false);
  const [confirma, setConfirma] = useState(false);
  const pausado = miembro.activo === false;
  const numero = normalizarTelefonoAR(miembro.telefono);

  const alternar = (dia) => {
    const lista = miembro.dias.includes(dia) ? miembro.dias.filter((d) => d !== dia) : [...miembro.dias, dia];
    if (lista.length > 0) onCambiar(miembro.id, { dias: lista }); // sin ningún día, mejor pausarlo o sacarlo
  };

  return (
    <li style={{ borderBottom: `1px solid ${COLORES.divisor}`, padding: '10px 0' }}>
      <div className="pedidos-fila" style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
        <div style={{ flex: '1 1 200px', minWidth: 0, opacity: pausado ? 0.7 : 1 }}>
          <div style={{ fontWeight: 700, color: COLORES.texto }}>
            {miembro.nombre}
            {pausado && <span style={{ ...ETIQUETAS.neutra, marginLeft: 8 }}>{miembro.baja ? 'pidió no recibir' : 'en pausa'}</span>}
          </div>
          <div style={{ fontSize: '0.82rem', color: numero ? TEXTO_CHICO : ERROR }}>
            {numero ? `${miembro.telefono}${miembro.nombreTelefono ? ` (${miembro.nombreTelefono})` : ''}` : 'Falta un WhatsApp válido: completalo en “Editar ficha”'}
            {miembro.saludo && ` · lo saluda como ${miembro.saludo}`}
          </div>
        </div>
        <div style={{ display: 'flex', gap: 6 }} role="group" aria-label={`Repartos de ${miembro.nombre}`}>
          {DIAS_REPARTO.map((dia) => (
            <button key={dia} type="button" aria-pressed={miembro.dias.includes(dia)} style={dias(miembro.dias.includes(dia))} onClick={() => alternar(dia)}>
              {nombreDia(dia)}
            </button>
          ))}
        </div>
      </div>
      {miembro.cantidadNumeros > 1 && (
        <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', minHeight: 44, marginTop: 6, fontSize: '0.88rem', color: COLORES.texto }}>
          <input
            type="checkbox" checked={miembro.todosLosNumeros === true} style={{ width: 22, height: 22, marginTop: 2, flexShrink: 0 }}
            onChange={(e) => onCambiar(miembro.id, { todosLosNumeros: e.target.checked })}
          />
          <span>
            Escribir a todos sus números ({miembro.cantidadNumeros})
            <span style={{ display: 'block', fontSize: '0.8rem', color: TEXTO_CHICO }}>
              {miembro.todosLosNumeros === true
                ? 'Le llega un mensaje a cada número, y cada mensaje se paga. Los pedidos de cualquiera de sus números entran a este mismo cliente.'
                : 'Hoy el mensaje sale solo al número principal.'}
            </span>
          </span>
        </label>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
        <BotonGhost onClick={() => onEditarFicha(miembro.id)} style={GRANDE}>Editar ficha</BotonGhost>
        <BotonGhost onClick={() => setSaludando((v) => !v)} style={GRANDE}>Cambiar saludo</BotonGhost>
        <BotonGhost onClick={() => onCambiar(miembro.id, { activo: pausado, baja: false })} style={GRANDE}>
          {pausado ? 'Volver a escribirle' : 'Pausar (no recibe mensajes)'}
        </BotonGhost>
        {confirma ? (
          <span style={{ display: 'inline-flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', fontSize: '0.85rem' }}>
            ¿Sacar a {miembro.nombre} de la lista? Su ficha no se borra.
            <BotonGhost onClick={() => onQuitar(miembro.id)} color="#8b1c26" borde="#dc3545" style={GRANDE}>Sí, sacar</BotonGhost>
            <BotonGhost onClick={() => setConfirma(false)} style={GRANDE}>No</BotonGhost>
          </span>
        ) : (
          <BotonGhost onClick={() => setConfirma(true)} style={GRANDE}>Sacar de la lista</BotonGhost>
        )}
      </div>
      {saludando && (
        <Saludo miembro={miembro} onGuardar={(saludo) => onCambiar(miembro.id, { saludo })} onCerrar={() => setSaludando(false)} />
      )}
    </li>
  );
};

const ListaFijos = ({
  clientes, miembros, todos, onAgregar, onGuardarTelefono, onCrear, onCambiar, onEditarFicha, onQuitar,
}) => (
  <div>
    <Agregar
      clientes={clientes} miembros={miembros} todos={todos}
      onAgregar={onAgregar} onGuardarTelefono={onGuardarTelefono} onCrear={onCrear}
    />
    {miembros.length === 0 ? (
      <p style={{ margin: '12px 0 0', color: TEXTO_CHICO, fontSize: '0.9rem' }}>
        Todavía no hay clientes fijos. Buscá arriba un cliente que ya tengas cargado, o creá uno nuevo.
      </p>
    ) : (
      <ul style={{ listStyle: 'none', margin: '8px 0 0', padding: 0 }}>
        {miembros.map((m) => (
          <Fila key={m.id} miembro={m} onCambiar={onCambiar} onEditarFicha={onEditarFicha} onQuitar={onQuitar} />
        ))}
      </ul>
    )}
  </div>
);

export default ListaFijos;
