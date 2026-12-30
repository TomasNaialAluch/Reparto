// Pantalla del operario. Pensada para el celular y para gente poco acostumbrada a la tecnología: se carga un número por vez.
// Inicio → Cargar kilos (pedido → producto por producto) o Contar la cámara (corte → kilos).
import { useMemo, useState } from 'react';
import { Boton, Dos, Numero, Pantalla, VerMas } from '../components/celu/ui';
import { usePaso } from '../hooks/usePaso';
import { useFirebase } from '../contexts/FirebaseContext';
import { usePedidos } from '../hooks/usePedidos';
import { useCortes } from '../hooks/useCortes';
import { useStockReal } from '../hooks/useStockReal';
import { kgDe, renglonesDe } from '../utils/avancePedido';
import { getLocalDateString } from '../utils/date';
import { sumarDias } from '../utils/pesadas';
import { filtrarPorTexto } from '../utils/paginar';
import { claveCorte, leerKg, pareceRaro } from '../utils/stockReal';

const DE_A = 8;
const nombreCliente = (c) => String(c || '').split(' · ')[0];
const kilos = (n) => `${Number(n).toLocaleString('es-AR')} kg`;

/** Un número grande y un botón. Si parece un error de dedo, pregunta antes de guardar. */
function CargarKilos({ titulo, arriba, detalle, inicial = '', comparar, minimo = 0, volver, guardar }) {
  const [texto, setTexto] = useState(inicial);
  const [aviso, setAviso] = useState('');
  const [dudoso, setDudoso] = useState(null);
  const [guardando, setGuardando] = useState(false);
  const mandar = async (kg) => {
    setGuardando(true); setAviso('');
    try { await guardar(kg); }
    catch { setAviso('No se guardó. Fijate si hay señal y probá de nuevo.'); setGuardando(false); setDudoso(null); }
  };
  const aceptar = () => {
    if (guardando) return;
    const { kg, error } = leerKg(texto);
    if (error || kg < minimo) { setAviso(error || 'Poné los kilos.'); return; }
    if (pareceRaro(kg, comparar)) { setDudoso(kg); return; }
    mandar(kg);
  };
  if (dudoso != null) {
    return (
      <Pantalla titulo={titulo} alVolver={() => setDudoso(null)}>
        <h2 className="ce-titulo">¿Son {kilos(dudoso)}?</h2>
        <p className="ce-texto">{arriba}. {detalle}</p>
        <Boton clase="fuerte alto" disabled={guardando} onClick={() => mandar(dudoso)}>{guardando ? 'Guardando…' : 'Sí, está bien'}</Boton>
        <Boton onClick={() => setDudoso(null)}>No, lo corrijo</Boton>
      </Pantalla>
    );
  }
  return (
    <Pantalla titulo={titulo} alVolver={volver}>
      <h2 className="ce-titulo">{arriba}</h2>
      {detalle && <p className="ce-texto">{detalle}</p>}
      <Numero etiqueta={`Kilos de ${arriba}`} unidad="kg" valor={texto} alCambiar={(t) => { setTexto(t); setAviso(''); }} alAceptar={aceptar} />
      {aviso && <div className="ce-aviso mal" role="alert">{aviso}</div>}
      <Boton clase="fuerte" disabled={guardando} onClick={aceptar}>{guardando ? 'Guardando…' : 'Guardar'}</Boton>
    </Pantalla>
  );
}

const sinPesar = (p) => renglonesDe(p).filter((r) => !(kgDe(r) > 0));

function Kilos({ paso, ir, cambiar, volver }) {
  const hoy = getLocalDateString();
  const [dia, setDia] = useState('hoy');
  const { pedidos, loading, pesarRenglon } = usePedidos(dia === 'hoy' ? hoy : sumarDias(hoy, 1));
  const [ver, setVer] = useState('faltan');
  const [q, setQ] = useState('');
  const [cuantos, setCuantos] = useState(DE_A);
  const vivos = useMemo(() => pedidos.filter((p) => !p.boletaId && p.estado !== 'entregado' && renglonesDe(p).length), [pedidos]);

  const pedido = vivos.find((p) => p.id === paso.pedido);
  if (pedido) {
    const renglon = renglonesDe(pedido).find((r) => r.id === paso.producto);
    if (renglon) {
      return (
        <CargarKilos key={renglon.id} titulo="Kilos" arriba={nombreCliente(pedido.cliente)} detalle={`Pidió: ${renglon.texto}`} inicial={renglon.kg || ''}
          comparar={leerKg(/^\s*([\d.,]+)\s*(kg|kilos?)\b/i.exec(renglon.texto)?.[1]).kg} minimo={0.001} volver={volver}
          guardar={async (kg) => {
            await pesarRenglon(pedido.id, renglon.id, String(kg).replace('.', ','));
            const sigue = sinPesar(pedido).find((r) => r.id !== renglon.id);
            if (sigue) cambiar({ ver: 'kilos', pedido: pedido.id, producto: sigue.id }); else volver();
          }} />
      );
    }
    const faltan = sinPesar(pedido);
    return (
      <Pantalla titulo="Pedido" alVolver={volver}>
        <h2 className="ce-titulo">{nombreCliente(pedido.cliente)}</h2>
        {pedido.notas && <p className="ce-texto">{pedido.notas}</p>}
        {faltan.length === 0 && <div className="ce-aviso bien">Listo: está todo pesado.</div>}
        <p className="ce-texto">Tocá un producto para poner los kilos.</p>
        {renglonesDe(pedido).map((r) => (
          <button key={r.id} type="button" className="ce-fila" onClick={() => ir({ ver: 'kilos', pedido: pedido.id, producto: r.id })}>
            <b>{r.texto}</b>
            {kgDe(r) > 0 ? <span className="bien">Pesó {kilos(kgDe(r))}</span> : <span className="falta">Falta pesar</span>}
          </button>
        ))}
        {faltan.length === 0 && <Boton clase="fuerte" onClick={volver}>Seguir con otro pedido</Boton>}
      </Pantalla>
    );
  }

  const faltan = vivos.filter((p) => sinPesar(p).length > 0);
  const deEstado = ver === 'faltan' ? faltan : vivos.filter((p) => sinPesar(p).length === 0);
  const lista = filtrarPorTexto(deEstado, q, (p) => p.cliente);
  return (
    <Pantalla titulo="Cargar kilos" alVolver={volver}>
      <Dos valor={dia} alElegir={(v) => { setDia(v); setCuantos(DE_A); }} opciones={[['hoy', 'Para hoy'], ['manana', 'Para mañana']]} />
      <Dos valor={ver} alElegir={(v) => { setVer(v); setCuantos(DE_A); }} opciones={[['faltan', `Faltan ${faltan.length}`], ['listos', `Listos ${vivos.length - faltan.length}`]]} />
      {(deEstado.length > DE_A || q) && <input type="search" className="ce-buscar" placeholder="Buscar cliente" aria-label="Buscar cliente" value={q} onChange={(e) => { setQ(e.target.value); setCuantos(DE_A); }} />}
      {lista.slice(0, cuantos).map((p) => (
        <button key={p.id} type="button" className="ce-fila" onClick={() => ir({ ver: 'kilos', pedido: p.id })}>
          <b>{nombreCliente(p.cliente)}</b>
          {sinPesar(p).length ? <span className="falta">{sinPesar(p).length === 1 ? 'Falta pesar 1 producto' : `Falta pesar ${sinPesar(p).length} productos`}</span> : <span className="bien">Todo pesado</span>}
        </button>
      ))}
      {lista.length === 0 && <p className="ce-texto">{loading ? 'Cargando…' : q ? 'No hay ninguno con ese nombre.' : vivos.length === 0 ? 'No hay pedidos para ese día.' : ver === 'faltan' ? 'No falta pesar ninguno.' : 'Todavía ninguno.'}</p>}
      <VerMas quedan={lista.length - cuantos} alVer={() => setCuantos(cuantos + DE_A)} />
    </Pantalla>
  );
}

function Camara({ paso, ir, volver }) {
  const { activos, loading } = useCortes();
  const { porClave, cargando, contar } = useStockReal();
  const { user, acceso } = useFirebase();
  const hoy = getLocalDateString();
  const [ver, setVer] = useState('faltan');
  const [q, setQ] = useState('');
  const [cuantos, setCuantos] = useState(DE_A);
  const ultimoDe = (c) => porClave[claveCorte(c.nombre)];
  const contado = (c) => ultimoDe(c)?.fecha === hoy;

  const corte = activos.find((c) => c.id === paso.corte);
  if (corte) {
    const ultimo = ultimoDe(corte);
    return (
      <CargarKilos key={corte.id} titulo="Cámara" arriba={corte.nombre} comparar={ultimo?.kg} volver={volver}
        detalle={ultimo ? `La última vez había ${kilos(ultimo.kg)}` : '¿Cuántos kilos hay? Si no queda nada, poné 0.'}
        guardar={async (kg) => { await contar({ corte: corte.nombre, corteId: corte.id, kg, fecha: hoy, por: (user?.email || '').toLowerCase(), nombre: acceso.nombre }); setQ(''); volver(); }} />
    );
  }
  const hechos = activos.filter(contado).length;
  const deEstado = activos.filter((c) => contado(c) === (ver === 'hechos'));
  const lista = filtrarPorTexto(deEstado, q, (c) => c.nombre);
  return (
    <Pantalla titulo="Contar la cámara" alVolver={volver}>
      <Dos valor={ver} alElegir={(v) => { setVer(v); setCuantos(DE_A); }} opciones={[['faltan', `Faltan ${activos.length - hechos}`], ['hechos', `Contados ${hechos}`]]} />
      {(deEstado.length > DE_A || q) && <input type="search" className="ce-buscar" placeholder="Buscar corte" aria-label="Buscar corte" value={q} onChange={(e) => { setQ(e.target.value); setCuantos(DE_A); }} />}
      {lista.slice(0, cuantos).map((c) => (
        <button key={c.id} type="button" className="ce-fila" onClick={() => ir({ ver: 'camara', corte: c.id })}>
          <b>{c.nombre}</b>
          {contado(c) && <span className="bien">Hay {kilos(ultimoDe(c).kg)}</span>}
        </button>
      ))}
      {lista.length === 0 && <p className="ce-texto">{loading || cargando ? 'Cargando…' : q ? 'No hay ninguno con ese nombre.' : ver === 'faltan' ? 'Ya contaste todo.' : 'Todavía ninguno.'}</p>}
      <VerMas quedan={lista.length - cuantos} alVer={() => setCuantos(cuantos + DE_A)} />
    </Pantalla>
  );
}

export default function Operario() {
  const pasos = usePaso();
  if (pasos.paso.ver === 'kilos') return <Kilos {...pasos} />;
  if (pasos.paso.ver === 'camara') return <Camara {...pasos} />;
  return (
    <Pantalla titulo="Mi trabajo">
      <h2 className="ce-titulo">¿Qué vas a hacer?</h2>
      <Boton clase="fuerte alto" onClick={() => pasos.ir({ ver: 'kilos' })}>Cargar los kilos de los pedidos</Boton>
      <Boton clase="fuerte alto" onClick={() => pasos.ir({ ver: 'camara' })}>Contar lo que hay en la cámara</Boton>
    </Pantalla>
  );
}
