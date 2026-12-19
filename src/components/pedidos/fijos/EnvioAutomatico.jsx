// Cuándo sale el mensaje y qué dice. Se prende y se apaga acá.
import { useRef, useState } from 'react';
import { DIAS } from '../../../utils/whatsapp';
import {
  errorDeMensaje, MENSAJE_BASE, nombreDia, textoMensaje,
} from '../../../utils/clientesFijos';
import { input, aviso } from '../estilos';
import { BotonGhost, BotonPrimario } from '../ui';
import { COLORES } from '../colores';

const GRANDE = { minHeight: 44, padding: '8px 14px', fontSize: '0.85rem' }; // 44 px: se toca con el pulgar
const PRIMARIO = { minHeight: 44, background: '#3a5060' }; // el blanco sobre el acero claro no llega a 4.5:1

const Mensaje = ({ config, ejemplo, onGuardar }) => {
  const [borrador, setBorrador] = useState(null); // null = sin cambios
  const caja = useRef(null);
  const texto = borrador ?? config.mensaje;
  const error = errorDeMensaje(texto);

  // Pone el dato donde está el cursor.
  const insertar = (dato) => {
    const { selectionStart: a, selectionEnd: b } = caja.current;
    setBorrador(texto.slice(0, a) + dato + texto.slice(b));
    caja.current.focus();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxWidth: 520 }}>
      <label htmlFor="fijos-mensaje" style={{ fontSize: '0.88rem', fontWeight: 700, margin: 0 }}>Mensaje</label>
      <textarea
        id="fijos-mensaje" ref={caja} rows={5} style={{ ...input, resize: 'vertical' }} value={texto}
        onChange={(e) => setBorrador(e.target.value)}
      />
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
        <BotonGhost style={GRANDE} onClick={() => insertar('{nombre}')}>+ nombre del cliente</BotonGhost>
        <BotonGhost style={GRANDE} onClick={() => insertar('{dia}')}>+ día del reparto</BotonGhost>
        {texto !== MENSAJE_BASE && <BotonGhost style={GRANDE} onClick={() => setBorrador(MENSAJE_BASE)}>Volver al original</BotonGhost>}
      </div>
      {error && <div role="alert" style={{ color: '#991b1b', fontSize: '0.83rem', fontWeight: 600 }}>{error}</div>}

      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: COLORES.aceroOscuro }}>Así le llega, por ejemplo, a {ejemplo}</div>
      <div style={{ background: '#e7f7df', borderRadius: 12, padding: '8px 12px', fontSize: '0.88rem', whiteSpace: 'pre-wrap' }}>
        {textoMensaje(ejemplo, config.repartos[0].dia, texto)}
      </div>
      <div style={{ fontSize: '0.8rem', color: '#566069' }}>
        WhatsApp tiene que aprobar el texto antes de usarlo. Si lo cambiás después, hay que aprobarlo de nuevo
        y mientras tanto sale el anterior. Con ofertas o precios lo toma como publicidad.
      </div>
      {config.mensajeAprobado && config.mensajeAprobado !== config.mensaje && (
        <div style={aviso}>Este texto todavía no está aprobado. Hoy sale: “{config.mensajeAprobado}”</div>
      )}

      {borrador !== null && borrador !== config.mensaje && (
        <div style={{ display: 'flex', gap: 8 }}>
          <BotonPrimario disabled={!!error} style={error ? { minHeight: 44 } : PRIMARIO} onClick={() => { onGuardar({ mensaje: texto.trim() }); setBorrador(null); }}>
            Guardar mensaje
          </BotonPrimario>
          <BotonGhost style={GRANDE} onClick={() => setBorrador(null)}>Cancelar</BotonGhost>
        </div>
      )}
    </div>
  );
};

const EnvioAutomatico = ({ config, cantidad, ejemplo, onGuardar }) => {
  const [confirmando, setConfirmando] = useState(false);

  const cambiarReparto = (dia, cambios) => onGuardar({
    repartos: config.repartos.map((r) => (r.dia === dia ? { ...r, ...cambios } : r)),
  });

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
      {config.repartos.map((r) => (
        <fieldset key={r.dia} style={{ border: 'none', padding: 0, margin: 0, display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.88rem' }}>
          <legend style={{ float: 'left', width: 'auto', fontSize: '0.88rem', fontWeight: 700, margin: 0, marginRight: 8 }}>
            Para el {nombreDia(r.dia)}, sale el
          </legend>
          <select aria-label={`Día de envío para el ${nombreDia(r.dia)}`} style={{ ...input, minHeight: 44 }} value={r.envioDia} onChange={(e) => cambiarReparto(r.dia, { envioDia: Number(e.target.value) })}>
            {DIAS.filter((d) => d.n !== r.dia).map((d) => <option key={d.n} value={d.n}>{d.largo.toLowerCase()}</option>)}
          </select>
          <span>a las</span>
          <input
            type="time" aria-label={`Hora de envío para el ${nombreDia(r.dia)}`} style={{ ...input, minHeight: 44 }} value={r.hora}
            onChange={(e) => { if (e.target.value) cambiarReparto(r.dia, { hora: e.target.value }); }}
          />
        </fieldset>
      ))}

      <Mensaje config={config} ejemplo={ejemplo} onGuardar={onGuardar} />

      {config.activo ? (
        <BotonGhost onClick={() => onGuardar({ activo: false })} style={{ ...GRANDE, alignSelf: 'flex-start' }}>Apagar el envío automático</BotonGhost>
      ) : confirmando ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.88rem' }}>
          <span>Desde ahora el bot les escribe solo a {cantidad} {cantidad === 1 ? 'cliente' : 'clientes'}. ¿Prender?</span>
          <BotonPrimario style={PRIMARIO} onClick={() => { onGuardar({ activo: true }); setConfirmando(false); }}>Sí, prender</BotonPrimario>
          <BotonGhost style={GRANDE} onClick={() => setConfirmando(false)}>Cancelar</BotonGhost>
        </div>
      ) : (
        <BotonPrimario disabled={cantidad === 0} onClick={() => setConfirmando(true)} style={{ alignSelf: 'flex-start', ...(cantidad === 0 ? { minHeight: 44 } : PRIMARIO) }}>
          Prender el envío automático
        </BotonPrimario>
      )}
    </div>
  );
};

export default EnvioAutomatico;
