// Cuándo sale el mensaje y qué dice. Se prende y se apaga acá.
import { useState } from 'react';
import { DIAS } from '../../../utils/whatsapp';
import { nombreDia, textoMensaje } from '../../../utils/clientesFijos';
import { input } from '../estilos';
import { BotonGhost, BotonPrimario } from '../ui';
import { COLORES } from '../colores';

const EnvioAutomatico = ({ config, cantidad, onGuardar }) => {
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
          <select aria-label={`Día de envío para el ${nombreDia(r.dia)}`} style={input} value={r.envioDia} onChange={(e) => cambiarReparto(r.dia, { envioDia: Number(e.target.value) })}>
            {DIAS.filter((d) => d.n !== r.dia).map((d) => <option key={d.n} value={d.n}>{d.largo.toLowerCase()}</option>)}
          </select>
          <span>a las</span>
          <input
            type="time" aria-label={`Hora de envío para el ${nombreDia(r.dia)}`} style={input} value={r.hora}
            onChange={(e) => { if (e.target.value) cambiarReparto(r.dia, { hora: e.target.value }); }}
          />
        </fieldset>
      ))}

      <div>
        <div style={{ fontSize: '0.8rem', fontWeight: 700, color: COLORES.aceroOscuro, marginBottom: 4 }}>Así le llega a cada uno</div>
        <div style={{ background: '#e7f7df', borderRadius: 12, padding: '8px 12px', maxWidth: 420, fontSize: '0.88rem' }}>
          {textoMensaje('Comisaría 44', config.repartos[0].dia)}
        </div>
        <div style={{ fontSize: '0.76rem', color: COLORES.muted, marginTop: 4 }}>
          El texto lo aprueba WhatsApp antes de poder usarlo, por eso no se edita acá.
        </div>
      </div>

      {config.activo ? (
        <BotonGhost onClick={() => onGuardar({ activo: false })} style={{ alignSelf: 'flex-start' }}>Apagar el envío automático</BotonGhost>
      ) : confirmando ? (
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', fontSize: '0.88rem' }}>
          <span>Desde ahora el bot les escribe solo a {cantidad} {cantidad === 1 ? 'cliente' : 'clientes'}. ¿Prender?</span>
          <BotonPrimario onClick={() => { onGuardar({ activo: true }); setConfirmando(false); }}>Sí, prender</BotonPrimario>
          <BotonGhost onClick={() => setConfirmando(false)}>Cancelar</BotonGhost>
        </div>
      ) : (
        <BotonPrimario disabled={cantidad === 0} onClick={() => setConfirmando(true)} style={{ alignSelf: 'flex-start' }}>
          Prender el envío automático
        </BotonPrimario>
      )}
    </div>
  );
};

export default EnvioAutomatico;
