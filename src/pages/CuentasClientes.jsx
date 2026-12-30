import React, { useCallback, useEffect, useState } from 'react';
import { actualizarCuenta as actualizar, ajustesDeCuentas as ajustes, listarCuentas as listar, sugerirFichas as sugerencias } from '../acciones/cuentasClientes';
import BotonBuscador from '../components/buscador/BotonBuscador';
import './Equipo.css';

// Pantalla del gerente: cuentas que los clientes se crearon en la página de La Trinidad.
// Una cuenta nueva ve solo su chat hasta que un gerente la vincula a la ficha de un cliente (acá).
// Las listas se piden de a páginas al servidor, con buscador y filtro de estado.

const ESTADOS = { pendiente: 'Sin vincular', vinculada: 'Vinculada', bloqueada: 'Bloqueada' };
const mensaje = (e) => e?.message?.replace(/^.*?:\s*/, '') || 'No se pudo.';

export default function CuentasClientes() {
  const [items, setItems] = useState(null);
  const [siguiente, setSiguiente] = useState(null);
  const [q, setQ] = useState('');
  const [buscar, setBuscar] = useState('');
  const [estado, setEstado] = useState('pendiente');
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [cargando, setCargando] = useState(false);
  const [abierta, setAbierta] = useState(null); // { uid, sugeridos, busqueda }
  const [trabajando, setTrabajando] = useState(false);
  const [validarMail, setValidarMail] = useState(null); // null: todavía no se sabe
  useEffect(() => { ajustes({}).then(({ data }) => setValidarMail(data.validarMail), () => {}); }, []);
  const cambiarValidar = async (valor) => {
    setTrabajando(true); setError(''); setAviso('');
    try { const { data } = await ajustes({ validarMail: valor }); setValidarMail(data.validarMail); setAviso(data.validarMail ? 'Listo: a las cuentas sin vincular se les pide confirmar el mail.' : 'Listo: se puede crear la cuenta sin confirmar el mail.'); }
    catch (e) { setError(mensaje(e)); }
    finally { setTrabajando(false); }
  };

  // Espera un instante a que termine de escribir antes de pedirle al servidor.
  useEffect(() => { const t = setTimeout(() => setBuscar(q.trim()), 350); return () => clearTimeout(t); }, [q]);

  const cargar = useCallback(async ({ mas = false, cursor = null } = {}) => {
    setCargando(true); setError('');
    try {
      const { data } = await listar({ estado: estado === 'todas' ? null : estado, buscar, cursor, limite: 10 });
      setItems((prev) => (mas ? [...(prev || []), ...data.items] : data.items));
      setSiguiente(data.siguiente);
    } catch (e) { setError('No se pudieron leer las cuentas. ' + mensaje(e)); }
    finally { setCargando(false); }
  }, [estado, buscar]);
  useEffect(() => { setItems(null); cargar(); }, [cargar]);

  const abrir = async (c) => {
    setAbierta({ uid: c.uid, sugeridos: null, busqueda: '' });
    try { const { data } = await sugerencias({ uid: c.uid }); setAbierta((a) => a && { ...a, sugeridos: data.sugeridos }); }
    catch (e) { setError(mensaje(e)); }
  };
  const buscarFicha = async (uid, texto) => {
    setAbierta((a) => a && { ...a, busqueda: texto });
    if (texto.trim().length < 2) return;
    try { const { data } = await sugerencias({ uid, buscar: texto }); setAbierta((a) => a && a.busqueda === texto && { ...a, sugeridos: data.sugeridos }); }
    catch (e) { setError(mensaje(e)); }
  };
  const ejecutar = async (cuerpo, ok) => {
    setTrabajando(true); setError(''); setAviso('');
    try { await actualizar(cuerpo); setAviso(ok); setAbierta(null); await cargar(); }
    catch (e) { setError(mensaje(e)); }
    finally { setTrabajando(false); }
  };

  return (
    <div className="eq"><div className="eq__in">
      <div className="eq__cab"><div className="eq__sup">Solo gerentes</div><div className="eq__tit">Cuentas de clientes</div><BotonBuscador className="buscador-en-cab" /></div>
      <div className="eq__caja">
        <div className="eq__sub">Cuando un cliente se registra en la página, queda "sin vincular": ve su chat pero ningún dato. Al vincularlo a su ficha, ve sus pedidos y comprobantes (y solo los suyos). Confirmá antes por teléfono que es quien dice ser.</div>
        {validarMail !== null && (
          <label style={{ display: 'flex', gap: 10, alignItems: 'flex-start', marginTop: 12 }}>
            <input type="checkbox" style={{ width: 20, height: 20, marginTop: 2 }} checked={validarMail} disabled={trabajando} onChange={(e) => cambiarValidar(e.target.checked)} />
            <span><b>Pedir que confirmen el mail al crear la cuenta</b><span className="eq__sub" style={{ display: 'block' }}>Apagado, entran directo. Prendido, primero tocan un enlace que les llega al mail. A quien entra con Google no se le pide.</span></span>
          </label>
        )}
      </div>

      {error && <div className="eq__aviso eq__aviso--mal" role="alert">{error}</div>}
      {aviso && <div className="eq__aviso" role="status">{aviso}</div>}

      <div className="eq__barra">
        <input className="eq__buscar" type="search" placeholder="Buscar por nombre, local, mail o teléfono" aria-label="Buscar" value={q} onChange={(e) => setQ(e.target.value)} />
        <select aria-label="Estado" value={estado} onChange={(e) => setEstado(e.target.value)}>
          <option value="pendiente">Sin vincular</option><option value="vinculada">Vinculadas</option>
          <option value="bloqueada">Bloqueadas</option><option value="todas">Todas</option>
        </select>
      </div>

      {items === null && !error && <div className="eq__sub" style={{ marginTop: 12 }}>Cargando…</div>}
      {items && !items.length && <div className="eq__aviso">No hay cuentas con ese filtro.</div>}
      {(items || []).map((c) => (
        <div key={c.uid} className={`eq__fila${c.estado === 'bloqueada' ? ' eq__fila--off' : ''}`} style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'flex-start' }}>
            <div>
              <b>{c.local}</b> <span className="eq__sub">· {c.nombre}</span>
              <div className="eq__sub">{c.direccion} · {c.telefono}</div>
              <div className="eq__sub">{c.email}</div>
              <div>
                <span className={`eq__etq${c.estado === 'bloqueada' ? ' eq__etq--rojo' : ''}`}>{ESTADOS[c.estado]}</span>
                {c.cliente && <span className="eq__etq">Ficha: {c.cliente}</span>}
                {!c.emailVerificado && <span className="eq__etq eq__etq--rojo">Mail sin confirmar</span>}
              </div>
            </div>
            <div className="eq__acc">
              {c.estado !== 'bloqueada' && <button type="button" className="eq__btn eq__btn--chico" onClick={() => (abierta?.uid === c.uid ? setAbierta(null) : abrir(c))}>{c.estado === 'vinculada' ? 'Cambiar ficha' : 'Vincular'}</button>}
              {c.estado === 'vinculada' && <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={trabajando} onClick={() => ejecutar({ uid: c.uid, accion: 'desvincular' }, 'Cuenta desvinculada: ya no ve datos.')}>Desvincular</button>}
              <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={trabajando}
                onClick={() => ejecutar({ uid: c.uid, accion: c.estado === 'bloqueada' ? 'desbloquear' : 'bloquear' }, c.estado === 'bloqueada' ? 'Cuenta desbloqueada.' : 'Cuenta bloqueada y sesión cerrada.')}>
                {c.estado === 'bloqueada' ? 'Desbloquear' : 'Bloquear'}
              </button>
            </div>
          </div>
          {abierta?.uid === c.uid && (
            <div className="eq__caja" style={{ marginTop: 8 }}>
              {!c.emailVerificado && <div className="eq__aviso eq__aviso--mal" style={{ marginTop: 0, marginBottom: 10 }}>No confirmó su mail: podría ser otra persona. Antes de vincular, llamá al teléfono que ya tenés en la ficha (no al que puso acá) y preguntale si creó la cuenta con {c.email}.</div>}
              <div className="eq__sup" style={{ color: '#4f6b7c' }}>¿Qué ficha de cliente es?</div>
              <input type="search" style={{ width: '100%', marginTop: 6 }} placeholder="Buscar otra ficha por nombre" aria-label="Buscar ficha" value={abierta.busqueda} onChange={(e) => buscarFicha(c.uid, e.target.value)} />
              {abierta.sugeridos === null && <div className="eq__sub" style={{ marginTop: 8 }}>Buscando…</div>}
              {abierta.sugeridos && !abierta.sugeridos.length && <div className="eq__sub" style={{ marginTop: 8 }}>No hay fichas parecidas. Probá buscando por nombre.</div>}
              {(abierta.sugeridos || []).map((f) => (
                <div key={f.id} className="eq__fila" style={{ marginTop: 6 }}>
                  <div><b>{f.nombre}</b> {f.mismoTel && <span className="eq__etq">Mismo teléfono</span>}<div className="eq__sub">{f.direccion}</div></div>
                  <div className="eq__acc"><button type="button" className="eq__btn eq__btn--principal eq__btn--chico" disabled={trabajando} onClick={() => ejecutar({ uid: c.uid, accion: 'vincular', clienteId: f.id, comprobado: true }, `Vinculada a ${f.nombre}.`)}>{c.emailVerificado ? 'Vincular acá' : 'Ya lo llamé: vincular'}</button></div>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}

      {siguiente && <div className="eq__pie"><span>Hay más cuentas</span><button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={cargando} onClick={() => cargar({ mas: true, cursor: siguiente })}>{cargando ? 'Cargando…' : 'Ver más'}</button></div>}
    </div></div>
  );
}
