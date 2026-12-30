// Mandar el comprobante de una boleta al chat que el cliente tiene en "Mi cuenta" de la página de La Trinidad.
// De qué cliente es y a quién le llega lo decide el servidor (functions/src/cuentasClientes.js, comprobanteAlChat).
import { useEffect, useState } from 'react';
import { httpsCallable } from 'firebase/functions';
import { functions } from '../../../firebase/config';

const alChat = httpsCallable(functions, 'comprobanteAlChat', { timeout: 30000 });
const mensaje = (e) => (['functions/internal', 'functions/unavailable'].includes(e?.code) || !e?.message ? 'No se pudo conectar. Probá de nuevo.' : e.message);
const cuando = (iso) => new Date(iso).toLocaleString('es-AR', { day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false });

export default function EnviarAlChat({ boletaId }) {
  const [info, setInfo] = useState(null); // { cuentas, enviado, whatsapp }
  const [error, setError] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [listo, setListo] = useState(false);

  useEffect(() => {
    let vigente = true;
    setInfo(null); setError(''); setListo(false);
    alChat({ boletaId, enviar: false })
      .then(({ data }) => { if (vigente) setInfo(data); })
      .catch((e) => { if (vigente) setError(mensaje(e)); });
    return () => { vigente = false; };
  }, [boletaId]);

  const mandar = async () => {
    setEnviando(true); setError('');
    try {
      await alChat({ boletaId, enviar: true, reenviar: !!info.enviado });
      setInfo((i) => ({ ...i, enviado: new Date().toISOString() }));
      setListo(true);
    } catch (e) { setError(mensaje(e)); } finally { setEnviando(false); }
  };

  if (error && !info) return <span className="vc-error" role="alert">{error}</span>;
  if (!info) return <span className="vc-texto">Fijándome si el cliente tiene cuenta…</span>;
  const tieneCuenta = info.cuentas.length > 0;
  const avisar = info.whatsapp && (
    <a className="fz-btn fz-btn--sec" target="_blank" rel="noopener noreferrer"
      href={`https://wa.me/${info.whatsapp.numero}?text=${encodeURIComponent(info.whatsapp.texto)}`}>
      {tieneCuenta ? 'Avisarle por tu WhatsApp' : 'Invitarlo por tu WhatsApp'}
    </a>
  );
  if (!tieneCuenta) {
    return (<>
      <span className="vc-error">Este cliente todavía no tiene cuenta en la página, así que no se le puede mandar al chat.</span>
      {avisar}
    </>);
  }
  return (<>
    <button type="button" className={`fz-btn${info.enviado ? ' fz-btn--sec' : ''}`} disabled={enviando} onClick={mandar}>
      {enviando ? 'Mandando…' : info.enviado ? 'Mandar de nuevo al chat' : 'Mandar al chat del cliente'}
    </button>
    {info.enviado && avisar}
    <span className={info.enviado ? 'vc-ok' : 'vc-texto'} role="status">
      {listo ? 'Listo, ya lo tiene en su chat. Si no abre la página no se entera: podés avisarle.'
        : info.enviado ? `Ya se lo mandaste el ${cuando(info.enviado)}.`
          : `Le llega a: ${info.cuentas.map((c) => `${c.nombre} (${c.local})`).join(', ')}.`}
    </span>
    {error && <span className="vc-error" role="alert">{error}</span>}
  </>);
}
