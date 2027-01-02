import React, { useRef } from 'react';
import { ejecutarAccion } from '../../acciones/ejecutores';
import { buscarAccion } from '../../utils/arbolApp';
import { direccionEquipo } from '../../utils/direccionEquipo';
import FormPersona from '../equipo/FormPersona';
import { desdeDatos, haciaDatos, nombreTrabajo } from '../equipo/persona';
import { Dato, Fila, Tarjeta } from './cajas';
import { ErrorAccion, Final } from './piezasTarjeta';
import { abierta } from './vistaArbol';

// Crear una persona del equipo o cambiarle la clave desde el chat. El asistente completa lo que se le dijo y la clave se escribe
// en la tarjeta: va derecho al servidor. No se guarda en `accion`, porque la charla queda en el aparato y se le manda a la IA.
const TarjetaPersona = ({ accion, alCambiar }) => {
  const { estado = 'pendiente', datos } = accion;
  const nueva = accion.accion === 'equipo_crear';
  const enCurso = useRef(false);

  const guardar = async (f, clave) => {
    if (enCurso.current) return;
    enCurso.current = true;
    const limpios = nueva ? haciaDatos(f) : datos;
    alCambiar(accion.id, { estado: 'trabajando', error: null });
    try {
      await ejecutarAccion(accion.accion, limpios, { clave });
      alCambiar(accion.id, { estado: 'ejecutada', datos: limpios, resumen: `${buscarAccion(accion.accion).nombre}: ${nueva ? limpios.nombre : datos.persona.nombre}` });
    } catch (e) {
      console.error(e);
      alCambiar(accion.id, { estado: 'error', error: e.message || 'Probá de nuevo.' });
    } finally { enCurso.current = false; }
  };

  return (
    <Tarjeta tipo={nueva ? 'Persona nueva' : 'Cambiar la clave'} resumen={nueva ? datos.nombre || 'Completá los datos' : datos.persona.nombre} estado={estado}>
      <ErrorAccion estado={estado} error={accion.error} />
      {abierta(estado) && (
        <FormPersona
          modo={nueva ? 'nueva' : 'clave'} inicial={nueva ? desdeDatos(datos) : undefined} trabajando={estado === 'trabajando'}
          textoGuardar={nueva ? 'Crear' : 'Cambiar la clave'} alGuardar={guardar} alCancelar={() => alCambiar(accion.id, { estado: 'cancelada' })}
        />
      )}
      {estado === 'ejecutada' && nueva && (
        <Fila>
          <Dato etiqueta="Usuario" ancho>{datos.usuario}</Dato>
          <Dato etiqueta="Puede" ancho>{datos.permisos.map(nombreTrabajo).join(', ')}</Dato>
          <Dato etiqueta="Entra desde el celular en" ancho>{direccionEquipo().replace(/^https?:\/\//, '')}</Dato>
        </Fila>
      )}
      {!abierta(estado) && <Final texto={estado !== 'ejecutada' ? 'Cancelado' : nueva ? '✔ Listo. Pasale el usuario y la clave en mano' : '✔ Clave cambiada. Tiene que entrar de nuevo con la nueva'} />}
    </Tarjeta>
  );
};
export default TarjetaPersona;
