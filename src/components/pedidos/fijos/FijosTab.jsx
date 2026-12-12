// "Clientes fijos": arriba, lo que contestó cada uno para el próximo reparto; abajo, la lista y el envío.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useClientesFijos } from '../../../hooks/useClientesFijos';
import {
  estadoRespuesta, fechaEnvio, nombreDia, proximaFecha, recibe, saludoDe,
} from '../../../utils/clientesFijos';
import { normalizarTelefonoAR } from '../../../utils/whatsapp';
import { IconChat } from '../../gestionSemanal/icons';
import { chip, tarjeta, aviso } from '../estilos';
import { COLORES } from '../colores';
import { Eyebrow, Punto, VacioEstado } from '../ui';
import ListaFijos from './ListaFijos';
import EnvioAutomatico from './EnvioAutomatico';

// En este orden se muestran: primero lo que necesita a alguien.
const ESTADOS = {
  revisar: { texto: 'Para revisar', color: '#f59e0b' },
  fallido: { texto: 'No se le pudo escribir', color: '#dc3545' },
  sin: { texto: 'Sin respuesta', color: '#adb5bd' },
  pedido: { texto: 'Pidió', color: '#28a745' },
  completo: { texto: 'Está completo', color: '#6A8899' },
};
const ORDEN = Object.keys(ESTADOS);

const relojLocal = () => {
  const d = new Date();
  const dos = (n) => String(n).padStart(2, '0');
  return { fecha: `${d.getFullYear()}-${dos(d.getMonth() + 1)}-${dos(d.getDate())}`, minutos: d.getHours() * 60 + d.getMinutes() };
};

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
      <div style={{ display: 'flex', gap: 14, marginTop: 6, fontSize: '0.8rem', fontWeight: 600 }}>
        {fila.estado === 'pedido' && <Link to="/hoy">Ver en la Hoja del día</Link>}
        {fila.estado !== 'completo' && numero && (
          <a href={`https://wa.me/${numero.slice(1)}`} target="_blank" rel="noopener noreferrer">Escribirle</a>
        )}
      </div>
    </article>
  );
};

const FijosTab = ({ contactos, programacion, onAgregar, onGuardarTelefono }) => {
  const reloj = relojLocal();
  const repartos = [2, 5].map((dia) => proximaFecha(dia, reloj)).sort();
  const [elegida, setElegida] = useState(null);
  const fecha = repartos.includes(elegida) ? elegida : repartos[0];
  const { config, enviados, respuestas, error, guardarConfig } = useClientesFijos(fecha);
  const [fallo, setFallo] = useState('');

  const miembros = useMemo(() => {
    const porId = Object.fromEntries(contactos.map((c) => [c.id, c]));
    return programacion.programaciones
      .map((p) => ({ ...p, dias: p.dias || [], nombre: porId[p.id]?.nombre || p.cliente, telefono: porId[p.id]?.contacto?.telefono || '' }))
      .filter((m) => porId[m.id])
      .sort((a, b) => String(a.nombre).localeCompare(String(b.nombre), 'es'));
  }, [contactos, programacion.programaciones]);

  const filas = miembros
    .filter((m) => recibe(m, fecha) || respuestas[m.id])
    .map((m) => ({ ...m, textos: respuestas[m.id]?.textos, estado: estadoRespuesta(respuestas[m.id], enviados[m.id]) }))
    .sort((a, b) => ORDEN.indexOf(a.estado) - ORDEN.indexOf(b.estado));

  const probar = (promesa) => {
    setFallo('');
    Promise.resolve(promesa).catch((err) => { console.error(err); setFallo('No se pudo guardar. Probá de nuevo.'); });
  };

  if (!config) return <div style={{ color: COLORES.muted, padding: 12 }}>{error ? `No se pudo cargar: ${error}` : 'Cargando…'}</div>;

  const reparto = config.repartos.find((r) => r.dia === new Date(`${fecha}T12:00:00`).getDay());
  const cantidad = miembros.filter((m) => m.activo !== false).length;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <section>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 8 }} role="group" aria-label="Reparto">
          {repartos.map((f) => (
            <button key={f} type="button" aria-pressed={f === fecha} style={chip(f === fecha)} onClick={() => setElegida(f)}>
              Reparto del {corta(f)}
            </button>
          ))}
        </div>
        {config.activo ? (
          <div style={{ fontSize: '0.82rem', color: COLORES.muted }}>El mensaje sale el {corta(fechaEnvio(fecha, reparto))} a las {reparto.hora}.</div>
        ) : (
          <div style={aviso}>El envío automático está apagado: no le llega nada a nadie. Se prende más abajo.</div>
        )}

        {filas.length === 0 ? (
          <VacioEstado icono={<IconChat size={28} />} titulo="Todavía no hay nadie para este reparto" detalle="Agregá clientes a la lista de abajo." />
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

      <section>
        <Eyebrow style={{ marginBottom: 8 }}>La lista · {miembros.length} {miembros.length === 1 ? 'cliente' : 'clientes'}</Eyebrow>
        <ListaFijos
          contactos={contactos}
          miembros={miembros}
          onAgregar={onAgregar}
          onCambiar={(id, cambios) => probar(programacion.guardar(id, cambios))}
          onTelefono={(id, telefono) => probar(onGuardarTelefono(id, telefono))}
          onQuitar={(id) => probar(programacion.quitar(id))}
        />
      </section>

      <section>
        <Eyebrow style={{ marginBottom: 8 }}>Envío automático · {config.activo ? 'prendido' : 'apagado'}</Eyebrow>
        <EnvioAutomatico config={config} cantidad={cantidad} ejemplo={miembros[0] ? saludoDe(miembros[0], miembros[0].nombre) : 'Jorge'} onGuardar={(c) => probar(guardarConfig(c))} />
      </section>
    </div>
  );
};

export default FijosTab;
