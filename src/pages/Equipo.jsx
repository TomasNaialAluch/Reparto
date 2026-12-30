import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { collection, getDocs } from 'firebase/firestore';
import { db } from '../firebase/config';
import { actualizarPersona as actualizar, crearPersona as crear } from '../acciones/equipo';
import { PERMISOS } from '../utils/permisosRutas';
import Aparatos from '../components/equipo/Aparatos';
import { usuarioVisible } from '../utils/usuarioEquipo';
import BotonBuscador from '../components/buscador/BotonBuscador';
import './Equipo.css';

// Pantalla del gerente: crear personas del equipo (sin Google), cambiar su clave, permisos, horario y bloquearlas.
// Todo pasa por funciones del servidor que revisan que quien pide sea gerente.

const POR_PAGINA = 10;
const NOMBRE_PERMISO = { gerente: 'Gerente (todo)', facturar: 'Facturar', kilos: 'Cargar kilos', reparto: 'Reparto y cobros', chofer: 'Chofer (entregas y ubicación)' };
const DIAS = ['Dom', 'Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb'];
const aHora = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
// Link para pasarle al equipo. Configurable: VITE_URL_EQUIPO (por ahora el de Firebase; después uno propio tipo equipo.…).
export const URL_EQUIPO = import.meta.env.VITE_URL_EQUIPO || (typeof window !== 'undefined' ? window.location.origin : '');
const VACIO = { usuario: '', nombre: '', clave: '', permisos: ['kilos'], conHorario: false, desde: '08:00', hasta: '20:00', dias: [1, 2, 3, 4, 5, 6] };

const mensaje = (e) => e?.message?.replace(/^.*?:\s*/, '') || 'No se pudo.';

export default function Equipo() {
  const [personas, setPersonas] = useState(null);
  const [error, setError] = useState('');
  const [aviso, setAviso] = useState('');
  const [q, setQ] = useState('');
  const [estado, setEstado] = useState('todos');
  const [pagina, setPagina] = useState(0);
  const [form, setForm] = useState(null); // null = cerrado; { mail? } = editando
  const [trabajando, setTrabajando] = useState(false);

  // El mail de aviso trae ?aparato=…: abre la lista en ese aparato, y nada más. Cerrar la sesión se confirma acá.
  const [aparatos, setAparatos] = useState(() => { const id = new URLSearchParams(window.location.search).get('aparato'); return id ? { id } : null; });
  const verAparatos = (filtro) => { setAparatos(filtro); requestAnimationFrame(() => document.getElementById('eq-aparatos')?.scrollIntoView({ block: 'start' })); };

  const cargar = useCallback(async () => {
    try {
      const snap = await getDocs(collection(db, 'equipo'));
      setPersonas(snap.docs.map((d) => ({ mail: d.id, ...d.data() })).sort((a, b) => (a.nombre || '').localeCompare(b.nombre || '')));
    } catch (e) { setError('No se pudo leer el equipo. ' + mensaje(e)); }
  }, []);
  useEffect(() => { cargar(); }, [cargar]);

  const filtradas = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (personas || []).filter((p) => (estado === 'todos' || (estado === 'activos') === (p.activo !== false))
      && (!t || `${p.nombre} ${p.mail}`.toLowerCase().includes(t)));
  }, [personas, q, estado]);
  const paginas = Math.max(1, Math.ceil(filtradas.length / POR_PAGINA));
  const pag = Math.min(pagina, paginas - 1);
  const visibles = filtradas.slice(pag * POR_PAGINA, (pag + 1) * POR_PAGINA);

  const ejecutar = async (fn, ok) => {
    setTrabajando(true); setError(''); setAviso('');
    try { await fn(); setAviso(ok); setForm(null); await cargar(); }
    catch (e) { setError(mensaje(e)); }
    finally { setTrabajando(false); }
  };
  const horarioDe = (f) => (f.conHorario ? { desde: f.desde, hasta: f.hasta, dias: f.dias } : null);

  const guardar = () => {
    const f = form;
    if (f.mail) {
      return ejecutar(() => actualizar({ mail: f.mail, nombre: f.nombre, permisos: f.permisos, horario: horarioDe(f), ...(f.clave ? { clave: f.clave } : {}) }), 'Cambios guardados.');
    }
    return ejecutar(() => crear({ usuario: f.usuario, nombre: f.nombre, clave: f.clave, permisos: f.permisos, horario: horarioDe(f) }), 'Persona creada. Pasale el usuario y la clave en mano.');
  };
  const alternar = (arr, v) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const editar = (p) => setForm({ mail: p.mail, nombre: p.nombre || '', clave: '', permisos: p.permisos || [],
    conHorario: !!p.horario, desde: p.horario ? aHora(p.horario.desdeMin) : '08:00', hasta: p.horario ? aHora(p.horario.hastaMin) : '20:00', dias: p.horario?.dias || [1, 2, 3, 4, 5, 6] });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  return (
    <div className="eq"><div className="eq__in">
      <div className="eq__cab"><div className="eq__sup">Solo gerentes</div><div className="eq__tit">Equipo y accesos</div><BotonBuscador className="buscador-en-cab" /></div>

      <div className="eq__caja">
        <div className="eq__sub">Link para que el equipo entre desde el celular:</div>
        <div className="eq__link"><b>{URL_EQUIPO}</b></div>
        <div className="eq__sub">Cada persona entra con su usuario y su clave. Los permisos y el horario los controla el servidor.</div>
      </div>

      {aparatos
        ? <Aparatos key={aparatos.mail || aparatos.id || 'todos'} {...aparatos} verTodos={() => setAparatos({})} cerrar={() => setAparatos(null)} />
        : (
          <div className="eq__caja eq__abrir" id="eq-aparatos">
            <div><b>Aparatos</b><div className="eq__sub">Desde qué compu o celular entró cada uno. La primera vez que alguien entra desde uno nuevo, les llega un mail a los gerentes.</div></div>
            <button type="button" data-ir="aparatos" className="eq__btn eq__btn--sec" onClick={() => setAparatos({})}>Ver aparatos</button>
          </div>
        )}

      {error && <div className="eq__aviso eq__aviso--mal" role="alert">{error}</div>}
      {aviso && <div className="eq__aviso" role="status">{aviso}</div>}

      <div className="eq__barra">
        <input className="eq__buscar" type="search" placeholder="Buscar por nombre o usuario" aria-label="Buscar" value={q} onChange={(e) => { setQ(e.target.value); setPagina(0); }} />
        <select aria-label="Estado" value={estado} onChange={(e) => { setEstado(e.target.value); setPagina(0); }}>
          <option value="todos">Todos</option><option value="activos">Activos</option><option value="bloqueados">Bloqueados</option>
        </select>
        <button type="button" data-ir="persona-nueva" className="eq__btn eq__btn--principal" onClick={() => setForm({ ...VACIO })}>Agregar persona</button>
      </div>

      {form && (
        <div className="eq__caja">
          <div className="eq__sup" style={{ color: '#4f6b7c' }}>{form.mail ? `Editar: ${form.mail}` : 'Persona nueva'}</div>
          <div className="eq__form" style={{ marginTop: 8 }}>
            {!form.mail && <label>Usuario<input value={form.usuario} onChange={(e) => set('usuario', e.target.value)} placeholder="juan (o un mail)" autoComplete="off" /></label>}
            <label>Nombre<input value={form.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Juan Pérez" /></label>
            <label>{form.mail ? 'Clave nueva (dejar vacío para no cambiarla)' : 'Clave (mínimo 8)'}<input type="text" value={form.clave} onChange={(e) => set('clave', e.target.value)} autoComplete="new-password" /></label>
          </div>
          <div className="eq__form" style={{ marginTop: 10 }}>
            <label>Permisos
              <span className="eq__checks">{PERMISOS.map((p) => (
                <span key={p}><input type="checkbox" style={{ width: 'auto', display: 'inline' }} checked={form.permisos.includes(p)} onChange={() => set('permisos', alternar(form.permisos, p))} /> {NOMBRE_PERMISO[p]}</span>
              ))}</span>
            </label>
            <label>Horario
              <span className="eq__checks"><span><input type="checkbox" style={{ width: 'auto', display: 'inline' }} checked={form.conHorario} onChange={(e) => set('conHorario', e.target.checked)} /> Solo en horario laboral</span></span>
              {form.conHorario && (<>
                <span className="eq__checks"><input type="time" style={{ width: 'auto' }} value={form.desde} onChange={(e) => set('desde', e.target.value)} /> a <input type="time" style={{ width: 'auto' }} value={form.hasta} onChange={(e) => set('hasta', e.target.value)} /></span>
                <span className="eq__checks">{DIAS.map((d, i) => (
                  <span key={d}><input type="checkbox" style={{ width: 'auto', display: 'inline' }} checked={form.dias.includes(i)} onChange={() => set('dias', alternar(form.dias, i))} /> {d}</span>
                ))}</span>
              </>)}
            </label>
          </div>
          <div className="eq__barra">
            <button type="button" className="eq__btn" disabled={trabajando} onClick={guardar}>{trabajando ? 'Guardando…' : 'Guardar'}</button>
            <button type="button" className="eq__btn eq__btn--sec" onClick={() => setForm(null)}>Cancelar</button>
          </div>
        </div>
      )}

      {personas === null && !error && <div className="eq__sub" style={{ marginTop: 12 }}>Cargando…</div>}
      {personas && !filtradas.length && <div className="eq__aviso">No hay personas con ese filtro. Con "Agregar persona" creás la primera.</div>}
      {visibles.map((p) => (
        <div key={p.mail} className={`eq__fila${p.activo === false ? ' eq__fila--off' : ''}`}>
          <div>
            <b>{p.nombre || p.mail}</b>
            <div className="eq__sub">{usuarioVisible(p.mail)}</div>
            <div>
              {(p.permisos || []).map((x) => <span key={x} className="eq__etq">{NOMBRE_PERMISO[x] || x}</span>)}
              {p.horario && <span className="eq__etq">{aHora(p.horario.desdeMin)}–{aHora(p.horario.hastaMin)} · {p.horario.dias.map((d) => DIAS[d]).join(' ')}</span>}
              {p.activo === false && <span className="eq__etq eq__etq--rojo">Bloqueada</span>}
            </div>
          </div>
          <div className="eq__acc">
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" onClick={() => editar(p)}>Editar</button>
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" onClick={() => verAparatos({ mail: p.mail, nombre: p.nombre })}>Aparatos</button>
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={trabajando}
              onClick={() => ejecutar(() => actualizar({ mail: p.mail, activo: p.activo === false }), p.activo === false ? 'Cuenta activada.' : 'Cuenta bloqueada y sesiones cerradas.')}>
              {p.activo === false ? 'Activar' : 'Bloquear'}
            </button>
          </div>
        </div>
      ))}

      {filtradas.length > POR_PAGINA && (
        <div className="eq__pie">
          <span>{filtradas.length} personas · página {pag + 1} de {paginas}</span>
          <span style={{ display: 'flex', gap: 6 }}>
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={pag === 0} onClick={() => setPagina(pag - 1)}>Anterior</button>
            <button type="button" className="eq__btn eq__btn--sec eq__btn--chico" disabled={pag >= paginas - 1} onClick={() => setPagina(pag + 1)}>Siguiente</button>
          </span>
        </div>
      )}
    </div></div>
  );
}
