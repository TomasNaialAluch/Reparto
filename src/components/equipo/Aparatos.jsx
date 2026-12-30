import React, { useCallback, useEffect, useRef, useState } from 'react';
import { cerrarAparato, listarAparatos } from '../../acciones/equipo';
import { esteAparato } from '../../acciones/aparato';
import { usuarioVisible } from '../../utils/usuarioEquipo';

// Desde qué aparatos entró cada uno. Se pide recién al abrirla, de a 10. Con `mail`, los de una persona; con `id`, el del mail de aviso.
const fecha = (ms) => new Intl.DateTimeFormat('es-AR', { timeZone: 'America/Argentina/Buenos_Aires', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
const AVISO = { fallo: 'No salió el mail', 'sin-configurar': 'Falta configurar el mail', emulador: 'Prueba: sin mail' };

export default function Aparatos({ mail = '', nombre = '', id = '', verTodos, cerrar }) {
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('');
  const [cursores, setCursores] = useState([null]); // uno por página; el último es la que se ve
  const [datos, setDatos] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [confirmar, setConfirmar] = useState(null);
  const [trabajando, setTrabajando] = useState(false);
  const pedido = useRef(0);
  const cursor = cursores.at(-1);

  const cargar = useCallback(async () => {
    pedido.current += 1;
    const este = pedido.current;
    setError('');
    try {
      const r = await listarAparatos(id ? { id } : { mail, estado, q, cursor });
      if (este === pedido.current) setDatos(r);
    } catch { if (este === pedido.current) setError('No se pudo traer la lista. Probá de nuevo.'); }
  }, [id, mail, estado, q, cursor]);
  useEffect(() => {
    const espera = setTimeout(cargar, q ? 350 : 0);
    return () => clearTimeout(espera);
  }, [cargar, q]);

  const filtrar = (fn) => { fn(); setCursores([null]); setDatos(null); setConfirmar(null); };
  const pasar = (c) => { setCursores(c); setDatos(null); setConfirmar(null); };
  const cerrarSesion = async (a) => {
    setTrabajando(true); setError(''); setAviso('');
    try {
      await cerrarAparato({ id: a.id });
      setConfirmar(null);
      setAviso(`Listo, se cerró la sesión de ${a.nombre || usuarioVisible(a.mail)} en ${a.aparato}.`);
      await cargar();
    } catch { setError('No se pudo cerrar la sesión. Probá de nuevo.'); } finally { setTrabajando(false); }
  };

  return (
    <section className="eq__caja" id="eq-aparatos" aria-label="Aparatos">
      <div className="eq__abrir">
        <div><b>{mail ? `Aparatos de ${nombre || usuarioVisible(mail)}` : id ? 'El aparato del aviso' : 'Aparatos'}</b><div className="eq__sub">La zona sale de la conexión a internet: es aproximada.</div></div>
        <span className="eq__acc">
          {(mail || id) && <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" onClick={verTodos}>Ver todos</button>}
          <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" onClick={cerrar}>Ocultar</button>
        </span>
      </div>
      {!id && (
        <div className="eq__barra">
          <input className="eq__buscar" type="search" placeholder={mail ? 'Buscar por aparato o zona' : 'Buscar por persona, aparato o zona'} aria-label="Buscar aparatos" value={q} onChange={(e) => { const v = e.target.value; filtrar(() => setQ(v)); }} />
          <select aria-label="Sesión" value={estado} onChange={(e) => { const v = e.target.value; filtrar(() => setEstado(v)); }}>
            <option value="">Todos</option><option value="abierto">Con sesión habilitada</option><option value="cerrado">Cerrados</option>
          </select>
        </div>
      )}
      {error && <div className="eq__aviso eq__aviso--mal" role="alert">{error}</div>}
      {aviso && <div className="eq__aviso" role="status">{aviso}</div>}
      {!datos && !error && <div className="eq__sub" style={{ marginTop: 12 }}>Cargando…</div>}
      {datos && !datos.items.length && <div className="eq__sub" style={{ marginTop: 12 }}>{id ? 'Ese aparato ya no está en la lista.' : q || estado ? 'No hay aparatos con ese filtro.' : 'Todavía no entró nadie.'}</div>}
      {datos?.items.map((a) => (
        <div key={a.id} className={`eq__fila${a.estado === 'cerrado' ? ' eq__fila--off' : ''}`}>
          <div>
            <b>{a.aparato}</b>
            <div>{a.nombre || usuarioVisible(a.mail)}{a.nombre && <span className="eq__sub"> · {usuarioVisible(a.mail)}</span>}</div>
            <div className="eq__sub">{a.lugar || 'Zona sin datos'} · {a.app}</div>
            <div className="eq__sub">Primera vez: {fecha(a.desde)} · Último uso: {fecha(a.ultima)}</div>
            {a.id === esteAparato() && <span className="eq__etq">Es este aparato</span>}
            {a.estado === 'cerrado' && <span className="eq__etq eq__etq--rojo">Sesión cerrada</span>}
            {AVISO[a.aviso] && <span className="eq__etq">{AVISO[a.aviso]}</span>}
          </div>
          {a.estado !== 'cerrado' && confirmar !== a.id && (
            <div className="eq__acc"><button type="button" className="eq__btn eq__btn--sec eq__btn--chico" onClick={() => setConfirmar(a.id)}>Cerrar sesión</button></div>
          )}
          {confirmar === a.id && (
            <div className="eq__confirma">
              <div>Se cierra ahí en el momento. {a.mail.endsWith('.invalid') ? 'Si no sabés quién fue, cambiale también la clave: con la clave se puede volver a entrar.' : 'Si no sabés quién fue, cambiá también la clave de esa cuenta: con la clave se puede volver a entrar.'}</div>
              <button type="button" className="eq__btn eq__btn--chico" disabled={trabajando} onClick={() => cerrarSesion(a)}>{trabajando ? 'Cerrando…' : 'Sí, cerrar sesión'}</button>
              <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={trabajando} onClick={() => setConfirmar(null)}>Cancelar</button>
            </div>
          )}
        </div>
      ))}
      {datos && (cursores.length > 1 || datos.siguiente) && (
        <div className="eq__pie">
          <span>Página {cursores.length}</span>
          <span style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={cursores.length === 1} onClick={() => pasar(cursores.slice(0, -1))}>Anterior</button>
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={!datos.siguiente} onClick={() => pasar([...cursores, datos.siguiente])}>Siguiente</button>
          </span>
        </div>
      )}
    </section>
  );
}
