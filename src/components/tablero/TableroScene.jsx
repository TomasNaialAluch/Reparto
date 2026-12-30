import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Edges, Html, RoundedBox, useCursor } from '@react-three/drei';
import * as THREE from 'three';
import {
  COLS,
  ROWS,
  COLOR_ACENTO,
  COLOR_BORDE,
  COLOR_FICHA,
  COLOR_FICHA_HOVER,
  COLOR_FONDO,
  COLOR_PISO,
  COLOR_TEXTO,
  celdaAMundo,
  claveCelda,
  colorDeGrupo,
  mundoACelda,
} from './tableroUtils';

const TAM_FICHA = 0.9;
const ESCALA_ETIQUETA = 0.2925; // la etiqueta de 120px cubre el ancho de la ficha
const FOV = 38;
const ALTO_FICHA = 0.3;

const suavizar = (t) => t * t * (3 - 2 * t);

/* ───────────── Piso: baldosas planas y quietas; solo se tiñen las de cada grupo ───────────── */

function Piso({ estado }) {
  const ref = useRef();
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const base = useMemo(() => new THREE.Color(COLOR_PISO), []);
  const baldosas = useMemo(() => {
    const arr = [];
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const [x, z] = celdaAMundo(c, r);
        arr.push({ x, z, clave: claveCelda(c, r) });
      }
    }
    return arr;
  }, []);

  useFrame(() => {
    const mesh = ref.current;
    if (!mesh) return;
    baldosas.forEach((b, i) => {
      const grupo = estado.current.celdas.get(b.clave);
      const lado = grupo ? 1.08 : 0.94;
      tmp.position.set(b.x, grupo ? 0.003 : 0, b.z);
      tmp.rotation.set(-Math.PI / 2, 0, 0);
      tmp.scale.set(lado, lado, 1);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      mesh.setColorAt(i, grupo?.color || base);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  });

  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, baldosas.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial color={COLOR_FONDO} />
      </mesh>
    </group>
  );
}

/* ───────────── Cámara: paralaje suave y zoom al abrir una ficha ───────────── */

function Rig({ estado, abierta, positions }) {
  const { camera, size } = useThree();
  const mira = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  // Cuanto menos desparramadas estén las fichas, más cerca va la cámara y más grandes se ven.
  const encuadre = useMemo(() => {
    const puntos = Object.values(positions).map((p) => celdaAMundo(p.c, p.r));
    const xs = puntos.map((p) => p[0]);
    const zs = puntos.map((p) => p[1]);
    const x = (Math.min(...xs) + Math.max(...xs)) / 2;
    const z = (Math.min(...zs) + Math.max(...zs)) / 2;
    const medioAncho = (Math.max(...xs) - Math.min(...xs)) / 2 + 1;
    const medioAlto = (Math.max(...zs) - Math.min(...zs)) / 2 + 1.1; // incluye los títulos
    const tan = Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const distancia = Math.max(
      8,
      (medioAncho / (tan * (size.width / size.height))) * 1.05,
      medioAlto / (tan * 0.82) // deja lugar al encabezado y a la ayuda
    );
    return { x, z: z - 0.25, distancia };
  }, [positions, size.width, size.height]);

  useFrame((_, dt) => {
    const e = estado.current;
    e.open = THREE.MathUtils.damp(e.open, abierta ? 1 : 0, 3.2, Math.min(dt, 0.05));
    const o = suavizar(e.open);
    // Cámara fija (sin seguir el mouse), vista más cenital.
    const { x, z, distancia } = encuadre;
    const baseY = distancia * 0.955;
    const baseZ = z + distancia * 0.296;
    pos.set(
      THREE.MathUtils.lerp(x, e.cx, o),
      THREE.MathUtils.lerp(baseY, 7.4, o),
      THREE.MathUtils.lerp(baseZ, e.cz + 6, o)
    );
    mira.set(THREE.MathUtils.lerp(x, e.cx, o), 0, THREE.MathUtils.lerp(z, e.cz, o));
    camera.position.lerp(pos, 0.2);
    camera.lookAt(mira);
  });
  return null;
}

/* ───────────── Fichas ───────────── */

function EtiquetaFicha({ Icon, label, subtitulo }) {
  const masLarga = Math.max(...label.split(' ').map((p) => p.length));
  const tamLetra = masLarga > 12 ? 15.5 : masLarga > 10 ? 18 : 21;
  return (
    <div
      style={{
        width: 120,
        height: 120,
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 6,
        color: COLOR_TEXTO,
        fontFamily: "'Montserrat', sans-serif",
        textAlign: 'center',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {Icon && <Icon size={38} />}
      <div style={{ fontSize: tamLetra, fontWeight: 700, lineHeight: 1.1, padding: '0 2px' }}>{label}</div>
      {subtitulo && <div style={{ fontSize: 16, fontWeight: 600, color: '#506878' }}>{subtitulo}</div>}
    </div>
  );
}

function CuerpoFicha({ item, colorBorde, hover, subtitulo }) {
  return (
    <>
      {/* Sombra suave bajo la ficha */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0.04, 0.006, 0.07]}>
        <planeGeometry args={[TAM_FICHA, TAM_FICHA]} />
        <meshBasicMaterial color={COLOR_ACENTO} transparent opacity={0.22} depthWrite={false} />
      </mesh>
      <RoundedBox args={[TAM_FICHA, ALTO_FICHA, TAM_FICHA]} radius={0.07} smoothness={4} position={[0, ALTO_FICHA / 2, 0]}>
        <meshBasicMaterial color={hover ? COLOR_FICHA_HOVER : COLOR_FICHA} toneMapped={false} />
        <Edges color={colorBorde} threshold={20} />
      </RoundedBox>
      <Html
        transform
        position={[0, ALTO_FICHA + 0.012, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={ESCALA_ETIQUETA}
        zIndexRange={[10, 0]}
        pointerEvents="none"
      >
        <EtiquetaFicha Icon={item.Icon} label={item.label} subtitulo={subtitulo} />
      </Html>
    </>
  );
}

function Ficha({ item, k, cell, drag, estado, atenuada, colorBorde, onDown }) {
  const ref = useRef();
  const [hover, setHover] = useState(false);
  useCursor(hover && !atenuada);
  const objetivo = useMemo(() => new THREE.Vector3(), []);

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const d = drag.current;
    if (d && d.key === k) {
      objetivo.set(d.x, 0.45, d.z);
    } else {
      const [x, z] = celdaAMundo(cell.c, cell.r);
      objetivo.set(x, hover && !atenuada ? 0.08 : 0, z);
    }
    g.position.lerp(objetivo, 0.28);
    const e = estado.current;
    const abierta = suavizar(e.open);
    const esActiva = e.abiertaKey === k;
    const s = esActiva ? 1 - abierta * 0.0 : 1 - abierta * 0.12;
    g.scale.setScalar(s);
  });

  const [x0, z0] = celdaAMundo(cell.c, cell.r);
  return (
    <group
      ref={ref}
      position={[x0, 0, z0]}
      onPointerDown={(e) => {
        e.stopPropagation();
        onDown(k, e);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      <CuerpoFicha
        item={item}
        colorBorde={colorBorde}
        hover={hover && !atenuada}
        subtitulo={item.submenu ? 'Abrir ▾' : null}
      />
    </group>
  );
}

// Fichas hijas: salen "picando" desde la ficha madre
function Hijo({ hijo, indice, total, estado, centro, onIr }) {
  const ref = useRef();
  const [hover, setHover] = useState(false);
  useCursor(hover);
  const destino = useMemo(() => {
    const radio = 2.3;
    const abanico = Math.min(Math.PI * 1.5, 0.9 * total);
    const a0 = -Math.PI / 2 - abanico / 2; // abre hacia adelante (zona de la cámara) y arriba
    const ang = total === 1 ? Math.PI / 2 : a0 + (abanico * indice) / (total - 1) + Math.PI;
    return new THREE.Vector3(Math.cos(ang) * radio, 0, Math.sin(ang) * radio * 0.8);
  }, [indice, total]);

  useFrame(() => {
    const g = ref.current;
    if (!g) return;
    const e = estado.current;
    const retraso = indice * 0.12;
    const p = THREE.MathUtils.clamp((e.open - retraso) / (1 - retraso * 0.9), 0, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    const hop = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 1.3 * (1 - p * 0.3);
    g.position.set(
      centro.x + destino.x * ease,
      0.05 + hop + (hover ? 0.08 : 0),
      centro.z + destino.z * ease
    );
    g.scale.setScalar(0.2 + 0.8 * ease);
    g.rotation.y = (1 - ease) * Math.PI * 1.5;
  });

  return (
    <group
      ref={ref}
      onPointerDown={(e) => {
        e.stopPropagation();
        onIr(hijo.path);
      }}
      onPointerOver={(e) => {
        e.stopPropagation();
        setHover(true);
      }}
      onPointerOut={() => setHover(false)}
    >
      <CuerpoFicha item={{ ...hijo, Icon: null }} colorBorde={COLOR_ACENTO} hover={hover} />
    </group>
  );
}

/* ───────────── Arrastre con raycast manual ───────────── */

function Arrastre({ drag, onSoltar }) {
  const { camera, gl } = useThree();
  const raycaster = useMemo(() => new THREE.Raycaster(), []);
  const plano = useMemo(() => new THREE.Plane(new THREE.Vector3(0, 1, 0), -0.2), []);
  const punto = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const aMundo = (ev) => {
      const r = gl.domElement.getBoundingClientRect();
      const nx = ((ev.clientX - r.left) / r.width) * 2 - 1;
      const ny = -((ev.clientY - r.top) / r.height) * 2 + 1;
      raycaster.setFromCamera({ x: nx, y: ny }, camera);
      return raycaster.ray.intersectPlane(plano, punto) ? punto : null;
    };
    const mover = (ev) => {
      const d = drag.current;
      if (!d) return;
      const p = aMundo(ev);
      if (!p) return;
      d.x = p.x - d.offX;
      d.z = p.z - d.offZ;
      if (Math.hypot(p.x - d.inicioX, p.z - d.inicioZ) > 0.2) d.movida = true;
    };
    const soltar = () => {
      const d = drag.current;
      if (!d) return;
      drag.current = null;
      onSoltar(d);
    };
    window.addEventListener('pointermove', mover);
    window.addEventListener('pointerup', soltar);
    window.addEventListener('pointercancel', soltar);
    return () => {
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerup', soltar);
      window.removeEventListener('pointercancel', soltar);
    };
  }, [camera, gl, raycaster, plano, punto, drag, onSoltar]);

  return null;
}

/* ───────────── Título de grupo ───────────── */

function TituloGrupo({ grupo, posicion, onTitulo }) {
  const [editando, setEditando] = useState(false);
  const [texto, setTexto] = useState(grupo.titulo);
  useEffect(() => setTexto(grupo.titulo), [grupo.titulo]);

  const guardar = () => {
    setEditando(false);
    onTitulo(grupo.id, texto.trim());
  };

  const base = {
    fontFamily: "'Montserrat', sans-serif",
    color: COLOR_TEXTO,
    border: '1px solid rgba(106,136,153,0.3)',
    borderBottom: `3px solid ${colorDeGrupo(grupo.color)}`,
    boxShadow: '0 4px 14px rgba(58,80,96,0.14)',
    background: '#ffffff',
    borderRadius: 999,
    padding: '6px 14px',
    fontSize: 13,
    fontWeight: 700,
    whiteSpace: 'nowrap',
    letterSpacing: '0.02em',
  };

  return (
    <Html position={posicion} center zIndexRange={[20, 10]}>
      <div onPointerDown={(e) => e.stopPropagation()}>
        {editando ? (
          <input
            autoFocus
            value={texto}
            maxLength={28}
            onChange={(e) => setTexto(e.target.value)}
            onBlur={guardar}
            onKeyDown={(e) => {
              if (e.key === 'Enter') guardar();
              if (e.key === 'Escape') {
                setTexto(grupo.titulo);
                setEditando(false);
              }
            }}
            placeholder="Título del grupo"
            style={{ ...base, outline: 'none', textAlign: 'center', width: 190 }}
          />
        ) : (
          <button
            type="button"
            onClick={() => setEditando(true)}
            style={{ ...base, cursor: 'pointer', fontWeight: grupo.titulo ? 700 : 500 }}
          >
            {grupo.titulo || '+ Poner título'}
          </button>
        )}
      </div>
    </Html>
  );
}

/* ───────────── Escena ───────────── */

function Escena({ items, positions, grupos, mover, setTitulo, onIr }) {
  const [abiertaKey, setAbiertaKey] = useState(null);
  const [hijosKey, setHijosKey] = useState(null); // sigue montado mientras se cierra la animación
  const drag = useRef(null);
  const estado = useRef({
    celdas: new Map(),
    open: 0,
    cx: 0,
    cz: 0,
    abiertaKey: null,
  });

  const porClave = useMemo(() => Object.fromEntries(items.map((it) => [it.k, it])), [items]);
  const grupoDe = useMemo(() => {
    const m = {};
    grupos.forEach((g) => g.miembros.forEach((k) => (m[k] = g)));
    return m;
  }, [grupos]);

  // Celdas teñidas de cada grupo, que lee el piso en cada frame
  useEffect(() => {
    const celdas = new Map();
    grupos.forEach((g) => {
      const color = new THREE.Color(colorDeGrupo(g.color));
      g.miembros.forEach((k) => {
        const p = positions[k];
        if (p) celdas.set(claveCelda(p.c, p.r), { color });
      });
    });
    estado.current.celdas = celdas;
  }, [grupos, positions]);

  const abrir = (k) => {
    const p = positions[k];
    const [x, z] = celdaAMundo(p.c, p.r);
    estado.current.cx = x;
    estado.current.cz = z;
    estado.current.abiertaKey = k;
    setHijosKey(k);
    setAbiertaKey(k);
  };

  const cerrar = () => {
    estado.current.abiertaKey = null;
    setAbiertaKey(null);
  };

  useEffect(() => {
    if (abiertaKey) return undefined;
    const t = setTimeout(() => setHijosKey(null), 900);
    return () => clearTimeout(t);
  }, [abiertaKey]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && cerrar();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const onDown = (k, e) => {
    if (abiertaKey) {
      cerrar();
      return;
    }
    const [x, z] = celdaAMundo(positions[k].c, positions[k].r);
    const p = e.point;
    drag.current = {
      key: k,
      x,
      z,
      offX: p.x - x,
      offZ: p.z - z,
      inicioX: p.x,
      inicioZ: p.z,
      movida: false,
      t0: performance.now(),
    };
  };

  const onSoltar = (d) => {
    const item = porClave[d.key];
    const esClick = !d.movida && performance.now() - d.t0 < 600;
    if (esClick) {
      if (item.submenu) abrir(d.key);
      else onIr(item.path);
      return;
    }
    const [c, r] = mundoACelda(d.x, d.z);
    mover(d.key, c, r);
  };

  const hijos = useMemo(() => {
    const item = hijosKey ? porClave[hijosKey] : null;
    if (!item) return [];
    const lista = [...(item.submenu || [])];
    if (item.path) lista.unshift({ path: item.path, label: item.label });
    return lista;
  }, [hijosKey, porClave]);

  const centro = useMemo(() => {
    const p = hijosKey ? positions[hijosKey] : null;
    if (!p) return new THREE.Vector3();
    const [x, z] = celdaAMundo(p.c, p.r);
    return new THREE.Vector3(x, 0, z);
  }, [hijosKey, positions]);

  return (
    <>
      <color attach="background" args={[COLOR_FONDO]} />
      <Rig estado={estado} abierta={!!abiertaKey} positions={positions} />
      <Piso estado={estado} />
      <Arrastre drag={drag} onSoltar={onSoltar} />

      {items.map((it) => (
        <Ficha
          key={it.k}
          k={it.k}
          item={it}
          cell={positions[it.k]}
          drag={drag}
          estado={estado}
          atenuada={!!abiertaKey}
          colorBorde={grupoDe[it.k] ? COLOR_ACENTO : COLOR_BORDE}
          onDown={onDown}
        />
      ))}

      {hijos.map((h, i) => (
        <Hijo key={`${hijosKey}-${h.path}`} hijo={h} indice={i} total={hijos.length} estado={estado} centro={centro} onIr={onIr} />
      ))}

      {grupos.map((g) => {
        const pts = g.miembros.map((k) => positions[k]).filter(Boolean);
        const c = pts.reduce((a, p) => a + p.c, 0) / pts.length;
        const r = pts.reduce((a, p) => a + p.r, 0) / pts.length;
        // El título va centrado sobre el grupo pero por encima de su fila superior,
        // para que no tape las fichas.
        const [x] = celdaAMundo(c, r);
        const [, zTope] = celdaAMundo(c, Math.min(...pts.map((p) => p.r)));
        return <TituloGrupo key={g.id} grupo={g} posicion={[x, 0.3, zTope - 1.0]} onTitulo={setTitulo} />;
      })}
    </>
  );
}

export default function TableroScene(props) {
  return (
    <Canvas
      camera={{ position: [0, 14.5, 4.5], fov: FOV, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
      flat
    >
      <Escena {...props} />
    </Canvas>
  );
}
