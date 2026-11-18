import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Edges, Html, RoundedBox, useCursor } from '@react-three/drei';
import { Bloom, EffectComposer } from '@react-three/postprocessing';
import * as THREE from 'three';
import {
  COLS,
  ROWS,
  COLOR_PISO,
  COLOR_PISO_OSCURO,
  celdaAMundo,
  claveCelda,
  mundoACelda,
} from './tableroUtils';

const TAM_FICHA = 0.8;
const ALTO_FICHA = 0.3;
const COLOR_FICHA = '#0c1b2d';
const BORDE = '#6A8899';

const suavizar = (t) => t * t * (3 - 2 * t);

/* ───────────── Piso: baldosas instanciadas con luces en ola ───────────── */

function crearTexturaBaldosa() {
  const c = document.createElement('canvas');
  c.width = c.height = 64;
  const g = c.getContext('2d');
  const grad = g.createRadialGradient(32, 32, 2, 32, 32, 46);
  grad.addColorStop(0, '#ffffff');
  grad.addColorStop(1, '#8a8a8a');
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function Piso({ estado }) {
  const ref = useRef();
  const huecoRef = useRef();
  const textura = useMemo(crearTexturaBaldosa, []);
  const texturaHueco = useMemo(() => {
    const c = document.createElement('canvas');
    c.width = c.height = 128;
    const g = c.getContext('2d');
    const grad = g.createRadialGradient(64, 64, 4, 64, 64, 64);
    grad.addColorStop(0, 'rgba(255,255,255,0.95)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.45)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grad;
    g.fillRect(0, 0, 128, 128);
    return new THREE.CanvasTexture(c);
  }, []);
  const tmp = useMemo(() => new THREE.Object3D(), []);
  const col = useMemo(() => new THREE.Color(), []);
  const azul = useMemo(() => new THREE.Color(COLOR_PISO), []);
  const oscuro = useMemo(() => new THREE.Color(COLOR_PISO_OSCURO), []);
  const baldosas = useMemo(() => {
    const arr = [];
    for (let c = 0; c < COLS; c++) {
      for (let r = 0; r < ROWS; r++) {
        const [x, z] = celdaAMundo(c, r);
        arr.push({ c, r, x, z, clave: claveCelda(c, r), encendida: (c + r) % 2 === 0 });
      }
    }
    return arr;
  }, []);

  useFrame(({ clock }) => {
    const mesh = ref.current;
    if (!mesh) return;
    const t = clock.elapsedTime;
    const e = estado.current;
    const abierta = suavizar(e.open);

    baldosas.forEach((b, i) => {
      const ola = 0.5 + 0.5 * Math.sin(t * 0.9 - (b.c * 0.5 + b.r * 0.35));
      const grupo = e.celdas.get(b.clave);
      const halo = e.halo.get(b.clave);

      if (grupo) {
        col.copy(grupo.color).multiplyScalar(0.8 + 0.35 * ola);
      } else if (b.encendida) {
        col.copy(azul).multiplyScalar(0.5 + 0.7 * ola);
      } else {
        col.copy(oscuro).multiplyScalar(0.8 + 0.4 * ola);
      }
      if (!grupo && halo) {
        col.lerp(halo.color, halo.peso * 0.55);
        col.multiplyScalar(1 + halo.peso * 0.5 * (0.5 + ola));
      }

      // Efecto "el tablero se parte": las baldosas cercanas se abren hacia afuera
      let x = b.x;
      let z = b.z;
      let y = 0;
      let escala = 0.94;
      let giro = 0;
      if (abierta > 0.001) {
        const dx = b.x - e.cx;
        const dz = b.z - e.cz;
        const d = Math.hypot(dx, dz) || 0.0001;
        const k = Math.max(0, 1 - d / 5) * abierta;
        const empuje = k * k * 2.2 + (d < 1.7 ? abierta * (1.7 - d) * 0.6 : 0);
        x += (dx / d) * empuje;
        z += (dz / d) * empuje;
        y = -k * 0.35;
        giro = k * (b.c % 2 ? 0.35 : -0.35);
        if (d < 1.5) escala *= 1 - abierta * 0.75;
        col.multiplyScalar(1 - k * 0.6);
      }
      tmp.position.set(x, y, z);
      tmp.rotation.set(-Math.PI / 2, 0, giro);
      tmp.scale.set(escala, escala, 1);
      tmp.updateMatrix();
      mesh.setMatrixAt(i, tmp.matrix);
      mesh.setColorAt(i, col);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;

    const hueco = huecoRef.current;
    if (hueco) {
      hueco.position.set(e.cx, -0.45, e.cz);
      hueco.scale.setScalar(Math.max(0.0001, abierta * 2.6));
      hueco.material.color.copy(e.colorAbierta).multiplyScalar(0.95 + 0.25 * Math.sin(t * 2));
      hueco.material.opacity = abierta;
      hueco.visible = abierta > 0.01;
    }
  });

  return (
    <group>
      <instancedMesh ref={ref} args={[undefined, undefined, baldosas.length]}>
        <planeGeometry args={[1, 1]} />
        <meshBasicMaterial map={textura} toneMapped={false} />
      </instancedMesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.6, 0]}>
        <planeGeometry args={[60, 60]} />
        <meshBasicMaterial color="#02060c" />
      </mesh>
      <mesh ref={huecoRef} rotation={[-Math.PI / 2, 0, 0]} visible={false}>
        <circleGeometry args={[1, 48]} />
        <meshBasicMaterial map={texturaHueco} transparent depthWrite={false} toneMapped={false} />
      </mesh>
    </group>
  );
}

/* ───────────── Cámara: paralaje suave y zoom al abrir una ficha ───────────── */

function Rig({ estado, abierta }) {
  const { camera, pointer } = useThree();
  const mira = useMemo(() => new THREE.Vector3(), []);
  const pos = useMemo(() => new THREE.Vector3(), []);
  useFrame((_, dt) => {
    const e = estado.current;
    e.open = THREE.MathUtils.damp(e.open, abierta ? 1 : 0, 3.2, Math.min(dt, 0.05));
    const o = suavizar(e.open);
    const baseX = pointer.x * 0.7;
    const baseY = 10.5;
    const baseZ = 9.8 - pointer.y * 0.5;
    pos.set(
      THREE.MathUtils.lerp(baseX, e.cx, o),
      THREE.MathUtils.lerp(baseY, 6.6, o),
      THREE.MathUtils.lerp(baseZ, e.cz + 5.4, o)
    );
    mira.set(THREE.MathUtils.lerp(0, e.cx, o), 0, THREE.MathUtils.lerp(0, e.cz, o));
    camera.position.lerp(pos, 0.2);
    camera.lookAt(mira);
  });
  return null;
}

/* ───────────── Fichas ───────────── */

function EtiquetaFicha({ Icon, label, subtitulo }) {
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
        color: 'white',
        fontFamily: "'Montserrat', sans-serif",
        textAlign: 'center',
        pointerEvents: 'none',
        userSelect: 'none',
      }}
    >
      {Icon && <Icon size={34} />}
      <div style={{ fontSize: 17, fontWeight: 700, lineHeight: 1.1, padding: '0 4px' }}>{label}</div>
      {subtitulo && <div style={{ fontSize: 12, opacity: 0.6 }}>{subtitulo}</div>}
    </div>
  );
}

function CuerpoFicha({ item, colorBorde, hover, subtitulo }) {
  return (
    <>
      <RoundedBox args={[TAM_FICHA, ALTO_FICHA, TAM_FICHA]} radius={0.07} smoothness={4} position={[0, ALTO_FICHA / 2, 0]}>
        <meshStandardMaterial color={hover ? '#13304d' : COLOR_FICHA} metalness={0.35} roughness={0.3} />
        <Edges color={colorBorde} threshold={20} />
      </RoundedBox>
      <Html
        transform
        position={[0, ALTO_FICHA + 0.012, 0]}
        rotation={[-Math.PI / 2, 0, 0]}
        scale={0.26}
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
    const radio = 2.1;
    const abanico = Math.min(Math.PI * 1.5, 0.9 * total);
    const a0 = -Math.PI / 2 - abanico / 2; // abre hacia adelante (zona de la cámara) y arriba
    const ang = total === 1 ? Math.PI / 2 : a0 + (abanico * indice) / (total - 1) + Math.PI;
    return new THREE.Vector3(Math.cos(ang) * radio, 0, Math.sin(ang) * radio * 0.8);
  }, [indice, total]);

  useFrame(({ clock }) => {
    const g = ref.current;
    if (!g) return;
    const e = estado.current;
    const retraso = indice * 0.12;
    const p = THREE.MathUtils.clamp((e.open - retraso) / (1 - retraso * 0.9), 0, 1);
    const ease = 1 - Math.pow(1 - p, 3);
    const hop = Math.sin(Math.min(1, p * 1.15) * Math.PI) * 1.3 * (1 - p * 0.3);
    g.position.set(
      centro.x + destino.x * ease,
      0.05 + hop + (hover ? 0.08 : 0) + Math.sin(clock.elapsedTime * 1.5 + indice) * 0.015 * p,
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
      <CuerpoFicha item={{ ...hijo, Icon: null }} colorBorde="#BEE3DB" hover={hover} />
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
    color: 'white',
    border: `1px solid ${grupo.color}`,
    boxShadow: `0 0 18px ${grupo.color}66`,
    background: 'rgba(5,12,22,0.78)',
    backdropFilter: 'blur(8px)',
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
            style={{ ...base, cursor: 'pointer', opacity: grupo.titulo ? 1 : 0.75, fontWeight: grupo.titulo ? 700 : 500 }}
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
    halo: new Map(),
    open: 0,
    cx: 0,
    cz: 0,
    abiertaKey: null,
    colorAbierta: new THREE.Color('#2fb2ff'),
  });

  const porClave = useMemo(() => Object.fromEntries(items.map((it) => [it.k, it])), [items]);
  const grupoDe = useMemo(() => {
    const m = {};
    grupos.forEach((g) => g.miembros.forEach((k) => (m[k] = g)));
    return m;
  }, [grupos]);

  // Mapas de celdas iluminadas (grupo + halo alrededor) que lee el piso en cada frame
  useEffect(() => {
    const celdas = new Map();
    const halo = new Map();
    grupos.forEach((g) => {
      const color = new THREE.Color(g.color);
      g.miembros.forEach((k) => {
        const p = positions[k];
        if (p) celdas.set(claveCelda(p.c, p.r), { color });
      });
    });
    grupos.forEach((g) => {
      const color = new THREE.Color(g.color);
      g.miembros.forEach((k) => {
        const p = positions[k];
        if (!p) return;
        for (let dc = -2; dc <= 2; dc++) {
          for (let dr = -2; dr <= 2; dr++) {
            const cl = claveCelda(p.c + dc, p.r + dr);
            if (celdas.has(cl)) continue;
            const peso = Math.max(0, 1 - Math.max(Math.abs(dc), Math.abs(dr)) / 3);
            const previo = halo.get(cl);
            if (!previo || previo.peso < peso) halo.set(cl, { color, peso });
          }
        }
      });
    });
    estado.current.celdas = celdas;
    estado.current.halo = halo;
  }, [grupos, positions]);

  const abrir = (k) => {
    const p = positions[k];
    const [x, z] = celdaAMundo(p.c, p.r);
    estado.current.cx = x;
    estado.current.cz = z;
    estado.current.abiertaKey = k;
    estado.current.colorAbierta.set(grupoDe[k]?.color || COLOR_PISO);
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
      <color attach="background" args={['#02060c']} />
      <ambientLight intensity={0.9} />
      <directionalLight position={[4, 10, 6]} intensity={1.2} />
      <Rig estado={estado} abierta={!!abiertaKey} />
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
          colorBorde={grupoDe[it.k]?.color || BORDE}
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
        const [x, z] = celdaAMundo(c, r);
        return <TituloGrupo key={g.id} grupo={g} posicion={[x, 1.1, z]} onTitulo={setTitulo} />;
      })}

      <EffectComposer multisampling={0}>
        <Bloom mipmapBlur luminanceThreshold={0.85} luminanceSmoothing={0.2} intensity={1.15} />
      </EffectComposer>
    </>
  );
}

export default function TableroScene(props) {
  return (
    <Canvas
      camera={{ position: [0, 10.5, 9.8], fov: 38, near: 0.1, far: 100 }}
      dpr={[1, 2]}
      gl={{ antialias: true }}
    >
      <Escena {...props} />
    </Canvas>
  );
}
