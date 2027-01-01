// Pedidos para armar: bloques por nombre en columnas, como el cuaderno.
// Cada renglón se tacha con un toque; cuando están todos tachados el pedido pasa a "armado".
import { faltaRevisar } from '../../utils/ventasOperario';
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { confirmarPedido } from '../../acciones/pedidos';
import { porConfirmar } from '../../utils/avisos';
import { normalizarNombre } from '../../utils/nombres';
import { ORIGENES_CHAT, TIPOS_WEB, leerPedidoWeb } from '../../utils/pedidosWeb';
import { normalizarTelefonoAR } from '../../utils/whatsapp';
import { IconPlus, IconTrash } from '../gestionSemanal/icons';
import { filtrarPorTexto, paginar } from '../../utils/paginar';
import { Buscador, Paginador } from '../pedidos/ListaControles';

const chipBase = {
  display: 'inline-flex', alignItems: 'center', gap: 6, padding: '8px 14px', borderRadius: 4,
  fontSize: '0.88rem', fontWeight: 700, border: '1px solid #0f2336',
  background: '#0f2336', color: '#fff', cursor: 'pointer',
};

// Botones secundarios: fondo blanco y letra azul noche
const chipSec = { ...chipBase, background: '#fff', color: '#0f2336' };

const ESTADOS = {
  pendiente: { texto: 'falta armar', fondo: '#fef3c7', color: '#92400e' },
  armado: { texto: 'armado', fondo: '#f6ecd6', color: '#664d03' },
  entregado: { texto: 'entregado', fondo: '#e5e7eb', color: '#4b5563' },
  // El cliente lo descartó en el chat antes de pasar a una persona: hay que contactarlo.
  descartado: { texto: 'lo canceló', fondo: '#fee2e2', color: '#b91c1c' },
  presupuesto: { texto: 'presupuesto', fondo: '#dbeafe', color: '#1e40af' },
};

/** Cuadradito de kg a la derecha del renglón: se anota a medida que se arma, para facturar después. */
const KgRenglon = ({ valor, disabled, onGuardar }) => {
  const [texto, setTexto] = useState(valor || '');
  const [editando, setEditando] = useState(false);
  const mostrado = editando ? texto : (valor || '');

  const guardar = () => {
    setEditando(false);
    if (texto.trim() === (valor || '')) return;
    Promise.resolve(onGuardar(texto)).catch((err) => { console.error(err); setTexto(valor || ''); });
  };

  return (
    <input
      type="text"
      inputMode="decimal"
      aria-label="Kg"
      title="Kg"
      placeholder="kg"
      disabled={disabled}
      value={mostrado}
      autoComplete="off"
      onFocus={() => { setTexto(valor || ''); setEditando(true); }}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={guardar}
      onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); e.currentTarget.blur(); } }}
      style={{
        width: 54, flexShrink: 0, textAlign: 'right', padding: '2px 6px', borderRadius: 6, fontSize: '0.85rem',
        border: '1px solid var(--color-primary-border)', background: disabled ? 'transparent' : '#fff', outline: 'none',
      }}
    />
  );
};

/** Suma los kg anotados ("3,5" o "3.5"); ignora lo que no sea número. */
const sumarKg = (renglones) => renglones.reduce((acc, r) => {
  const n = parseFloat(String(r.kg || '').replace(',', '.'));
  return Number.isFinite(n) ? acc + n : acc;
}, 0);

const Bloque = ({ pedido, acciones, puedeAnotar, esGerente }) => {
  const [texto, setTexto] = useState('');
  const [confirmaBorrar, setConfirmaBorrar] = useState(false);
  const [renglonABorrar, setRenglonABorrar] = useState(null);
  const renglones = pedido.renglones || [];
  const hechos = renglones.filter((r) => r.hecha).length;
  const descartado = pedido.etiqueta === 'descartado';
  const presupuesto = ORIGENES_CHAT.includes(pedido.origen) && leerPedidoWeb(pedido).tipo === 'presupuesto';
  const marca = descartado ? 'descartado' : presupuesto && pedido.estado !== 'entregado' ? 'presupuesto' : pedido.estado;
  const estado = ESTADOS[marca] || ESTADOS.pendiente;
  const entregado = pedido.estado === 'entregado';
  const fijo = entregado || !puedeAnotar; // solo se mira
  const delBot = ORIGENES_CHAT.includes(pedido.origen);
  const leido = delBot ? leerPedidoWeb(pedido) : null;
  const armado = pedido.estado === 'armado';
  const totalKg = sumarKg(renglones);

  const agregar = async () => {
    if (!texto.trim()) return;
    const t = texto;
    setTexto('');
    try {
      await acciones.agregarRenglon(pedido.id, t);
    } catch (err) {
      console.error(err);
      setTexto(t);
    }
  };

  return (
    <div
      className={armado ? 'hoy-cuadro hoy-cuadro--armado' : 'hoy-cuadro'}
      style={{
        background: '#fff', border: '1px solid var(--color-primary-border)', borderRadius: 4,
        padding: '10px 12px', opacity: entregado ? 0.6 : 1,
        borderLeft: `4px solid ${descartado ? '#dc2626' : pedido.estado === 'armado' ? '#b7892b' : 'var(--color-primary-border)'}`,
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
        <div style={{ flex: 1, fontWeight: 800, color: '#333', minWidth: 0, wordBreak: 'break-word' }}>
          {leido ? leido.nombre : pedido.cliente}
          {delBot && <span className="hoy-bot" title={pedido.origen === 'whatsapp' ? 'Entró por WhatsApp' : 'Entró por la web'}>bot</span>}
          {faltaRevisar(pedido) && <span className="hoy-bot" title="La cargó el operario. Se revisa al pasarla a boleta o desde la app de gerentes.">falta revisar</span>}
          {leido?.telefono && <div style={{ fontWeight: 500, fontSize: '0.74rem', color: '#6c757d' }}>{leido.telefono}</div>}
        </div>
        <span style={{ fontSize: '0.68rem', fontWeight: 700, borderRadius: 3, padding: '1px 8px', background: estado.fondo, color: estado.color }}>
          {estado.texto}
        </span>
      </div>
      {renglones.length > 0 && (
        <div style={{ fontSize: '0.72rem', color: '#9ca3af', marginTop: 2 }}>{hechos}/{renglones.length} armados
          {totalKg > 0 && <strong style={{ marginLeft: 8, color: '#3a5060' }}>{totalKg.toLocaleString('es-AR', { maximumFractionDigits: 2 })} kg</strong>}
        </div>
      )}

      <div style={{ marginTop: 6 }}>
        {renglones.map((r) => (renglonABorrar === r.id ? (
          <div
            key={r.id}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '5px 6px', borderRadius: 4,
              background: '#fef2f2', borderBottom: '1px solid var(--color-primary-soft)', flexWrap: 'wrap',
            }}
          >
            <span style={{ flex: '1 1 100%', fontSize: '0.8rem', color: '#7f1d1d', wordBreak: 'break-word' }}>
              ¿Borrar «{r.texto}»?
            </span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await acciones.quitarRenglon(pedido.id, r.id);
                } catch (err) {
                  console.error(err);
                } finally {
                  setRenglonABorrar(null);
                }
              }}
              style={{ border: 'none', background: '#dc2626', color: '#fff', borderRadius: 3, padding: '1px 10px', fontSize: '0.74rem', fontWeight: 700 }}
            >
              Borrar
            </button>
            <button
              type="button"
              onClick={() => setRenglonABorrar(null)}
              style={{ border: '1px solid var(--color-primary-border)', background: '#fff', color: '#3a5060', borderRadius: 3, padding: '1px 10px', fontSize: '0.74rem', fontWeight: 600 }}
            >
              Cancelar
            </button>
          </div>
        ) : (
          <div
            key={r.id}
            style={{ display: 'flex', alignItems: 'center', gap: 6, borderBottom: '1px solid var(--color-primary-soft)' }}
          >
            <button
              type="button"
              disabled={!puedeAnotar}
              onClick={() => !entregado && acciones.alternarRenglon(pedido.id, r.id)}
              title={r.hecha ? 'Destachar' : 'Tachar'}
              style={{
                flex: 1, textAlign: 'left', border: 'none', background: 'none', padding: '5px 0', fontSize: '0.92rem',
                color: r.hecha ? '#b91c1c' : '#333', textDecoration: r.hecha ? 'line-through' : 'none',
                textDecorationThickness: r.hecha ? '2px' : undefined, opacity: r.hecha ? 0.7 : 1,
                cursor: fijo ? 'default' : 'pointer', wordBreak: 'break-word',
              }}
            >
              {r.texto}
            </button>
            {(!fijo || r.kg) && (
              <KgRenglon
                valor={r.kg}
                disabled={fijo}
                onGuardar={(kg) => acciones.fijarKgRenglon(pedido.id, r.id, kg)}
              />
            )}
            {!fijo && (
              <button
                type="button"
                aria-label="Quitar renglón"
                title="Borrar"
                onClick={() => setRenglonABorrar(r.id)}
                style={{ border: 'none', background: 'none', color: '#9ca3af', padding: 3, lineHeight: 1 }}
                onMouseEnter={(e) => { e.currentTarget.style.color = '#dc2626'; }}
                onMouseLeave={(e) => { e.currentTarget.style.color = '#9ca3af'; }}
              >
                <IconTrash size={12} />
              </button>
            )}
          </div>
        )))}
      </div>

      {!fijo && (
        <input
          type="text"
          value={texto}
          placeholder="Sumar corte y Enter"
          aria-label="Sumar un corte (ej. 12 b pata)"
          autoComplete="off"
          onChange={(e) => setTexto(e.target.value)}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); agregar(); } }}
          style={{
            width: '100%', marginTop: 8, padding: '5px 9px', borderRadius: 4, fontSize: '0.88rem',
            border: '1px dashed var(--color-primary-border)', outline: 'none', background: 'transparent',
          }}
        />
      )}

      {puedeAnotar && <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 8, gap: 6, flexWrap: 'wrap' }}>
        {!esGerente ? <span /> : confirmaBorrar ? (
          <span style={{ fontSize: '0.78rem', color: '#6c757d' }}>
            ¿Borrar el pedido?{' '}
            <button type="button" onClick={() => acciones.eliminarPedido(pedido.id)} style={{ border: 'none', background: 'none', fontWeight: 700, color: '#b91c1c' }}>
              Sí
            </button>
            {' · '}
            <button type="button" onClick={() => setConfirmaBorrar(false)} style={{ border: 'none', background: 'none', color: '#6c757d' }}>
              no
            </button>
          </span>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmaBorrar(true)}
            aria-label="Borrar el pedido"
            title="Borrar el pedido"
            style={{ border: 'none', background: 'none', color: '#9ca3af', padding: 4, lineHeight: 1 }}
          >
            <IconTrash size={14} />
          </button>
        )}
        {pedido.estado === 'pendiente' && renglones.length > 0 && (
          <button type="button" style={{ ...chipSec, padding: '2px 12px' }} onClick={() => acciones.armarTodo(pedido.id, true)}>
            ✕ Armado
          </button>
        )}
        {armado && (
          <button type="button" style={{ ...chipSec, padding: '2px 12px' }} onClick={() => acciones.armarTodo(pedido.id, false)}>
            Destachar
          </button>
        )}
        {pedido.estado === 'armado' && (
          <button type="button" style={{ ...chipBase, padding: '2px 12px' }} onClick={() => acciones.marcarEntregado(pedido.id, true)}>
            Marcar entregado
          </button>
        )}
        {entregado && (
          <button type="button" style={{ ...chipSec, padding: '2px 12px' }} onClick={() => acciones.marcarEntregado(pedido.id, false)}>
            Reabrir
          </button>
        )}
      </div>}
    </div>
  );
};

/** Un pedido del bot sin chequear: primero se habla con la persona. */
const PorConfirmar = ({ pedido, acciones, puedeAnotar, esGerente }) => {
  const [confirmaBorrar, setConfirmaBorrar] = useState(false);
  const { tipo, motivo, renglones, nombre, telefono } = leerPedidoWeb(pedido);
  const numero = normalizarTelefonoAR(telefono);

  return (
    <div className="hoy-confirmar__fila">
      <div style={{ flex: '1 1 220px', minWidth: 0, fontSize: '0.86rem' }}>
        <strong>{nombre}</strong>
        {telefono && <span style={{ color: '#6c757d' }}> · {telefono}</span>}
        {tipo !== 'pedido' && <span style={{ color: '#92400e' }}> · {motivo || TIPOS_WEB[tipo].texto}</span>}
        <div style={{ color: '#333', wordBreak: 'break-word' }}>{renglones.map((r) => r.texto).join(' · ')}</div>
      </div>
      {confirmaBorrar ? (
        <>
          <span style={{ fontSize: '0.8rem' }}>¿Borrar el pedido?</span>
          <button type="button" className="hoy-mini hoy-mini--rojo" onClick={() => acciones.eliminarPedido(pedido.id)}>Borrar</button>
          <button type="button" className="hoy-mini" onClick={() => setConfirmaBorrar(false)}>No</button>
        </>
      ) : (
        <>
          {numero && <a className="hoy-mini" href={`tel:${numero}`}>Llamar</a>}
          {numero && <a className="hoy-mini" href={`https://wa.me/${numero.slice(1)}`} target="_blank" rel="noopener noreferrer">Escribirle</a>}
          {puedeAnotar && <button type="button" className="hoy-mini hoy-mini--si" onClick={() => confirmarPedido(pedido.id).catch(console.error)}>Confirmar</button>}
          {tipo === 'pedido'
            ? esGerente && <button type="button" className="hoy-mini" onClick={() => setConfirmaBorrar(true)}>No va</button>
            : puedeAnotar && <button type="button" className="hoy-mini" onClick={() => acciones.marcarEntregado(pedido.id, true)}>Ya lo atendí</button>}
        </>
      )}
    </div>
  );
};

const POR_PAGINA = 30;

// Una lista que se dibuja de a páginas: con cientos de pedidos en el día, no se traba.
const ListaPaginada = ({ items, render, singular = 'pedido', plural = 'pedidos' }) => {
  const [pagina, setPagina] = useState(1);
  const pag = paginar(items, pagina, POR_PAGINA);
  return (
    <>
      {pag.items.map(render)}
      {pag.paginas > 1 && (
        <div style={{ gridColumn: '1 / -1' }}><Paginador datos={pag} onPagina={setPagina} singular={singular} plural={plural} /></div>
      )}
    </>
  );
};

const textoDePedido = (p) => `${p.cliente || ''} ${(p.renglones || []).map((r) => (typeof r === 'string' ? r : r?.texto || '')).join(' ')}`;

// puedeAnotar: tilda, pesa y corrige (kilos). esGerente: además crea y borra pedidos. Es lo mismo que dejan las reglas de la base.
const PedidosBloque = ({ datos, clientes, buscarExacto, puedeAnotar = true, esGerente = true }) => {
  const permisos = { puedeAnotar, esGerente };
  const { pedidos, loading, error, crearPedido } = datos;
  const [mostrarForm, setMostrarForm] = useState(false);
  const [nombre, setNombre] = useState('');
  const [errorForm, setErrorForm] = useState('');
  const [verEntregados, setVerEntregados] = useState(false);

  const [busquedaPedidos, setBusquedaPedidos] = useState('');
  const encontrados = filtrarPorTexto(pedidos, busquedaPedidos, textoDePedido);
  const activos = encontrados.filter((p) => p.estado !== 'entregado');
  const entregados = encontrados.filter((p) => p.estado === 'entregado');
  const sinConfirmar = activos.filter(porConfirmar);
  const cuadros = activos.filter((p) => !porConfirmar(p));
  const faltan = cuadros.filter((p) => p.estado === 'pendiente').length;

  const consulta = normalizarNombre(nombre);
  const sugeridos = useMemo(() => {
    if (!consulta) return [];
    return clientes.filter((c) => normalizarNombre(c.nombre).includes(consulta)).slice(0, 6);
  }, [consulta, clientes]);

  const crear = async (nombrePedido, clienteId = null) => {
    const limpio = String(nombrePedido || '').trim();
    if (!limpio) return;
    try {
      const contacto = clienteId ? null : buscarExacto(limpio);
      await crearPedido({ cliente: limpio, clienteId: clienteId || contacto?.id || null });
      setNombre('');
      setMostrarForm(false);
      setErrorForm('');
    } catch (err) {
      console.error(err);
      setErrorForm('No se pudo crear el pedido');
    }
  };

  return (
    <section className="hoy-zona">
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
        <div style={{ fontWeight: 700, color: '#3a5060', flex: 1 }}>
          Pedidos
          {cuadros.length > 0 && (
            <span style={{ marginLeft: 8, fontSize: '0.75rem', fontWeight: 600, color: '#6c757d' }}>
              {faltan > 0 ? `${faltan} por armar` : 'todo armado'}
            </span>
          )}
        </div>
        {esGerente && !mostrarForm && (
          <button type="button" style={chipBase} onClick={() => setMostrarForm(true)}>
            <IconPlus size={13} /> Nuevo pedido
          </button>
        )}
      </div>

      {mostrarForm && (
        <div style={{ background: 'var(--color-primary-soft)', borderRadius: 4, padding: 12, marginBottom: 12 }}>
          <input
            autoFocus
            type="text"
            className="form-control"
            placeholder="Nombre (cliente, zona…) y Enter"
            value={nombre}
            onChange={(e) => { setNombre(e.target.value); setErrorForm(''); }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') { e.preventDefault(); crear(nombre); }
              if (e.key === 'Escape') { setMostrarForm(false); setNombre(''); }
            }}
          />
          {sugeridos.length > 0 && (
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {sugeridos.map((c) => (
                <button key={c.id} type="button" style={{ ...chipSec }} onClick={() => crear(c.nombre, c.id)}>
                  {c.nombre}
                </button>
              ))}
            </div>
          )}
          {errorForm && <div style={{ color: '#b45309', fontSize: '0.82rem', marginTop: 6 }}>{errorForm}</div>}
          <div style={{ marginTop: 8 }}>
            <button type="button" style={{ ...chipSec }} onClick={() => { setMostrarForm(false); setNombre(''); }}>
              Cancelar
            </button>
          </div>
        </div>
      )}

      {error && <div className="alert alert-warning">No se pudieron cargar los pedidos: {error}</div>}

      {sinConfirmar.length > 0 && (
        <div className="hoy-confirmar">
          <div className="hoy-confirmar__titulo">
            <span>Del bot, por confirmar ({sinConfirmar.length})</span>
            {esGerente && <Link className="hoy-mini" to="/pedidos?pestana=entrantes">Ir a Pedidos ›</Link>}
          </div>
          <ListaPaginada items={sinConfirmar} render={(p) => <PorConfirmar key={p.id} pedido={p} acciones={datos} {...permisos} />} />
        </div>
      )}

      {pedidos.length > 12 && (
        <div style={{ margin: '8px 0', maxWidth: 360 }}>
          <Buscador valor={busquedaPedidos} onCambiar={setBusquedaPedidos} placeholder="Buscar cliente o producto" />
        </div>
      )}

      {loading ? (
        <div style={{ color: '#9ca3af', padding: '8px 0' }}>Cargando…</div>
      ) : activos.length === 0 && entregados.length === 0 ? (
        <div style={{ color: '#9ca3af', fontSize: '0.88rem', padding: '6px 0 4px' }}>
          Sin pedidos para este día.{esGerente && <> Sumá uno con <strong>Nuevo pedido</strong>.</>}
        </div>
      ) : (
        <div className="hoy-pedidos">
          <ListaPaginada items={cuadros} render={(p) => <Bloque key={p.id} pedido={p} acciones={datos} {...permisos} />} />
        </div>
      )}

      {entregados.length > 0 && (
        <div style={{ marginTop: 10, borderTop: '1px solid var(--color-primary-soft)', paddingTop: 8 }}>
          <button
            type="button"
            onClick={() => setVerEntregados((v) => !v)}
            style={{ border: 'none', background: 'none', color: '#9ca3af', fontSize: '0.8rem', fontWeight: 600, padding: 0 }}
          >
            {verEntregados ? '▾' : '▸'} Entregados ({entregados.length})
          </button>
          {verEntregados && (
            <div className="hoy-pedidos" style={{ marginTop: 8 }}>
              <ListaPaginada items={entregados} render={(p) => <Bloque key={p.id} pedido={p} acciones={datos} {...permisos} />} />
            </div>
          )}
        </div>
      )}
    </section>
  );
};

export default PedidosBloque;
