// Armar el recorrido de un día: 1) día, 2) sumar paradas, 3) orden y horas, 4) mejor camino y celular.
import { useMemo, useState } from 'react';
import { calcularRecorrido } from '../../../utils/cargarGoogleMaps';
import { aHora, kmDeRecorrido, linkGoogleMaps, ordenarParadas, resumenRecorrido, tienePunto } from '../../../utils/mapaReparto';
import { IconPlus, IconTruck } from '../../gestionSemanal/icons';
import BuscadorParadas from './BuscadorParadas';
import ListaParadas from './ListaParadas';
import { Nota } from './ui';
import { AZUL, BORDE, DIAS_LARGO, DIA_DE_LA_SEMANA, DORADO, boton, caja, entrada } from './estilos';

const corta = (fecha) => fecha.split('-').reverse().slice(0, 2).join('/');

const horas = (min) => `${Math.floor(min / 60)} h ${String(Math.round(min % 60)).padStart(2, '0')} min`;
const aMin = (hhmm) => { const [h, m] = String(hhmm || '0:0').split(':').map(Number); return (h || 0) * 60 + (m || 0); };
const Paso = ({ n, children }) => (
  <h3 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '1rem', margin: '16px 0 8px', color: AZUL }}>
    <span aria-hidden style={{ background: AZUL, color: '#e3c27a', width: 22, height: 22, borderRadius: 999, display: 'grid', placeItems: 'center', fontSize: '0.75rem' }}>{n}</span>{children}
  </h3>
);

export default function PanelRecorrido({
  modo, onModo, resumen, uniones, onFecha, dia, onDia, fecha, soloEstaSemana, onSoloEstaSemana, rec, config, hayMapa, barrios, clientes, tocando, onTocar, onLinea, children,
}) {
  const { paradas } = rec;
  const especial = modo === 'especial';
  const diaDeLaFecha = new Date(`${fecha}T12:00:00`).getDay();
  const nombreDia = DIA_DE_LA_SEMANA[especial ? diaDeLaFecha : dia];
  const pluralDia = nombreDia.endsWith('s') ? nombreDia : `${nombreDia}s`; // lunes, miércoles… no llevan otra s
  const fijosEseDia = resumen.fijos[diaDeLaFecha] || 0;
  const especialEnFecha = resumen.especiales.find((x) => x.fecha === fecha);
  const [msg, setMsg] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [calculo, setCalculo] = useState(null); // lo de Google, válido solo para el orden en que se calculó
  const deposito = config.deposito;
  const listo = tienePunto(deposito);
  const firma = paradas.map((p) => p.id).join('|');
  const vigente = calculo && calculo.firma === firma ? calculo : null;

  const est = useMemo(() => (listo && paradas.length ? resumenRecorrido(deposito, paradas, config) : null), [listo, deposito, paradas, config]);
  const link = linkGoogleMaps(deposito, paradas);
  const nombreSalida = config.depositos.find((d) => d.id === config.depositoActivo)?.nombre || 'El negocio';

  // Una sola serie de números: la de Google si el orden no cambió desde que se calculó; si no, la estimada.
  const llegadas = useMemo(() => {
    if (!paradas.length) return [];
    if (vigente?.tramosMin?.length === paradas.length + 1) {
      let t = aMin(config.horaSalida);
      return paradas.map((_, i) => { t += vigente.tramosMin[i]; const llega = aHora(t); t += config.minutosParada; return llega; });
    }
    return est?.llegadas || [];
  }, [paradas, vigente, est, config]);
  const totalKm = vigente ? vigente.km : est?.km;
  const totalMin = vigente ? vigente.minutos + paradas.length * config.minutosParada : est?.minTotal;
  const vuelve = totalMin != null ? aHora(aMin(config.horaSalida) + totalMin) : null;

  const reiniciarCalculo = () => { setCalculo(null); onLinea([]); setMsg(''); };
  const compañeros = Object.keys(uniones.dias).filter((k) => Number(k) !== dia && uniones.dias[k] === uniones.dias[dia]).map(Number);
  const estaUnido = compañeros.length > 0;
  const listaDias = (ns) => ns.map((n) => DIAS_LARGO[n]).join(' y ');
  const otros = Object.keys(DIAS_LARGO).map(Number).filter((n) => n !== dia && !compañeros.includes(n));
  const hacer = async (fn) => { try { await fn(); } catch (e) { console.error(e); setMsg('No se pudo guardar el cambio. Probá de nuevo.'); } };
  const unirCon = (n) => {
    const tiene = resumen.fijos[dia] || 0;
    const aviso = tiene > 0 ? `El ${nombreDia} ya tiene ${tiene} paradas y se reemplazan por las del ${DIA_DE_LA_SEMANA[n]}. ` : '';
    if (!window.confirm(`${aviso}¿Usar el mismo recorrido el ${nombreDia} y el ${DIA_DE_LA_SEMANA[n]}? Un cambio en uno se ve en el otro.`)) return;
    reiniciarCalculo(); hacer(() => uniones.unir(dia, n));
  };
  const copiarA = (n) => {
    const tiene = resumen.fijos[n] || 0;
    const aviso = tiene > 0 ? `El ${DIA_DE_LA_SEMANA[n]} ya tiene ${tiene} paradas y se reemplazan. ` : '';
    if (!window.confirm(`${aviso}¿Copiar el recorrido del ${nombreDia} al ${DIA_DE_LA_SEMANA[n]}? Después cada uno va por su lado.`)) return;
    hacer(() => uniones.copiar(dia, n));
  };
  const agregar = (p) => { reiniciarCalculo(); return rec.agregar(p, { soloEstaSemana }); };

  const ordenarMejor = async () => {
    setOcupado(true); setMsg('');
    try {
      let r = null;
      if (hayMapa) r = await calcularRecorrido(deposito, paradas, { optimizar: true });
      if (r) {
        const ids = r.orden.map((i) => paradas[i].id);
        await rec.ordenar(ids);
        setCalculo({ firma: ids.join('|'), km: r.km, minutos: r.minutos, tramosMin: r.tramosMin });
        onLinea(r.path);
      } else {
        await rec.ordenar(ordenarParadas(deposito, paradas).map((p) => p.id));
        setCalculo(null); onLinea([]);
        setMsg('Ordené las paradas por cercanía. Los tiempos son estimados.');
      }
    } catch (e) {
      console.error(e);
      await rec.ordenar(ordenarParadas(deposito, paradas).map((p) => p.id));
      setCalculo(null); onLinea([]);
      setMsg('No pude usar Google para el camino por calles, así que ordené por cercanía. Los tiempos son estimados.');
    }
    setOcupado(false);
  };

  const pedidosDelDia = rec.delDia.listos.filter((p) => !paradas.some((x) => x.id === p.id)).length;
  const cambiarOrden = (ids) => { reiniciarCalculo(); rec.ordenar(ids); };

  return (
    <section style={caja} aria-labelledby="pr-t">
      <div role="group" aria-label="Tipo de recorrido" style={{ display: 'flex', marginBottom: 12 }}>
        {[['fijo', 'Repartos fijos'], ['especial', 'Reparto programado']].map(([k, t]) => (
          <button key={k} type="button" aria-pressed={modo === k} onClick={() => { reiniciarCalculo(); onModo(k); }}
            style={{ flex: 1, minHeight: 44, fontWeight: modo === k ? 700 : 500, fontSize: '0.875rem', cursor: 'pointer', border: `1px solid ${AZUL}`, background: modo === k ? AZUL : '#fff', color: modo === k ? '#fff' : AZUL }}>{t}</button>
        ))}
      </div>
      <h2 id="pr-t" style={{ fontSize: '1.125rem', margin: 0, color: AZUL, display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <IconTruck size={18} /> Armar recorrido
        <span style={{ fontSize: '0.75rem', fontWeight: 700, letterSpacing: '.04em', textTransform: 'uppercase', padding: '2px 8px', borderRadius: 3, border: `1px solid ${AZUL}`, ...(especial ? { color: AZUL, background: '#fff' } : { color: '#fff', background: AZUL }) }}>
          {especial ? 'Reparto programado' : 'Reparto fijo'}
        </span>
      </h2>
      <p style={{ margin: '4px 0 0', fontSize: '0.875rem', color: '#566069' }}>
        {especial ? `Solo para el ${nombreDia} ${corta(fecha)}. No cambia el reparto fijo.` : `Todos los ${pluralDia}, todas las semanas.`}
      </p>

      {especial ? (
        <>
          <Paso n={1}>¿Para qué fecha?</Paso>
          <input type="date" aria-label="Fecha del reparto programado" name="fecha-especial" style={entrada} value={fecha} onChange={(e) => { if (e.target.value) { reiniciarCalculo(); onFecha(e.target.value); } }} />
          <Nota>Un reparto programado vale solo para esa fecha, cualquier día de la semana (también domingo).</Nota>
          {resumen.especiales.length > 0 && (
            <div role="group" aria-label="Repartos programados guardados" style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {resumen.especiales.map((x) => (
                <button key={x.fecha} type="button" aria-pressed={x.fecha === fecha} onClick={() => { reiniciarCalculo(); onFecha(x.fecha); }}
                  style={{ ...boton(false), borderColor: AZUL, color: x.fecha === fecha ? '#fff' : AZUL, background: x.fecha === fecha ? AZUL : '#fff' }}>{corta(x.fecha)} · {x.paradas} paradas</button>
              ))}
            </div>
          )}
          {fijosEseDia > 0 && <Nota>Ese {nombreDia} también hay reparto fijo ({fijosEseDia} paradas). Se ve por separado, en “Repartos fijos”.</Nota>}
        </>
      ) : (
        <>
          <Paso n={1}>¿Qué día de la semana?</Paso>
          <div role="group" aria-label="Día de la semana" style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
            {Object.entries(DIAS_LARGO).map(([n, nombre]) => (
              <button key={n} type="button" aria-pressed={dia === Number(n)} onClick={() => { reiniciarCalculo(); onDia(Number(n)); }}
                style={{ minHeight: 44, flex: '1 1 0', minWidth: 52, borderRadius: 4, fontWeight: dia === Number(n) ? 700 : 500, fontSize: '0.875rem', cursor: 'pointer', border: `1px solid ${AZUL}`, background: dia === Number(n) ? AZUL : '#fff', ...(uniones.dias[n] ? { borderBottom: `4px solid ${DORADO}` } : null), color: dia === Number(n) ? '#fff' : AZUL }}>{nombre.slice(0, 3)}</button>
            ))}
          </div>
          <Nota>El recorrido de los {pluralDia} se repite todas las semanas. Próximo reparto: {nombreDia} {corta(fecha)}.</Nota>
          <div style={{ marginTop: 8, paddingTop: 8, borderTop: `1px solid ${BORDE}` }}>
            {estaUnido ? (
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <p style={{ margin: 0, flex: '1 1 200px', fontSize: '0.875rem' }}>Este recorrido es <strong>compartido con el {listaDias(compañeros)}</strong>. Un cambio en uno se ve en el otro.</p>
                <button type="button" style={boton(false)} onClick={() => { if (window.confirm(`¿Separar el ${nombreDia} del ${listaDias(compañeros)}? Cada uno se queda con una copia y después cambian por separado.`)) { reiniciarCalculo(); hacer(() => uniones.separar(dia)); } }}>Separar</button>
              </div>
            ) : (
              <p style={{ margin: 0, fontSize: '0.875rem' }}>Este recorrido es <strong>solo del {nombreDia}</strong>.</p>
            )}
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
              {!estaUnido && (
                <select aria-label="Usar este recorrido también otro día" style={{ ...entrada, flex: '1 1 180px', width: 'auto' }} value="" onChange={(e) => { if (e.target.value) unirCon(Number(e.target.value)); }}>
                  <option value="">Usarlo también otro día…</option>
                  {otros.map((n) => <option key={n} value={n}>{DIAS_LARGO[n]}</option>)}
                </select>
              )}
              <select aria-label="Hacer una copia del recorrido en otro día" style={{ ...entrada, flex: '1 1 180px', width: 'auto' }} value="" onChange={(e) => { if (e.target.value) copiarA(Number(e.target.value)); }}>
                <option value="">Hacer una copia en…</option>
                {otros.map((n) => <option key={n} value={n}>{DIAS_LARGO[n]}</option>)}
              </select>
            </div>
          </div>
          {especialEnFecha && <Nota>Para el {corta(fecha)} también hay un reparto programado ({especialEnFecha.paradas} paradas). Se ve por separado, en “Reparto programado”.</Nota>}
        </>
      )}
      {!listo && <Nota error>Todavía no está ubicado el punto de salida. Se carga en Ajustes (con la clave de Google Maps se ubica solo).</Nota>}

      <Paso n={2}>Agregá paradas</Paso>
      <BuscadorParadas clientes={clientes} barrios={barrios} centro={deposito} hayMapa={hayMapa} onElegir={agregar} />
      {!especial && (
        <label style={{ display: 'flex', alignItems: 'center', gap: 8, minHeight: 44, fontSize: '0.875rem', cursor: 'pointer' }}>
          <input type="checkbox" checked={soloEstaSemana} onChange={(e) => onSoloEstaSemana(e.target.checked)} style={{ width: 18, height: 18 }} />
          Solo para el {corta(fecha)} (si no, se repite todas las semanas)
        </label>
      )}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
        <button type="button" style={boton(false)} disabled={rec.fijosDelDia.filter((p) => !paradas.some((x) => x.id === p.id)).length === 0} onClick={() => { reiniciarCalculo(); rec.cargarFijosDelDia(); }}>
          <IconPlus size={14} /> Clientes fijos de los {pluralDia} ({rec.fijosDelDia.filter((p) => !paradas.some((x) => x.id === p.id)).length})
        </button>
        <button type="button" style={boton(false)} disabled={pedidosDelDia === 0} onClick={() => { reiniciarCalculo(); rec.cargarPedidosDelDia(); }}>
          <IconPlus size={14} /> Pedidos del {corta(fecha)} ({pedidosDelDia})
        </button>
        <button type="button" aria-pressed={tocando} disabled={!hayMapa} onClick={onTocar}
          style={{ ...boton(false), ...(tocando ? { background: AZUL, color: '#fff', border: 'none' } : null) }}>
          {tocando ? 'Dejar de tocar el mapa' : 'Tocar en el mapa'}
        </button>
      </div>
      {tocando && <Nota>Cada toque en el mapa suma una parada. Cuando termines, apretá “Dejar de tocar el mapa”.</Nota>}
      {rec.delDia.sinUbicar.length > 0 && (
        <Nota error>Con pedido pero sin ubicar: {rec.delDia.sinUbicar.map((s) => `${s.nombre} (${s.motivo})`).join(', ')}. Se ubican en la solapa Clientes.</Nota>
      )}

      <Paso n={3}>Orden y horas</Paso>
      <div style={{ display: 'flex', gap: 8, alignItems: 'center', padding: '6px 0', borderBottom: '1px solid #eef1f3', fontSize: '0.875rem' }}>
        <span aria-hidden style={{ background: DORADO, color: '#fff', borderRadius: 999, minWidth: 24, height: 24, display: 'grid', placeItems: 'center', fontSize: '0.8125rem' }}>S</span>
        <span style={{ flex: 1 }}><strong>{nombreSalida}</strong> <span style={{ color: '#566069' }}>· salida</span></span>
        <span className="pedidos-mono">{config.horaSalida}</span>
      </div>
      {rec.cargando ? <Nota>Cargando…</Nota> : paradas.length === 0 ? (
        <Nota>Todavía no hay paradas. Buscá una arriba, cargá los clientes fijos o los pedidos, o tocá el mapa.</Nota>
      ) : <ListaParadas paradas={paradas} horas={llegadas} onOrden={cambiarOrden} onQuitar={(id) => { reiniciarCalculo(); rec.quitar(id); }} />}
      {paradas.length > 1 && <Nota>Arrastrá las paradas con el asa de la izquierda para cambiar el orden.</Nota>}

      {totalKm != null && (
        <div role="status" style={{ background: '#faf3e2', border: `1px solid ${BORDE}`, borderLeft: `4px solid ${DORADO}`, padding: '8px 12px', margin: '10px 0' }}>
          <strong style={{ color: AZUL }}>{totalKm.toFixed(1)} km · {horas(totalMin)}</strong>
          <span style={{ color: '#566069', fontSize: '0.8125rem' }}> · vuelve ~{vuelve}{vigente ? '' : ' (estimado)'}</span>
          <div style={{ fontSize: '0.8125rem', color: '#566069' }}>Incluye {config.minutosParada} min por parada. {vigente ? 'Camino por calles de Google.' : 'Cálculo en línea recta con un margen por las calles.'}</div>
        </div>
      )}

      <Paso n={4}>Mejor camino</Paso>
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
        <button type="button" style={boton()} disabled={!listo || paradas.length < 2 || ocupado} onClick={ordenarMejor}>{ocupado ? 'Calculando…' : 'Ordenar el mejor camino'}</button>
        {link ? <a href={link} target="_blank" rel="noopener noreferrer" style={{ ...boton(false), textDecoration: 'none' }}>Abrir en el celular</a> : null}
        {paradas.length > 0 && (
          <button type="button" style={{ ...boton(false), color: '#991b1b' }} onClick={() => { if (window.confirm(`¿Sacar las ${paradas.length} paradas? ${especial ? `Se borra el reparto programado del ${corta(fecha)}.` : `Se borra el reparto fijo de los ${pluralDia} y lo puntual del ${corta(fecha)}.`}`)) { reiniciarCalculo(); rec.vaciar(); } }}>Empezar de cero</button>
        )}
      </div>
      <Nota>Cambia el orden de las paradas solo cuando apretás “Ordenar el mejor camino”; después podés arrastrarlas a mano.</Nota>
      {link && paradas.length > 10 && <Nota>Google Maps admite unas 10 paradas por link: el link lleva las primeras 10.</Nota>}
      {msg && <Nota>{msg}</Nota>}
      {listo && paradas.length > 0 && <Nota>Recorrido de ida y vuelta: ~{kmDeRecorrido(deposito, paradas, 1).toFixed(0)} km en línea recta.</Nota>}
      {children}
    </section>
  );
}

