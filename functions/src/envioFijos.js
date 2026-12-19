// El envío a los clientes fijos: a quién le toca y que salga una sola vez. Sin Firebase ni Meta, para probarlo.
import { ahoraAR } from './cerebro.js';
import {
  configVigente, enviosQueTocan, MENSAJE_BASE, nombreDia, PLANTILLA, recibe, saludoDe, variablesDe,
} from './compartido/clientesFijos.js';
import { normalizarTelefonoAR, telefonosConNombre } from './compartido/whatsapp.js';

/**
 * deps: { config(), numeroId(), miembros(), contactos(), reservar(id, datos) → false si ya estaba,
 *         enviar({ numeroId, para, nombre, idioma, variables }), resultado(id, estado, telefono), ahora }
 * Devuelve { enviados, fallidos }.
 */
export const enviarPendientes = async (deps) => {
  const cuenta = { enviados: 0, fallidos: 0 };
  const config = configVigente(await deps.config());
  const tocan = enviosQueTocan(config, ahoraAR(deps.ahora || new Date()));
  if (tocan.length === 0) return cuenta;
  const numeroId = await deps.numeroId();
  if (!numeroId) return cuenta;

  const [miembros, contactos] = await Promise.all([deps.miembros(), deps.contactos()]);
  const porId = Object.fromEntries(contactos.map((c) => [c.id, c]));

  for (const { reparto, fechaReparto } of tocan) {
    for (const miembro of miembros.filter((m) => recibe(m, fechaReparto))) {
      const clienteId = miembro.clienteId || miembro.id;
      const contacto = porId[clienteId];
      // Un mensaje por número, como si fueran dos personas, solo si en la ficha se marcó "todos sus números".
      // Si no, solo el principal. El del principal conserva el id de siempre.
      const vistos = new Set();
      const numeros = telefonosConNombre(contacto)
        .map((t, i) => ({ ...t, normal: normalizarTelefonoAR(t.numero), principal: i === 0 }))
        .filter((t) => t.normal && !vistos.has(t.normal) && vistos.add(t.normal))
        .filter((t, i) => i === 0 || miembro.todosLosNumeros === true);
      for (const t of numeros) {
        const para = t.normal.slice(1); // Meta lo quiere sin el "+"
        const id = t.principal ? `${fechaReparto}_${clienteId}` : `${fechaReparto}_${clienteId}_${para}`;
        // Se reserva antes de mandar: si la función corre dos veces, no le llega repetido.
        if (!(await deps.reservar(id, { clienteId, cliente: contacto.nombre, fechaReparto, telefono: para }))) continue;
        // El número que tiene su propio nombre ("Jorge") saluda con ese; el principal, con el saludo de la ficha.
        const nombre = t.principal ? saludoDe(miembro, contacto.nombre) : (t.nombre || saludoDe(miembro, contacto.nombre));
        try {
          await deps.enviar({
            numeroId, para, nombre: config.plantilla, idioma: PLANTILLA.idioma,
            variables: variablesDe(config.mensajeAprobado || MENSAJE_BASE, { nombre, dia: nombreDia(reparto.dia) }),
          });
          await deps.resultado(id, 'enviado', para);
          cuenta.enviados += 1;
        } catch {
          await deps.resultado(id, 'fallido', para);
          cuenta.fallidos += 1;
        }
      }
    }
  }
  return cuenta;
};
