// Sonido y permiso de notificaciones del navegador.
import { useEffect, useState } from 'react';
import { destrabar, escucharSonido, estadoSonido, silenciar, sonar } from '../../utils/sonidoAvisos';

const TEXTO_SONIDO = { activo: 'Sonido activado', bloqueado: 'Activar sonido', silenciado: 'Sonido apagado' };

const ControlesAvisos = () => {
  const [sonido, setSonido] = useState(estadoSonido);
  const [permiso, setPermiso] = useState(() => (typeof Notification === 'undefined' ? 'sin' : Notification.permission));

  useEffect(() => escucharSonido(() => setSonido(estadoSonido())), []);

  const alternar = async () => {
    if (sonido === 'bloqueado') {
      await destrabar();
      sonar();
    } else {
      await silenciar(sonido === 'activo');
    }
  };

  return (
    <div className="avisos-controles">
      <button type="button" className={sonido === 'activo' ? 'avisos-control' : 'avisos-control avisos-control-falta'} onClick={alternar}>
        {TEXTO_SONIDO[sonido]}
      </button>
      {sonido === 'activo' && <button type="button" className="avisos-control" onClick={sonar}>Probar</button>}
      {permiso === 'default' && (
        <button type="button" className="avisos-control avisos-control-falta" onClick={() => Notification.requestPermission().then(setPermiso)}>
          Activar notificaciones
        </button>
      )}
      {permiso === 'denied' && <span className="avisos-nota">Notificaciones bloqueadas en el navegador</span>}
    </div>
  );
};

export default ControlesAvisos;
