// "Clientes fijos": lo que contestó cada uno para el próximo reparto, la lista (que sale de las fichas) y el envío.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClientesFijos } from '../../../hooks/useClientesFijos';
import {
  estadoRespuesta, fechaEnvio, nombreDia, proximaFecha, recibe, saludoDe,
} from '../../../utils/clientesFijos';
import { normalizarTelefonoAR, telefonosConNombre } from '../../../utils/whatsapp';
import { IconChat } from '../../gestionSemanal/icons';
import { tarjeta, aviso } from '../estilos';
import { COLORES } from '../colores';
import { Punto, VacioEstado } from '../ui';
import ListaFijos from './ListaFijos';
import EnvioAutomatico from './EnvioAutomatico';

// En este orden se muestran: primero lo que necesita a alguien.
const ESTADOS = {
  revisar: { texto: 'Para revisar', color: '#f59e0b' },
  fallido: { texto: 'No se le pudo escribir', color: '#dc3545' },
  sin: { texto: 'Sin respuesta', color: '#8a939b' },
  sinEnvio: { texto: 'Todavía no se le escribió', color: '#8a939b' },
  pedido: { texto: 'Pidió', color: '#28a745' },
  completo: { texto: 'Está completo', color: '#6A8899' },
};
const ORDEN = Object.keys(ESTADOS);

// Blanco sobre el acero claro no llega a 4.5:1: el elegido va en acero oscuro. 44 px de alto para tocarlo.
const botonReparto = (activo) => ({
  display: 'inline-flex', alignItems: 'center', minHeight: 44, padding: '8px 16px', borderRadius: 999,
  fontSize: '0.88rem', fontWeight: 700, cursor: 'pointer',
  border: '1px solid #3a5060', background: activo ? '#3a5060' : '#fff', color: activo ? '#fff' : '#3a5060',
});

const relojLocal = () => {
  const d = new Date();
  const dos = (n) => String(n).padStart(2, '0');
  return { fecha: `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`, minutos: d.getHours() * 60 + d.getMinutes() };
};

const Titulo = ({ children, ayuda }) => (
  <header style={{ marginBottom: 10 }}>
    <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: COLORES.texto, margin: 0 }}>{children}</h2>
    <p style={{ margin: '2px 0 0', fontSize: '0.88rem', color: '#566069' }}>{ayuda}</p>
  </header>
);

const corta = (fecha) => `${nombreDia(new Date(`${fecha}T12:00:00`).getDay())} ${Number(fecha.slice(8))}`;

const Respuesta = ({ fila }) => {
  const numero = normalizarTelefonoAR(fila.telefono);
  const e = ESTADOS[fila.estado];
  return (
    <article style={{ ...tarjeta, borderLeft: `4px solid ${e.color}` }}>
      <div style={{ display: 'flex', gap: 8, alignItems: 'baseline', flexWrap: 'wrap' }}>
        <strong style={{ color: COLORES.texto, flex: 1, minWidth: 140 }}>{fila.nombre}</strong>
        <span style={{ fontSize: '0.76rem', fontWeight: 700, color: COLORES.aceroOscuro }}>{e.texto}</span>
      </div>
      {(fila.textos || []).map((t) => (
        <div key={t.en} style={{ fontSize: '0.92rem', marginTop: 4, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>“{t.texto}”</div>
      ))}
      <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', marginTop: 2, fontSize: '0.85rem', fontWeight: 600 }}>
        {fila.estado === 'pedido' && <Link to="/hoy" style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}>Ver en la Hoja del día</Link>}
        {fila.estado !== 'completo' && numero && (
          <a
            href={`https://wa.me/${numero.slice(1)}`} target="_blank" rel="noopener noreferrer"
            style={{ display: 'inline-flex', alignItems: 'center', minHeight: 44 }}
          >
            Escribirle por WhatsApp
          </a>
        )}
      </div>
    </article>
  );
};

const FijosTab = ({
  clientes, todos, onAgregar, onGuardarTelefono, onCrear, onCambiar, onEditarFicha, onQuitar,
}) => {
  const reloj = relojLocal();
  const repartos = [2, 5].map((dia) => proximaFecha(dia, reloj)).sort();
  const [elegida, setElegida] = useState(null);
  const fecha = repartos.includes(elegida) ? elegida : repartos[0];
  const { config, enviados, respuestas, error, guardarConfig } = useClientesFijos(fecha);
  const [fallo, setFallo] = useState('');
  const [guardado, setGuardado] = useState(false);

  // Un cliente fijo es una ficha de Proveedores y Clientes que tiene `fijo`: nombre y teléfono salen de la ficha.
  const miembros = useMemo(() => clientes
    .filter((c) => c.fijo)
    .map((c) => ({ ...c.fijo, id: c.id, dias: c.fijo.dias || [], nombre: c.nombre, telefono: c.contacto?.telefono || '', nombreTelefono: telefonosConNombre(c)[0]?.nombre || '', cantidadNumeros: telefonosConNombre(c).length }))
    .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es')), [clientes]);

  const filas = miembros
    .filter((m) => recibe(m, fecha) || respuestas[m.id])
    .map((m) => ({ ...m, textos: respuestas[m.id]?.textos, estado: estadoRespuesta(respuestas[m.id], enviados[m.id]) }))
    .sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado));

  const probar = (promesa) => {
    setFallo('');
    Promise.resolve(promesa)
      .then(() => { setGuardado(true); setTimeout(() => setGuardado(false), 2500); })
      .catch((err) => { console.error(err); setFallo('No se pudo guardar. Probá de nuevo.'); });
  };

  if (!config) return <div style={{ color: '#566069', padding: 12 }}>{error ? `No se pudo cargar: ${error}` : 'Cargando…'}</div>;

  const reparto = config.repartos.find((r) => r.dia === new Date(`${fecha}T12:00:00`).getDay());
  const cantidad = miembros.filter((m) => m.activo !== false).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 28 }}>
      <p style={{ margin: 0, fontSize: '0.92rem', color: '#566069', maxWidth: 640 }}>
        Los clientes fijos reciben un mensaje del bot el día antes de cada reparto para tomarles el pedido.
        Son los mismos clientes de Proveedores y Clientes: acá solo se marca cuáles son fijos.
      </p>

      <section aria-labelledby="fijos-t-respuestas">
        <Titulo ayuda="Lo que contestó cada cliente para el reparto que elijas.">
          <span id="fijos-t-respuestas">Respuestas del reparto</span>
        </Titulo>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }} role="group" aria-label="Reparto">
          {repartos.map((f) => (
            <button key={f} type="button" aria-pressed={f === fecha} style={botonReparto(f === fecha)} onClick={() => setElegida(f)}>
              Reparto del {corta(f)}
            </button>
          ))}
        </div>
        {config.activo ? (
          <div style={{ fontSize: '0.85rem', color: '#566069' }}>El mensaje sale el {corta(fechaEnvio(fecha, reparto))} a las {reparto.hora}.</div>
        ) : (
          <div style={aviso}>El envío automático está apagado: no le llega nada a nadie. Se prende más abajo.</div>
        )}

        {filas.length === 0 ? (
          <VacioEstado icono={<IconChat size={28} />} titulo="Todavía no hay nadie para este reparto" detalle="Agregá clientes en “Mis clientes fijos”, más abajo." />
        ) : (
          <>
            <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap', margin: '10px 0', fontSize: '0.82rem', color: COLORES.aceroOscuro }}>
              {ORDEN.map((clave) => {
                const n = filas.filter((f) => f.estado === clave).length;
                return n > 0 && (
                  <span key={clave} style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Punto color={ESTADOS[clave].color} /><b>{n}</b> {ESTADOS[clave].texto.toLowerCase()}
                  </span>
                );
              })}
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filas.map((f) => <Respuesta key={f.id} fila={f} />)}
            </div>
          </>
        )}
      </section>

      {(fallo || error) && <div role="alert" style={{ color: '#991b1b', fontWeight: 600, fontSize: '0.85rem' }}>{fallo || error}</div>}
      <div role="status" aria-live="polite" style={{ position: 'fixed', bottom: 20, left: '50%', transform: 'translateX(-50%)', zIndex: 1100, pointerEvents: 'none' }}>
        {guardado && (
          <span style={{ display: 'inline-block', background: '#166534', color: '#fff', padding: '10px 18px', borderRadius: 999, fontWeight: 700, fontSize: '0.9rem' }}>
            Guardado ✓
          </span>
        )}
      </div>

      <section aria-labelledby="fijos-t-lista">
        <Titulo ayuda="Los clientes a los que el bot les escribe. Marcá martes, viernes o los dos.">
          <span id="fijos-t-lista">Mis clientes fijos · {miembros.length}</span>
        </Titulo>
        <ListaFijos
          clientes={clientes}
          todos={todos}
          miembros={miembros}
          onAgregar={(id) => onAgregar(id)}
          onGuardarTelefono={onGuardarTelefono}
          onCrear={onCrear}
          onCambiar={(id, cambios) => probar(onCambiar(id, cambios))}
          onEditarFicha={onEditarFicha}
          onQuitar={(id) => probar(onQuitar(id))}
        />
      </section>

      <section aria-labelledby="fijos-t-envio">
        <Titulo ayuda="Cuándo sale el mensaje y qué dice. Está apagado hasta que lo prendas.">
          <span id="fijos-t-envio">Cuándo sale el mensaje · {config.activo ? 'prendido' : 'apagado'}</span>
        </Titulo>
        <EnvioAutomatico config={config} cantidad={cantidad} ejemplo={miembros[0] ? saludoDe(miembros[0], miembros[0].nombre) : 'Jorge'} onGuardar={(c) => probar(guardarConfig(c))} />
      </section>
    </div>
  );
};

export default FijosTab;
