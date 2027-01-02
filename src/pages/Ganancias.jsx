// Ganancias: cuánto dejó cada vendedor y cada canal, por semana o por mes. Solo gerentes.
// Primero los totales del período; la evolución y el detalle por cliente se abren aparte. La cuenta está en utils/ganancias.js.
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import EncabezadoZona from '../components/marca/EncabezadoZona';
import Evolucion from '../components/ganancias/Evolucion';
import FaltaCompletar from '../components/ganancias/FaltaCompletar';
import PorCliente from '../components/ganancias/PorCliente';
import { useContactos } from '../hooks/useContactos';
import { useCortes } from '../hooks/useCortes';
import { useGanancias } from '../hooks/useGanancias';
import { useVendedores } from '../hooks/useVendedores';
import { armarClave, armarCostos, cuentaDelPeriodo, periodoDe } from '../utils/ganancias';
import { COLOR_SIN_VENDEDOR, LA_TRINIDAD } from '../utils/vendedores';
import { getLocalDateString } from '../utils/date';
import { formatCurrency } from '../utils/money';
import '../components/contactos/vendedores.css';
import '../components/ganancias/ganancias.css';

const CUANTOS = { semana: 8, mes: 6 };
const signo = (n) => (n < 0 ? ' gn-menos' : '');

export default function Ganancias() {
  const hoy = getLocalDateString();
  const [modo, setModo] = useState('semana');
  const [fecha, setFecha] = useState(hoy);
  const [verEvolucion, setVerEvolucion] = useState(false);
  const [verClientes, setVerClientes] = useState(false);

  const { contactos, loading: cargandoContactos, buscarExacto } = useContactos();
  const { cortes, loading: cargandoCortes } = useCortes();
  const { vendedores, activos, vendedorDe } = useVendedores();
  const periodo = periodoDe(modo, fecha);
  const esActual = hoy >= periodo.desde && hoy < periodo.hasta;
  const ultimos = Array.from({ length: CUANTOS[modo] }, (_, i) => periodoDe(modo, fecha, i + 1 - CUANTOS[modo]));
  const pedido = useGanancias(periodo);
  const anteriores = useGanancias(verEvolucion ? { desde: ultimos[0].desde, hasta: periodo.hasta } : null);

  const porId = useMemo(() => new Map(contactos.map((c) => [c.id, c])), [contactos]);
  const claveDe = useMemo(() => armarClave(cortes), [cortes]);
  const calcular = (datos, p) => cuentaDelPeriodo({
    ...datos, periodo: p, vendedores, claveDe, costoDe: armarCostos({ ...datos, claveDe }),
    fichaDe: (b) => (b.clienteId ? porId.get(b.clienteId) : buscarExacto(b.clienteNombre)) || null,
  });
  const listo = pedido.datos && !cargandoContactos && !cargandoCortes;
  const cuenta = listo ? calcular(pedido.datos, periodo) : null;
  const evolucion = listo && anteriores.datos ? ultimos.map((p) => ({ ...p, cuenta: calcular(anteriores.datos, p) })) : null;

  const nombreDe = (id) => vendedorDe(id)?.nombre || 'Sin vendedor';
  const colorDe = (id) => vendedorDe(id)?.color || COLOR_SIN_VENDEDOR;
  const mover = (n) => setFecha(periodoDe(modo, fecha, n).desde);
  const recargar = () => { pedido.recargar(); anteriores.recargar(); };
  const aparte = cuenta?.filas.filter((f) => f.aparte) || [];
  const compraAfuera = aparte.filter((f) => vendedorDe(f.id)?.mercaderia === 'afuera' && f.ventas);

  return (
    <div className="fz-pagina" style={{ minHeight: '100vh' }}>
      <EncabezadoZona titulo="GANANCIAS" subtitulo="Ganancia por vendedor y por canal." />
      <div className="fz-layout" style={{ marginTop: 14 }}>
        <main className="fz-cuerpo">
          <div className="fz-barra" data-ir="ganancias-periodo">
            {[['semana', 'Semana'], ['mes', 'Mes']].map(([k, t]) => <button key={k} type="button" className={`fz-btn${modo === k ? '' : ' fz-btn--sec'}`} aria-pressed={modo === k} onClick={() => setModo(k)}>{t}</button>)}
            <button type="button" className="fz-btn fz-btn--sec" onClick={() => mover(-1)}>‹ Anterior</button>
            <strong className="gn-periodo" aria-live="polite">{periodo.texto}</strong>
            <button type="button" className="fz-btn fz-btn--sec" disabled={esActual} onClick={() => mover(1)}>Siguiente ›</button>
            {esActual && <span className="fz-etq fz-etq--info">En curso</span>}
            <span className="fz-zona__sp" />
            <button type="button" className="fz-btn fz-btn--sec" onClick={recargar}>Actualizar</button>
          </div>

          {pedido.error ? <div className="fz-aviso" role="alert">{pedido.error} <button type="button" className="fz-btn fz-btn--sec" onClick={recargar}>Probar de nuevo</button></div>
            : !cuenta ? <div className="fz-vacio">Cargando…</div> : (
            <>
              <FaltaCompletar key={`falta-${modo}-${periodo.desde}`} cuenta={cuenta} desde={periodo.desde} onGuardado={recargar} />

              <div className="gn-cifras">
                <div className="gn-cifra" style={{ '--gn-color': LA_TRINIDAD.color }}>La Trinidad<b className={signo(cuenta.casa)}>{formatCurrency(cuenta.casa)}</b><span className="fz-suave">Ganancia propia del negocio</span></div>
                {aparte.map((f) => <div key={f.id} className="gn-cifra" style={{ '--gn-color': colorDe(f.id) }}>{nombreDe(f.id)}<b className={signo(f.total)}>{formatCurrency(f.total)}</b><span className="fz-suave">Por separado: no suma en La Trinidad</span></div>)}
                <div className="gn-cifra">Total general<b className={signo(cuenta.total)}>{formatCurrency(cuenta.total)}</b><span className="fz-suave">Antes de gastos y sueldos</span></div>
              </div>

              <div className="ct-scroll" style={{ overflowX: 'auto' }}>
                <table className="fz-tabla">
                  <thead><tr><th scope="col">Vendedor</th><th scope="col" className="gn-n">Reparto</th><th scope="col" className="gn-n">Local</th><th scope="col" className="gn-n">Ganancia</th><th scope="col" className="gn-n">Vendido</th><th scope="col" className="gn-n">Ganancia cada $ 100 vendidos</th></tr></thead>
                  <tbody>{cuenta.filas.map((f) => (
                    <tr key={f.id}>
                      <td><span className="vd-nombre"><span className="vd-punto" style={{ background: colorDe(f.id) }} aria-hidden="true" />{nombreDe(f.id)}</span>{f.id === 'sin' && <div className="fz-suave">Se computa en La Trinidad. <Link to="/contactos">Asignar vendedor</Link></div>}</td>
                      <td className={`gn-n${signo(f.reparto)}`}>{formatCurrency(f.reparto)}</td><td className={`gn-n${signo(f.local)}`}>{formatCurrency(f.local)}</td>
                      <td className={`gn-n${signo(f.total)}`}><strong>{formatCurrency(f.total)}</strong></td><td className="gn-n">{formatCurrency(f.ventas)}</td>
                      <td className="gn-n">{f.ventas ? `${formatCurrency((f.total / f.ventas) * 100)}` : '—'}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>

              <h2 className="gn-t">Resultado de La Trinidad</h2>
              <div className="gn-cuenta">
                <span>Ganancia<b>{formatCurrency(cuenta.casa)}</b></span><span>Gastos<b>−{formatCurrency(cuenta.gastos)}</b></span><span>Sueldos<b>−{formatCurrency(cuenta.sueldos)}</b></span>
                <span>Resultado<b className={signo(cuenta.queda)}>{formatCurrency(cuenta.queda)}</b></span>
              </div>
              <p className="fz-suave" style={{ marginTop: 6 }}>Gastos y sueldos salen de Gestión Semanal{esActual ? ', hasta lo cargado hoy' : ''}.</p>

              {cuenta.sacado.length > 0 && (
                <>
                  <h2 className="gn-t">Mercadería retirada de La Trinidad, al costo</h2>
                  <div className="gn-cuenta">{cuenta.sacado.map((s) => <span key={s.id}>{nombreDe(s.id)}<b>{formatCurrency(s.costo)}</b></span>)}</div>
                  <p className="fz-suave" style={{ marginTop: 6 }}>Costo de los kilos de las boletas de sus clientes.</p>
                </>
              )}
              {compraAfuera.length > 0 && <div className="fz-aviso">{compraAfuera.map((f) => nombreDe(f.id)).join(', ')}: compra a otros proveedores, por lo que su ganancia es aproximada. Se calcula con el costo de La Trinidad.</div>}

              <h2 className="gn-t">Evolución</h2>
              {!verEvolucion ? <button type="button" className="fz-btn fz-btn--sec" onClick={() => setVerEvolucion(true)}>{modo === 'semana' ? 'Ver las últimas 8 semanas' : 'Ver los últimos 6 meses'}</button>
                : anteriores.error ? <div className="fz-aviso" role="alert">{anteriores.error}</div>
                  : !evolucion ? <div className="fz-vacio">Cargando…</div>
                    : <Evolucion periodos={evolucion} actual={periodo.desde} nombreDe={nombreDe} colorDe={colorDe} onElegir={(p) => setFecha(p.desde)} />}

              <h2 className="gn-t">Detalle por cliente</h2>
              {verClientes ? <PorCliente key={`clientes-${modo}-${periodo.desde}`} clientes={cuenta.clientes} vendedores={activos} vendedorDe={vendedorDe} />
                : <button type="button" className="fz-btn fz-btn--sec" data-ir="ganancias-clientes" onClick={() => setVerClientes(true)}>Ver detalle por cliente</button>}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
