// Días y zonas de reparto: tabla de días, zonas dibujadas en el mapa, direcciones de los fijos, recorrido del día
// y "¿entra este pedido?". Diseño: README-PEDIDOS-MAPA-ZONAS.md. Se llega desde Pedidos > "Días y zonas de reparto".
import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import LogoTrinidad from '../components/marca/LogoTrinidad';
import CampanaAvisos from '../components/avisos/CampanaAvisos';
import BotonBuscador from '../components/buscador/BotonBuscador';
import '../components/facturacion/facturacion.css';
import { CLAVE_MAPS, ubicarDireccion } from '../utils/cargarGoogleMaps';
import { proximaFechaDeDia, tienePunto, unirBarrios } from '../utils/mapaReparto';
import { useContactos } from '../hooks/useContactos';
import { useMapaReparto } from '../hooks/useMapaReparto';
import { useGruposClientes } from '../hooks/useGruposClientes';
import { useRecorridoDia, useResumenRecorridos, useUniones } from '../hooks/useRecorridoDia';
import MapaGoogle from '../components/pedidos/zonas/MapaGoogle';
import PanelDias from '../components/pedidos/zonas/PanelDias';
import PanelZonas from '../components/pedidos/zonas/PanelZonas';
import PanelDirecciones from '../components/pedidos/zonas/PanelDirecciones';
import PanelRecorrido from '../components/pedidos/zonas/PanelRecorrido';
import PanelGrupos from '../components/pedidos/zonas/PanelGrupos';
import PanelEntra from '../components/pedidos/zonas/PanelEntra';
import PanelAjustes from '../components/pedidos/zonas/PanelAjustes';
import { Nota } from '../components/pedidos/zonas/ui';
import { caja } from '../components/pedidos/zonas/estilos';
import { COLORES_ZONA as COLORES } from '../components/pedidos/zonas/estilos';
import './Pedidos.css';
import './ZonasReparto.css';

const SOLAPAS = [
  ['recorridos', 'Recorridos'], ['zonas', 'Zonas y días'], ['clientes', 'Clientes'], ['grupos', 'Grupos'], ['ajustes', 'Ajustes'],
];

const AvisoClave = () => (
  <section style={{ ...caja, borderLeft: '5px solid #d4a017' }} aria-labelledby="ac-t">
    <h2 id="ac-t" style={{ fontSize: '1rem', margin: 0 }}>El mapa necesita la clave de Google Maps</h2>
    <Nota>Todavía no está cargada, así que el mapa no se muestra. La tabla de días, los ajustes y las cuentas del recorrido (en línea recta) ya funcionan. Pasos:</Nota>
    <ol style={{ fontSize: '0.875rem', paddingLeft: 20, margin: 0 }}>
      <li>En Google Cloud, activar la facturación del proyecto y poner un tope de gasto con alertas.</li>
      <li>Activar las APIs: Maps JavaScript, Geocoding y Routes.</li>
      <li>Crear una clave y restringirla a los sitios de la app y a esas tres APIs.</li>
      <li>Guardarla en el archivo <code>.env.local</code> de la app como <code>VITE_GOOGLE_MAPS_API_KEY=…</code> y reiniciar. No va al repositorio.</li>
    </ol>
  </section>
);

export default function ZonasReparto() {
  const hayMapa = !!CLAVE_MAPS;
  const [solapa, setSolapa] = useState('recorridos');
  // Los repartos son días fijos de la semana: se elige el día y la fecha es la próxima vez que toca.
  const [dia, setDia] = useState(() => { const hoy = new Date().getDay(); return hoy === 0 ? 1 : hoy; });
  const [modoRec, setModoRec] = useState('fijo'); // 'fijo' (se repite cada semana) | 'especial' (una fecha puntual)
  const [fechaEspecial, setFechaEspecial] = useState(() => proximaFechaDeDia(((new Date().getDay() + 1) % 7)));
  const fecha = useMemo(() => (modoRec === 'especial' ? fechaEspecial : proximaFechaDeDia(dia)), [modoRec, fechaEspecial, dia]);
  const resumenRec = useResumenRecorridos();
  const [soloEstaSemana, setSoloEstaSemana] = useState(false);
  const [modo, setModo] = useState('ver'); // ver | dibujar | editar
  const [zonaEditando, setZonaEditando] = useState(null);
  const [resaltada, setResaltada] = useState(null);
  const [ajustando, setAjustando] = useState(null); // id del cliente cuyo punto se mueve
  const [puntoMovido, setPuntoMovido] = useState(null);
  const [linea, setLinea] = useState([]);
  const [nuevo, setNuevo] = useState(null);
  const [error, setError] = useState('');
  const [barrios, setBarrios] = useState(null); // los 48 barrios de Capital (datos abiertos de la Ciudad), se bajan al usarlos
  const [elegidos, setElegidos] = useState([]);
  const [tocando, setTocando] = useState(false); // en Recorridos: cada toque en el mapa suma una parada

  useEffect(() => {
    if ((modo === 'barrios' || solapa === 'recorridos') && !barrios) import('../data/barriosCaba.json').then((m) => setBarrios(m.default.features)).catch(() => setError('No se pudieron cargar los barrios.'));
  }, [modo, solapa, barrios]);

  const { activos, actualizarContacto } = useContactos();
  const mapa = useMapaReparto();
  const gruposCl = useGruposClientes();
  const [grupoActivo, setGrupoActivo] = useState(null);
  const contactos = useMemo(() => activos.map((c) => ({
    id: c.id, nombre: c.nombre, direccion: c.contacto?.direccion || '', ubicacion: c.contacto?.ubicacion || null,
    diasFijo: c.fijo?.dias || [], esCliente: !!c.roles?.cliente, esFijo: !!c.fijo && c.fijo.baja !== true && c.fijo.activo !== false,
  })), [activos]);
  const fijos = useMemo(() => contactos.filter((c) => c.esFijo), [contactos]);
  const clientes = useMemo(() => contactos.filter((c) => c.esCliente), [contactos]);
  const uniones = useUniones();
  const recorrido = useRecorridoDia({ modo: modoRec, dia, fecha, guardaEn: uniones.guarda(dia) }, contactos);

  // La primera vez que hay clave, los puntos de salida que todavía no tienen lat/lng se ubican y quedan guardados.
  const ubicandoSalidas = useRef(false);
  const { config: cfgMapa, guardarConfig } = mapa;
  useEffect(() => {
    const faltan = cfgMapa.depositos.filter((d) => d.direccion && !tienePunto(d));
    if (!CLAVE_MAPS || !faltan.length || ubicandoSalidas.current) return;
    ubicandoSalidas.current = true;
    (async () => {
      const ubicados = await Promise.all(cfgMapa.depositos.map(async (d) => {
        if (tienePunto(d) || !d.direccion) return d;
        const u = await ubicarDireccion(d.direccion).catch(() => null);
        return u ? { ...d, lat: u.lat, lng: u.lng } : d;
      }));
      if (ubicados.some((d, i) => d !== cfgMapa.depositos[i])) await guardarConfig({ depositos: ubicados, depositoActivo: cfgMapa.depositoActivo });
    })().catch((e) => console.error(e)).finally(() => { ubicandoSalidas.current = false; });
  }, [cfgMapa, guardarConfig]);

  const guardarUbicacion = (id, ubicacion) => actualizarContacto(id, { ubicacion });
  const falla = (e) => { console.error(e); setError('No se pudo guardar. Probá de nuevo.'); };

  const dibujada = (poligono) => {
    setModo('ver');
    const n = mapa.zonas?.length || 0;
    mapa.crearZona({ poligono, nombre: `Zona ${n + 1}`, color: COLORES[n % COLORES.length] }).catch(falla);
  };
  const alternarBarrio = (nombre) => setElegidos((e) => (e.includes(nombre) ? e.filter((x) => x !== nombre) : [...e, nombre]));
  const crearConBarrios = () => {
    const g = unirBarrios((barrios || []).filter((b) => elegidos.includes(b.properties.nombre)));
    if (!g) return;
    const n = mapa.zonas?.length || 0;
    const nombre = elegidos.length <= 3 ? elegidos.join(', ') : `${elegidos.slice(0, 2).join(', ')} y ${elegidos.length - 2} más`;
    mapa.crearZona({ poligono: JSON.stringify(g), nombre, color: COLORES[n % COLORES.length], barrios: elegidos }).catch(falla);
    setElegidos([]); setModo('ver');
  };
  const editada = (id, poligono) => mapa.cambiarZona(id, { poligono }).catch(falla);

  const cliente = ajustando ? contactos.find((c) => c.id === ajustando) : null;
  const puntos = useMemo(() => {
    if (solapa === 'clientes') {
      return fijos.filter((c) => tienePunto(c.ubicacion)).map((c) => {
        const u = c.id === ajustando && puntoMovido ? puntoMovido : c.ubicacion;
        return { id: c.id, lat: u.lat, lng: u.lng, etiqueta: c.nombre.slice(0, 2).toUpperCase(), titulo: c.nombre, color: c.ubicacion.verificada ? '#166534' : '#243b53' };
      });
    }
    if (solapa === 'grupos') {
      const todos = gruposCl.grupos || [];
      const activo = todos.find((x) => x.id === grupoActivo);
      return clientes.filter((c) => tienePunto(c.ubicacion)).map((c) => {
        const en = todos.filter((x) => (x.miembros || []).includes(c.id));
        const mio = activo && en.some((x) => x.id === activo.id);
        const color = activo ? (mio ? activo.color : '#b5bec6') : (en[0]?.color || '#b5bec6');
        return { id: c.id, lat: c.ubicacion.lat, lng: c.ubicacion.lng, etiqueta: en.length > 1 ? String(en.length) : c.nombre.slice(0, 2).toUpperCase(), titulo: `${c.nombre}${en.length ? ' — ' + en.map((x) => x.nombre).join(', ') : ''}`, color };
      });
    }
    if (solapa === 'recorridos') {
      return [
        ...recorrido.paradas.map((p, i) => ({ id: p.id, lat: p.lat, lng: p.lng, etiqueta: String(i + 1), titulo: p.nombre })),
        ...(nuevo ? [nuevo] : []),
      ];
    }
    return [];
  }, [solapa, fijos, clientes, gruposCl.grupos, grupoActivo, ajustando, puntoMovido, recorrido.paradas, nuevo]);

  const aparadaDelMapa = (p) => {
    setLinea([]);
    recorrido.agregar({ tipo: 'mapa', nombre: `Punto en el mapa ${recorrido.paradas.length + 1}`, detalle: '', ...p }, { soloEstaSemana }).catch(falla);
  };

  const alternarEnGrupo = (id) => {
    const g = (gruposCl.grupos || []).find((x) => x.id === grupoActivo);
    if (!g || id === '_deposito') return;
    const m = g.miembros || [];
    gruposCl.cambiarGrupo(g.id, { miembros: m.includes(id) ? m.filter((x) => x !== id) : [...m, id] }).catch(falla);
  };

  const terminarAjuste = async (confirmar) => {
    if (confirmar && cliente) {
      const u = puntoMovido || cliente.ubicacion;
      await guardarUbicacion(cliente.id, { lat: u.lat, lng: u.lng, verificada: true }).catch(falla);
    }
    setAjustando(null); setPuntoMovido(null);
  };

  return (
    <div className="fz-pagina zr-pagina">
      <header className="fz-zona" role="banner">
        <div>
          <h1>ZONAS</h1>
          <div className="fz-zona__sub">Recorridos del día, zonas en el mapa y clientes ubicados.</div>
        </div>
        <LogoTrinidad className="fz-zona__inicio" claseImagen="fz-zona__logo" />
        <div className="fz-zona__sp" />
        <Link to="/pedidos" className="fz-pill">Ir a Pedidos</Link>
        <BotonBuscador />
        <CampanaAvisos />
      </header>
      <main className="pedidos-page zr-cuerpo">
      {!hayMapa && <AvisoClave />}
      {mapa.error && <Nota error>No se pudieron cargar las zonas: {mapa.error}</Nota>}
      {error && <Nota error>{error}</Nota>}
      <div className="zr-grilla">
        <div className="zr-lado">
          <div role="group" aria-label="Secciones" className="zr-solapas">
            {SOLAPAS.map(([k, t]) => (
              <button key={k} data-ir={`zonas-${k}`} type="button" aria-current={solapa === k ? 'page' : undefined} className="zr-solapa" onClick={() => { setSolapa(k); setTocando(false); setNuevo(null); if (k !== 'zonas') { setModo('ver'); setZonaEditando(null); } }}>{t}</button>
            ))}
          </div>
          {solapa === 'zonas' && (
            <>
              <PanelZonas
                zonas={mapa.zonas} modo={modo} editando={zonaEditando} resaltada={resaltada} hayMapa={hayMapa}
                onResaltar={setResaltada} onDibujar={() => setModo('dibujar')}
                onBarrios={() => { setElegidos([]); setModo('barrios'); }} barriosElegidos={elegidos} cargandoBarrios={!barrios} onCrearConBarrios={crearConBarrios}
                onEditar={(id) => { setZonaEditando(id); setResaltada(id); setModo('editar'); }}
                onCancelar={() => { setModo('ver'); setZonaEditando(null); setElegidos([]); }}
                onCambiar={(id, c) => mapa.cambiarZona(id, c).catch(falla)} onBorrar={(id) => mapa.borrarZona(id).catch(falla)}
              />
              <PanelDias />
            </>
          )}
          {solapa === 'clientes' && (
            <PanelDirecciones fijos={fijos} hayMapa={hayMapa} editandoId={ajustando}
              onAjustar={(id) => { setAjustando(id); setPuntoMovido(null); }} onTerminarAjuste={terminarAjuste} onGuardar={guardarUbicacion} />
          )}
          {solapa === 'recorridos' && (
            <PanelRecorrido modo={modoRec} onModo={(m) => { setModoRec(m); setLinea([]); setNuevo(null); }} resumen={resumenRec} uniones={uniones} onFecha={setFechaEspecial} dia={dia} onDia={setDia} fecha={fecha} soloEstaSemana={soloEstaSemana} onSoloEstaSemana={setSoloEstaSemana} rec={recorrido} config={mapa.config} hayMapa={hayMapa} barrios={barrios} clientes={clientes}
              tocando={tocando} onTocar={() => setTocando((t) => !t)} onLinea={setLinea}>
              <PanelEntra fecha={fecha} fijos={fijos} paradas={recorrido.paradas} zonas={mapa.zonas} config={mapa.config} hayMapa={hayMapa} onNuevo={setNuevo} />
            </PanelRecorrido>
          )}
          {solapa === 'grupos' && (
            <PanelGrupos grupos={gruposCl.grupos} clientes={clientes} zonas={mapa.zonas} activo={grupoActivo} hayMapa={hayMapa}
              onActivar={setGrupoActivo} onCrear={gruposCl.crearGrupo} onCambiar={(id, c) => gruposCl.cambiarGrupo(id, c).catch(falla)} onBorrar={(id) => gruposCl.borrarGrupo(id).catch(falla)} />
          )}
          {solapa === 'ajustes' && <PanelAjustes config={mapa.config} hayMapa={hayMapa} onGuardar={mapa.guardarConfig} />}
        </div>
        <div className="zr-mapa">
          {hayMapa ? (
            <MapaGoogle
              zonas={solapa === 'grupos' ? [] : mapa.zonas || []} puntos={puntos} deposito={tienePunto(mapa.config.deposito) ? mapa.config.deposito : null} linea={linea}
              resaltada={resaltada} modo={solapa === 'zonas' ? modo : 'ver'} editando={zonaEditando}
              arrastrable={solapa === 'clientes' ? ajustando : null}
              onMapaClick={solapa === 'recorridos' && tocando ? aparadaDelMapa : undefined}
              barrios={barrios} barriosElegidos={elegidos} onBarrioClick={alternarBarrio} onDibujada={dibujada} onEditada={editada} onPuntoMovido={(id, p) => setPuntoMovido(p)} onZonaClick={setResaltada} onPuntoClick={solapa === 'grupos' ? alternarEnGrupo : undefined}
            />
          ) : <div className="zr-sin-mapa">El mapa se muestra cuando esté la clave de Google Maps.</div>}
        </div>
      </div>
      </main>
    </div>
  );
}
