import { useEffect, useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { RoundedBox, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { ASSETS, type PropKey } from "./assets";
import { ScreenPainter, type ScreenKind } from "./screens";

type Vec3 = [number, number, number];

/* ───────────── Shared materials ───────────── */

const M = {
  bezel: new THREE.MeshStandardMaterial({ color: "#0c0d10", roughness: 0.35, metalness: 0.6 }),
  alu: new THREE.MeshStandardMaterial({ color: "#a7abb3", roughness: 0.3, metalness: 0.9 }),
  darkAlu: new THREE.MeshStandardMaterial({ color: "#2a2d33", roughness: 0.35, metalness: 0.85 }),
  keycap: new THREE.MeshStandardMaterial({ color: "#1c1d21", roughness: 0.7, metalness: 0.05 }),
  keycapLight: new THREE.MeshStandardMaterial({ color: "#e7e5e4", roughness: 0.65 }),
  fabric: new THREE.MeshStandardMaterial({ color: "#1d1f24", roughness: 0.95 }),
  mesh: new THREE.MeshStandardMaterial({ color: "#26282e", roughness: 0.85, metalness: 0.1 }),
  plastic: new THREE.MeshStandardMaterial({ color: "#121316", roughness: 0.5, metalness: 0.2 }),
  ceramic: new THREE.MeshStandardMaterial({ color: "#f4f1ec", roughness: 0.25 }),
  coffee: new THREE.MeshStandardMaterial({ color: "#3b2414", roughness: 0.15 }),
  rack: new THREE.MeshStandardMaterial({ color: "#14161a", roughness: 0.55, metalness: 0.7 }),
  rackFace: new THREE.MeshStandardMaterial({ color: "#2b2f37", roughness: 0.4, metalness: 0.75 }),
  board: new THREE.MeshStandardMaterial({ color: "#f5f5f2", roughness: 0.18, metalness: 0.0 }),
  glass: new THREE.MeshPhysicalMaterial({ color: "#0a0a0f", roughness: 0.05, metalness: 0.2, transmission: 0, opacity: 0.55, transparent: true }),
};

/* ───────────── GLTF props ───────────── */

export const Prop = ({
  name,
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
}: {
  name: PropKey;
  position?: Vec3;
  rotation?: Vec3;
  scale?: number | Vec3;
}) => {
  const { scene } = useGLTF(ASSETS.props[name]);
  const obj = useMemo(() => {
    const c = scene.clone(true);
    c.traverse((o) => {
      const m = o as THREE.Mesh;
      if (m.isMesh) {
        m.castShadow = true;
        m.receiveShadow = true;
      }
    });
    return c;
  }, [scene]);
  return <primitive object={obj} position={position} rotation={rotation} scale={scale} />;
};

Object.values(ASSETS.props).forEach((p) => useGLTF.preload(p));

/* ───────────── Screens ───────────── */

/** Registry so a room can repaint its screens only while visible. */
export type ScreenRegistry = { current: ScreenPainter[] };

const useScreen = (kind: ScreenKind, registry: ScreenRegistry, seed: number) => {
  const painter = useMemo(() => new ScreenPainter(kind, seed), [kind, seed]);
  useEffect(() => {
    registry.current.push(painter);
    return () => {
      registry.current = registry.current.filter((p) => p !== painter);
      painter.dispose();
    };
  }, [painter, registry]);
  return painter.texture;
};

const screenMaterial = (map: THREE.Texture, glow = 1.35) => {
  const m = new THREE.MeshBasicMaterial({ map, toneMapped: false });
  m.color.setScalar(glow); // > 1 so bloom picks up the screen
  return m;
};

export const Monitor = ({
  kind,
  registry,
  position,
  rotationY = 0,
  width = 0.64,
  seed = 0,
  glowColor = "#8ab4ff",
  light = true,
}: {
  kind: ScreenKind;
  registry: ScreenRegistry;
  position: Vec3;
  rotationY?: number;
  width?: number;
  seed?: number;
  glowColor?: string;
  light?: boolean;
}) => {
  const tex = useScreen(kind, registry, seed);
  const h = width * 0.625;
  const mat = useMemo(() => screenMaterial(tex), [tex]);
  return (
    <group position={position} rotation-y={rotationY}>
      {/* Stand */}
      <mesh position={[0, 0.005, -0.04]} material={M.alu} castShadow receiveShadow>
        <boxGeometry args={[0.24, 0.01, 0.18]} />
      </mesh>
      <mesh position={[0, 0.13, -0.08]} rotation-x={-0.12} material={M.alu} castShadow>
        <boxGeometry args={[0.06, 0.26, 0.02]} />
      </mesh>
      {/* Panel */}
      <group position={[0, 0.16 + h / 2, -0.06]} rotation-x={-0.04}>
        <RoundedBox args={[width + 0.02, h + 0.02, 0.022]} radius={0.008} smoothness={2} material={M.bezel} castShadow />
        <mesh position={[0, 0, 0.0115]} material={mat}>
          <planeGeometry args={[width, h]} />
        </mesh>
      </group>
      {light && <pointLight position={[0, 0.16 + h / 2, 0.45]} color={glowColor} intensity={0.9} distance={2.2} decay={2} />}
    </group>
  );
};

/** Large wall-mounted display (NOC dashboards, whiteboards in glass rooms, etc.). */
export const WallScreen = ({
  kind,
  registry,
  position,
  rotationY = 0,
  width = 1.8,
  seed = 0,
  glowColor = "#7dd3fc",
}: {
  kind: ScreenKind;
  registry: ScreenRegistry;
  position: Vec3;
  rotationY?: number;
  width?: number;
  seed?: number;
  glowColor?: string;
}) => {
  const tex = useScreen(kind, registry, seed);
  const h = width * 0.625;
  const mat = useMemo(() => screenMaterial(tex, 1.2), [tex]);
  return (
    <group position={position} rotation-y={rotationY}>
      <RoundedBox args={[width + 0.04, h + 0.04, 0.05]} radius={0.01} smoothness={2} material={M.bezel} />
      <mesh position={[0, 0, 0.026]} material={mat}>
        <planeGeometry args={[width, h]} />
      </mesh>
      <pointLight position={[0, 0, 0.9]} color={glowColor} intensity={2.2} distance={4} decay={2} />
    </group>
  );
};

/* ───────────── Desk hardware ───────────── */

const keyGeo = new THREE.BoxGeometry(1, 1, 1);

export const Keyboard = ({ position, rotationY = 0, light = false }: { position: Vec3; rotationY?: number; light?: boolean }) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const keys = useMemo(() => {
    const out: { x: number; z: number; w: number }[] = [];
    const u = 0.0185;
    for (let r = 0; r < 5; r++) {
      let x = -0.19 + (r % 2) * 0.005;
      const cols = r === 4 ? 0 : 14;
      for (let c = 0; c < cols; c++) {
        out.push({ x: x + u / 2, z: -0.045 + r * 0.0195, w: u * 0.86 });
        x += u;
      }
    }
    out.push({ x: -0.02, z: -0.045 + 4 * 0.0195, w: 0.11 }); // space bar
    [-0.16, -0.135, 0.07, 0.095, 0.12].forEach((x) => out.push({ x, z: -0.045 + 4 * 0.0195, w: 0.016 }));
    return out;
  }, []);

  useEffect(() => {
    const m = new THREE.Matrix4();
    keys.forEach((k, i) => {
      m.makeScale(k.w, 0.008, 0.0165).setPosition(k.x, 0.013, k.z);
      ref.current!.setMatrixAt(i, m);
    });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [keys]);

  return (
    <group position={position} rotation-y={rotationY}>
      <RoundedBox args={[0.42, 0.012, 0.13]} radius={0.004} smoothness={2} position={[-0.015, 0.006, 0]} material={M.darkAlu} castShadow receiveShadow />
      <instancedMesh ref={ref} args={[keyGeo, light ? M.keycapLight : M.keycap, keys.length]} castShadow />
    </group>
  );
};

export const Mouse = ({ position }: { position: Vec3 }) => (
  <group position={position}>
    <mesh position={[0, 0.003, 0]} receiveShadow>
      <boxGeometry args={[0.26, 0.003, 0.21]} />
      <meshStandardMaterial color="#17181c" roughness={0.95} />
    </mesh>
    <mesh position={[0, 0.016, 0]} scale={[0.032, 0.016, 0.055]} material={M.plastic} castShadow>
      <sphereGeometry args={[1, 24, 16]} />
    </mesh>
  </group>
);

export const Mug = ({ position }: { position: Vec3 }) => (
  <group position={position}>
    <mesh position={[0, 0.048, 0]} material={M.ceramic} castShadow>
      <cylinderGeometry args={[0.04, 0.036, 0.096, 24]} />
    </mesh>
    <mesh position={[0, 0.088, 0]} rotation-x={-Math.PI / 2} material={M.coffee}>
      <circleGeometry args={[0.036, 24]} />
    </mesh>
    <mesh position={[0.045, 0.05, 0]} material={M.ceramic}>
      <torusGeometry args={[0.022, 0.006, 8, 16, Math.PI]} />
    </mesh>
  </group>
);

export const Laptop = ({ position, rotationY = 0, kind, registry, seed = 0 }: { position: Vec3; rotationY?: number; kind: ScreenKind; registry: ScreenRegistry; seed?: number }) => {
  const tex = useScreen(kind, registry, seed);
  const mat = useMemo(() => screenMaterial(tex, 1.2), [tex]);
  return (
    <group position={position} rotation-y={rotationY}>
      <RoundedBox args={[0.32, 0.012, 0.22]} radius={0.004} smoothness={2} position={[0, 0.006, 0]} material={M.alu} castShadow />
      <group position={[0, 0.012, -0.11]} rotation-x={-0.28}>
        <RoundedBox args={[0.32, 0.21, 0.008]} radius={0.004} smoothness={2} position={[0, 0.105, 0]} material={M.alu} castShadow />
        <mesh position={[0, 0.107, 0.0045]} material={mat}>
          <planeGeometry args={[0.29, 0.18]} />
        </mesh>
      </group>
    </group>
  );
};

/* ───────────── Office chair ───────────── */

export const OfficeChair = ({ position, rotationY = 0 }: { position: Vec3; rotationY?: number }) => (
  <group position={position} rotation-y={rotationY}>
    {/* Star base */}
    {Array.from({ length: 5 }, (_, i) => {
      const a = (i / 5) * Math.PI * 2;
      return (
        <group key={i} rotation-y={a}>
          <mesh position={[0, 0.075, 0.17]} rotation-x={0.08} material={M.plastic} castShadow>
            <boxGeometry args={[0.05, 0.03, 0.34]} />
          </mesh>
          <mesh position={[0, 0.03, 0.33]} material={M.plastic}>
            <sphereGeometry args={[0.028, 12, 10]} />
          </mesh>
        </group>
      );
    })}
    <mesh position={[0, 0.25, 0]} material={M.alu} castShadow>
      <cylinderGeometry args={[0.025, 0.03, 0.34, 16]} />
    </mesh>
    {/* Seat */}
    <RoundedBox args={[0.5, 0.08, 0.48]} radius={0.035} smoothness={3} position={[0, 0.45, 0.02]} material={M.fabric} castShadow receiveShadow />
    {/* Back */}
    <group position={[0, 0.5, -0.22]} rotation-x={-0.12}>
      <mesh position={[0, 0.06, 0]} material={M.plastic}>
        <boxGeometry args={[0.06, 0.16, 0.03]} />
      </mesh>
      <RoundedBox args={[0.46, 0.58, 0.05]} radius={0.04} smoothness={3} position={[0, 0.4, 0]} material={M.mesh} castShadow />
    </group>
    {/* Armrests */}
    {[-1, 1].map((s) => (
      <group key={s} position={[s * 0.27, 0, 0.02]}>
        <mesh position={[0, 0.55, -0.02]} material={M.plastic}>
          <boxGeometry args={[0.03, 0.16, 0.03]} />
        </mesh>
        <RoundedBox args={[0.06, 0.025, 0.24]} radius={0.01} smoothness={2} position={[0, 0.64, 0.02]} material={M.plastic} castShadow />
      </group>
    ))}
  </group>
);

/* ───────────── Server rack with blinking LEDs ───────────── */

export const ServerRack = ({ position, rotationY = 0, seed = 0, units = 14 }: { position: Vec3; rotationY?: number; seed?: number; units?: number }) => {
  const leds = useRef<THREE.InstancedMesh>(null);
  const count = units * 6;
  const phases = useMemo(() => Array.from({ length: count }, () => Math.random()), [count]);
  const colors = useMemo(() => {
    const green = new THREE.Color("#22ff88").multiplyScalar(6);
    const blue = new THREE.Color("#38bdf8").multiplyScalar(6);
    const amber = new THREE.Color("#fbbf24").multiplyScalar(6);
    return { green, blue, amber, off: new THREE.Color("#0a0f0c") };
  }, []);
  const tmpC = useMemo(() => new THREE.Color(), []);

  useEffect(() => {
    const m = new THREE.Matrix4();
    for (let u = 0; u < units; u++) {
      for (let i = 0; i < 6; i++) {
        m.makeScale(0.011, 0.011, 0.004).setPosition(-0.2 + i * 0.022, 0.14 + u * 0.125, 0.512);
        leds.current!.setMatrixAt(u * 6 + i, m);
      }
    }
    leds.current!.instanceMatrix.needsUpdate = true;
  }, [units]);

  useFrame(({ clock }) => {
    const mesh = leds.current;
    if (!mesh) return;
    const t = clock.getElapsedTime() + seed * 5;
    for (let i = 0; i < count; i++) {
      const p = phases[i];
      const on = p < 0.55 ? Math.sin(t * (8 + p * 30) + p * 50) > 0.1 : p < 0.85 ? 1 : Math.sin(t * 1.5 + p * 20) > 0.7 ? 1 : 0;
      const base = p < 0.55 ? colors.green : p < 0.85 ? colors.blue : colors.amber;
      tmpC.copy(on ? base : colors.off);
      mesh.setColorAt(i, tmpC);
    }
    mesh.instanceColor!.needsUpdate = true;
  });

  return (
    <group position={position} rotation-y={rotationY}>
      <mesh position={[0, 1.0, 0]} material={M.rack} castShadow receiveShadow>
        <boxGeometry args={[0.62, 2.0, 1.0]} />
      </mesh>
      {Array.from({ length: units }, (_, u) => (
        <group key={u} position={[0, 0.14 + u * 0.125, 0.5]}>
          <mesh material={M.rackFace}>
            <boxGeometry args={[0.56, 0.1, 0.02]} />
          </mesh>
          {/* vent slots */}
          <mesh position={[0.12, 0, 0.011]}>
            <planeGeometry args={[0.26, 0.05]} />
            <meshStandardMaterial color="#090a0c" roughness={0.9} />
          </mesh>
        </group>
      ))}
      <instancedMesh ref={leds} args={[keyGeo, undefined, count]}>
        <meshBasicMaterial toneMapped={false} />
      </instancedMesh>
      {/* Smoked glass door */}
      <mesh position={[0, 1.0, 0.535]} material={M.glass}>
        <planeGeometry args={[0.6, 1.96]} />
      </mesh>
    </group>
  );
};

/* ───────────── GPU workstation (AI lab) ───────────── */

export const GpuTower = ({ position, rotationY = 0, color = "#e879f9" }: { position: Vec3; rotationY?: number; color?: string }) => {
  const fans = useRef<THREE.Group>(null);
  const ring = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color, toneMapped: false });
    m.color.multiplyScalar(2.2);
    return m;
  }, [color]);
  useFrame((_, dt) => fans.current?.children.forEach((f) => (f.rotation.z += dt * 9)));
  return (
    <group position={position} rotation-y={rotationY}>
      <RoundedBox args={[0.24, 0.52, 0.5]} radius={0.015} smoothness={2} position={[0, 0.26, 0]} material={M.rack} castShadow />
      <mesh position={[0.121, 0.27, 0]} rotation-y={Math.PI / 2} material={M.glass}>
        <planeGeometry args={[0.46, 0.46]} />
      </mesh>
      <group ref={fans} position={[0, 0, 0.251]}>
        {[0.15, 0.3, 0.45].map((y) => (
          <group key={y} position={[0, y, 0]}>
            <mesh material={ring}>
              <torusGeometry args={[0.055, 0.006, 8, 32]} />
            </mesh>
            {[0, 1, 2, 3, 4].map((b) => (
              <mesh key={b} rotation-z={(b / 5) * Math.PI * 2} position={[0, 0, -0.002]} material={M.plastic}>
                <boxGeometry args={[0.012, 0.09, 0.002]} />
              </mesh>
            ))}
          </group>
        ))}
      </group>
      <pointLight position={[0, 0.3, 0.4]} color={color} intensity={1.2} distance={1.8} />
    </group>
  );
};

/* ───────────── Whiteboard with a RAG architecture sketch ───────────── */

export const Whiteboard = ({ position, rotationY = 0 }: { position: Vec3; rotationY?: number }) => {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 640;
    const g = c.getContext("2d")!;
    g.fillStyle = "#fbfbf8";
    g.fillRect(0, 0, 1024, 640);
    g.lineWidth = 5;
    g.lineCap = "round";
    g.font = '600 34px "Comic Sans MS", "Marker Felt", "Segoe Print", cursive';
    const box = (x: number, y: number, w: number, label: string, col: string) => {
      g.strokeStyle = col;
      g.beginPath();
      g.roundRect(x, y, w, 90, 14);
      g.stroke();
      g.fillStyle = col;
      g.fillText(label, x + 22, y + 58);
    };
    const arrow = (x1: number, y1: number, x2: number, y2: number, col: string) => {
      g.strokeStyle = col;
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      const a = Math.atan2(y2 - y1, x2 - x1);
      g.lineTo(x2 - 22 * Math.cos(a - 0.4), y2 - 22 * Math.sin(a - 0.4));
      g.moveTo(x2, y2);
      g.lineTo(x2 - 22 * Math.cos(a + 0.4), y2 - 22 * Math.sin(a + 0.4));
      g.stroke();
    };
    g.fillStyle = "#1f2937";
    g.font = '700 44px "Comic Sans MS", "Marker Felt", cursive';
    g.fillText("RAG v2 ✓", 60, 80);
    g.font = '600 34px "Comic Sans MS", "Marker Felt", cursive';
    box(60, 140, 200, "Query", "#2563eb");
    box(390, 140, 250, "Embed", "#7c3aed");
    box(760, 140, 210, "pgvector", "#0891b2");
    box(390, 330, 250, "Re-rank", "#7c3aed");
    box(390, 500, 250, "LLM", "#db2777");
    box(760, 500, 210, "Answer", "#16a34a");
    arrow(262, 185, 385, 185, "#374151");
    arrow(642, 185, 755, 185, "#374151");
    arrow(865, 232, 600, 330, "#374151");
    arrow(515, 422, 515, 495, "#374151");
    arrow(642, 545, 755, 545, "#374151");
    g.fillStyle = "#dc2626";
    g.fillText("top-k = 5", 80, 330);
    g.fillText("evals ≥ 0.9", 80, 390);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.anisotropy = 8;
    return t;
  }, []);
  return (
    <group position={position} rotation-y={rotationY}>
      <RoundedBox args={[1.86, 1.18, 0.03]} radius={0.01} smoothness={2} material={M.alu} />
      <mesh position={[0, 0, 0.016]}>
        <planeGeometry args={[1.8, 1.12]} />
        <meshStandardMaterial map={tex} roughness={0.2} />
      </mesh>
      <mesh position={[0, -0.6, 0.05]} material={M.alu}>
        <boxGeometry args={[1.2, 0.02, 0.07]} />
      </mesh>
    </group>
  );
};

/* ───────────── Night city window ───────────── */

export const CityWindow = ({ position, rotationY = 0, width = 2.2, height = 1.6, tint = "#a78bfa" }: { position: Vec3; rotationY?: number; width?: number; height?: number; tint?: string }) => {
  const tex = useMemo(() => {
    const c = document.createElement("canvas");
    c.width = 1024;
    c.height = 640;
    const g = c.getContext("2d")!;
    const sky = g.createLinearGradient(0, 0, 0, 640);
    sky.addColorStop(0, "#05060c");
    sky.addColorStop(0.65, "#141028");
    sky.addColorStop(1, "#2a1846");
    g.fillStyle = sky;
    g.fillRect(0, 0, 1024, 640);
    let x = 0;
    while (x < 1024) {
      const w = 40 + Math.random() * 90;
      const h = 160 + Math.random() * 360;
      g.fillStyle = `rgb(${10 + Math.random() * 10},${10 + Math.random() * 10},${20 + Math.random() * 16})`;
      g.fillRect(x, 640 - h, w, h);
      for (let wy = 640 - h + 10; wy < 630; wy += 14)
        for (let wx = x + 6; wx < x + w - 6; wx += 10)
          if (Math.random() < 0.28) {
            g.fillStyle = Math.random() < 0.8 ? "#ffd89a" : "#9ad1ff";
            g.globalAlpha = 0.4 + Math.random() * 0.6;
            g.fillRect(wx, wy, 4, 6);
            g.globalAlpha = 1;
          }
      x += w + 4;
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  }, []);
  const mat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false });
    m.color.set(tint).lerp(new THREE.Color("#ffffff"), 0.7);
    return m;
  }, [tex, tint]);
  return (
    <group position={position} rotation-y={rotationY}>
      <mesh material={mat}>
        <planeGeometry args={[width, height]} />
      </mesh>
      {/* Mullions */}
      {[-1, 0, 1].map((i) => (
        <mesh key={i} position={[(i * width) / 2, 0, 0.02]} material={M.darkAlu}>
          <boxGeometry args={[0.05, height + 0.05, 0.05]} />
        </mesh>
      ))}
      {[-1, 1].map((i) => (
        <mesh key={i} position={[0, (i * height) / 2, 0.02]} material={M.darkAlu}>
          <boxGeometry args={[width + 0.05, 0.05, 0.05]} />
        </mesh>
      ))}
    </group>
  );
};
