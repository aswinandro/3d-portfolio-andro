import { useMemo, useRef, type MutableRefObject, type ReactNode } from "react";
import { useFrame } from "@react-three/fiber";
import { ContactShadows, useTexture } from "@react-three/drei";
import * as THREE from "three";
import { ASSETS, type SurfaceKey } from "./assets";
import { ROOM, floorY, type SceneShared } from "./layout";
import Developer from "./Developer";
import {
  CityWindow,
  GpuTower,
  Keyboard,
  Laptop,
  Monitor,
  Mouse,
  Mug,
  OfficeChair,
  Prop,
  ServerRack,
  WallScreen,
  Whiteboard,
  type ScreenRegistry,
} from "./Equipment";

/* ───────────── Surfaces ───────────── */

const useSurface = (key: SurfaceKey, repeat: [number, number], tint?: string) => {
  const base = ASSETS.textures[key];
  const [map, normalMap, roughnessMap] = useTexture([`${base}_diff.webp`, `${base}_nor.webp`, `${base}_rough.webp`]);
  return useMemo(() => {
    const clones = [map, normalMap, roughnessMap].map((t) => {
      const c = t.clone();
      c.wrapS = c.wrapT = THREE.RepeatWrapping;
      c.repeat.set(...repeat);
      c.anisotropy = 8;
      c.needsUpdate = true;
      return c;
    });
    clones[0].colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({
      map: clones[0],
      normalMap: clones[1],
      roughnessMap: clones[2],
      color: tint ?? "#ffffff",
      normalScale: new THREE.Vector2(0.8, 0.8),
    });
  }, [map, normalMap, roughnessMap, repeat, tint]);
};

const paint = (color: string, roughness = 0.88) => new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 });

const slabMat = paint("#1a1b1f", 0.8);

type ShellProps = {
  floor: THREE.Material;
  back: THREE.Material;
  left: THREE.Material;
  ceiling?: string;
  accent: string;
};

const Shell = ({ floor, back, left, ceiling = "#d9d6d0", accent }: ShellProps) => {
  const { w, d, h, slab } = ROOM;
  const accentMat = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: accent, toneMapped: false });
    m.color.multiplyScalar(2.4);
    return m;
  }, [accent]);
  return (
    <group>
      {/* Floor + structural slab */}
      <mesh rotation-x={-Math.PI / 2} material={floor} receiveShadow>
        <planeGeometry args={[w, d]} />
      </mesh>
      <mesh position={[0, -slab / 2 - 0.001, 0]} material={slabMat}>
        <boxGeometry args={[w + 0.3, slab, d + 0.3]} />
      </mesh>
      {/* Glowing edge line on the open sides */}
      <mesh position={[0, -0.02, d / 2 + 0.152]} material={accentMat}>
        <boxGeometry args={[w + 0.3, 0.025, 0.01]} />
      </mesh>
      <mesh position={[w / 2 + 0.152, -0.02, 0]} material={accentMat}>
        <boxGeometry args={[0.01, 0.025, d + 0.3]} />
      </mesh>
      {/* Walls */}
      <mesh position={[0, h / 2, -d / 2]} material={back} receiveShadow>
        <planeGeometry args={[w, h]} />
      </mesh>
      <mesh position={[-w / 2, h / 2, 0]} rotation-y={Math.PI / 2} material={left} receiveShadow>
        <planeGeometry args={[d, h]} />
      </mesh>
      {/* Ceiling */}
      <mesh position={[0, h, 0]} rotation-x={Math.PI / 2}>
        <planeGeometry args={[w, d]} />
        <meshStandardMaterial color={ceiling} roughness={0.95} />
      </mesh>
      {/* Skirting */}
      <mesh position={[0, 0.04, -d / 2 + 0.01]}>
        <boxGeometry args={[w, 0.08, 0.02]} />
        <meshStandardMaterial color="#2b2b2b" roughness={0.6} />
      </mesh>
    </group>
  );
};

/* ───────────── Room frame: visibility + throttled screen repaint ───────────── */

const RoomFrame = ({
  index,
  shared,
  children,
}: {
  index: number;
  shared: MutableRefObject<SceneShared>;
  children: (registry: ScreenRegistry) => ReactNode;
}) => {
  const group = useRef<THREE.Group>(null);
  const registry = useRef([]) as ScreenRegistry;
  const last = useRef(-1);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    const vis = shared.current.visible[index] > 0.001;
    g.visible = vis;
    if (!vis) return;
    const t = clock.getElapsedTime();
    const interval = shared.current.focus[index] > 0.5 ? 1 / 14 : 1 / 3;
    if (t - last.current > interval) {
      last.current = t;
      registry.current.forEach((p) => p.paint(t));
    }
  });

  return (
    <group ref={group} position-y={floorY(index)}>
      {children(registry)}
    </group>
  );
};

const Shadows = () => (
  <ContactShadows position={[0, 0.003, 0]} scale={[ROOM.w, ROOM.d]} opacity={0.55} blur={2.2} far={1.6} resolution={512} frames={1} color="#000000" />
);

/* Common desk setup: desk centred at x, back against the wall */
const DESK_Z = -1.9;
const DESK_TOP = 0.79;

/* ───────────── 01 · Frontend studio ───────────── */

export const FrontendRoom = ({ index, shared }: { index: number; shared: MutableRefObject<SceneShared> }) => {
  const floor = useSurface("parquet", [3, 2.2]);
  const back = useMemo(() => paint("#e8e3db"), []);
  const left = useMemo(() => paint("#ddd6cc"), []);
  return (
    <RoomFrame index={index} shared={shared}>
      {(reg) => (
        <>
          <Shell floor={floor} back={back} left={left} accent="#a855f7" ceiling="#efebe5" />
          <CityWindow position={[-3.49, 1.65, -0.2]} rotationY={Math.PI / 2} width={2.6} height={1.5} tint="#c4b5fd" />
          <Prop name="desk" position={[0.4, 0, DESK_Z]} />
          <Monitor kind="react" registry={reg} position={[0.05, DESK_TOP, DESK_Z - 0.12]} rotationY={0.12} seed={1} glowColor="#c4b5fd" />
          <Monitor kind="preview" registry={reg} position={[0.78, DESK_TOP, DESK_Z - 0.12]} rotationY={-0.12} seed={2} glowColor="#ffffff" />
          <Keyboard position={[0.38, DESK_TOP, DESK_Z + 0.32]} light />
          <Mouse position={[0.78, DESK_TOP, DESK_Z + 0.32]} />
          <Mug position={[-0.32, DESK_TOP, DESK_Z + 0.22]} />
          <Prop name="plant" position={[-0.4, DESK_TOP, DESK_Z - 0.25]} scale={1.3} />
          <Prop name="deskLamp" position={[1.2, DESK_TOP, DESK_Z - 0.15]} rotation={[0, -0.6, 0]} />
          <Prop name="stationery" position={[1.05, DESK_TOP + 0.07, DESK_Z + 0.25]} rotation={[0, -0.3, 0]} />
          <OfficeChair position={[0.38, 0, -1.1]} rotationY={Math.PI} />
          <Developer pose="typing" position={[0.38, 0, -1.15]} rotationY={Math.PI} seed={1} />
          {/* Lounge corner */}
          <Prop name="lounge" position={[-2.3, 0, 1.2]} rotation={[0, 0.9, 0]} />
          <Prop name="ceilingLamp" position={[-2.3, ROOM.h - 1.17, 1.2]} />
          <Prop name="clock" position={[-1.6, 2.35, -2.49]} />
          <pointLight position={[0.4, 2.9, -0.4]} color="#ffe4c7" intensity={9} distance={9} decay={2} />
          <pointLight position={[-2.3, 1.9, 1.2]} color="#ffd29a" intensity={3} distance={4} decay={2} />
          <Shadows />
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 02 · API loft ───────────── */

export const ApiRoom = ({ index, shared }: { index: number; shared: MutableRefObject<SceneShared> }) => {
  const floor = useSurface("concrete", [2.5, 1.8]);
  const back = useSurface("brick", [2.2, 1.1], "#c9b8ac");
  const left = useMemo(() => paint("#3a3d44"), []);
  return (
    <RoomFrame index={index} shared={shared}>
      {(reg) => (
        <>
          <Shell floor={floor} back={back} left={left} accent="#818cf8" ceiling="#2b2d33" />
          <Prop name="desk" position={[0.4, 0, DESK_Z]} />
          <Monitor kind="logs" registry={reg} position={[-0.32, DESK_TOP, DESK_Z - 0.05]} rotationY={0.42} seed={3} glowColor="#93c5fd" />
          <Monitor kind="java" registry={reg} position={[0.4, DESK_TOP, DESK_Z - 0.14]} seed={4} glowColor="#a5b4fc" />
          <Monitor kind="apidocs" registry={reg} position={[1.12, DESK_TOP, DESK_Z - 0.05]} rotationY={-0.42} seed={5} glowColor="#86efac" />
          <Keyboard position={[0.36, DESK_TOP, DESK_Z + 0.3]} />
          <Mouse position={[0.8, DESK_TOP, DESK_Z + 0.3]} />
          <Prop name="thermos" position={[-0.5, DESK_TOP, DESK_Z + 0.25]} />
          <Prop name="notepads" position={[1.15, DESK_TOP, DESK_Z + 0.3]} scale={0.35} rotation={[0, 0.4, 0]} />
          <OfficeChair position={[0.42, 0, -1.1]} rotationY={Math.PI - 0.08} />
          <Developer pose="mouse" position={[0.42, 0, -1.15]} rotationY={Math.PI - 0.08} seed={2} />
          {/* Floating shelf on the brick wall */}
          <mesh position={[-2.0, 1.75, -2.36]} castShadow>
            <boxGeometry args={[1.4, 0.04, 0.26]} />
            <meshStandardMaterial color="#5b4636" roughness={0.6} />
          </mesh>
          <Prop name="books" position={[-2.6, 1.77, -2.36]} />
          <Prop name="plant" position={[-1.5, 1.77, -2.36]} scale={1.2} />
          <Prop name="deskLamp" position={[-0.75, DESK_TOP, DESK_Z - 0.2]} rotation={[0, 0.5, 0]} />
          <pointLight position={[0.4, 2.9, 0]} color="#dbe4ff" intensity={6} distance={9} decay={2} />
          <pointLight position={[-0.75, 1.4, DESK_Z + 0.1]} color="#ffd9a8" intensity={1.6} distance={2.5} decay={2} />
          <Shadows />
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 03 · AI lab ───────────── */

export const AiRoom = ({ index, shared }: { index: number; shared: MutableRefObject<SceneShared> }) => {
  const floor = useSurface("tiles", [2.5, 1.8], "#8d86a3");
  const back = useMemo(() => paint("#1b1724", 0.9), []);
  const left = useMemo(() => paint("#221d2c", 0.9), []);
  const strip = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: "#e879f9", toneMapped: false });
    m.color.multiplyScalar(2.6);
    return m;
  }, []);
  return (
    <RoomFrame index={index} shared={shared}>
      {(reg) => (
        <>
          <Shell floor={floor} back={back} left={left} accent="#e879f9" ceiling="#16121d" />
          {/* LED cove lighting */}
          <mesh position={[0, ROOM.h - 0.05, -ROOM.d / 2 + 0.03]} material={strip}>
            <boxGeometry args={[ROOM.w, 0.02, 0.02]} />
          </mesh>
          <mesh position={[-ROOM.w / 2 + 0.03, ROOM.h - 0.05, 0]} material={strip}>
            <boxGeometry args={[0.02, 0.02, ROOM.d]} />
          </mesh>
          <Whiteboard position={[-1.55, 1.5, -2.46]} />
          <Developer pose="whiteboard" position={[-1.95, 0, -1.72]} rotationY={Math.PI + 0.15} seed={3} />
          <CityWindow position={[-3.49, 1.7, 0.2]} rotationY={Math.PI / 2} width={2.4} height={1.5} tint="#f0abfc" />
          <Prop name="desk" position={[1.55, 0, DESK_Z]} />
          <Monitor kind="chat" registry={reg} position={[1.45, DESK_TOP, DESK_Z - 0.12]} width={1.05} seed={6} glowColor="#f5d0fe" />
          <Laptop kind="python" registry={reg} position={[2.25, DESK_TOP, DESK_Z + 0.2]} rotationY={-0.45} seed={7} />
          <Keyboard position={[1.4, DESK_TOP, DESK_Z + 0.3]} />
          <Mug position={[0.75, DESK_TOP, DESK_Z + 0.25]} />
          <GpuTower position={[0.25, 0, DESK_Z + 0.05]} />
          <OfficeChair position={[1.55, 0, -0.9]} rotationY={Math.PI + 0.6} />
          <pointLight position={[-1.5, 2.8, -0.6]} color="#f5d0fe" intensity={7} distance={7} decay={2} />
          <pointLight position={[1.5, 2.6, 0.5]} color="#c084fc" intensity={4} distance={7} decay={2} />
          <Shadows />
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 04 · Data room ───────────── */

export const DataRoom = ({ index, shared }: { index: number; shared: MutableRefObject<SceneShared> }) => {
  const floor = useSurface("concrete", [2.5, 1.8], "#b7c4c9");
  const back = useMemo(() => paint("#2c3a40"), []);
  const left = useMemo(() => paint("#33434a"), []);
  return (
    <RoomFrame index={index} shared={shared}>
      {(reg) => (
        <>
          <Shell floor={floor} back={back} left={left} accent="#22d3ee" ceiling="#263136" />
          {/* Archive shelving */}
          {[0.6, -0.6].map((z, i) => (
            <group key={z}>
              <Prop name="shelves" position={[-3.15, 0, z]} rotation={[0, Math.PI / 2, 0]} scale={0.1} />
              {[0.42, 0.95, 1.48].map((y, j) => (
                <Prop key={y} name="books" position={[-3.15, y + 0.02, z + 0.3 - ((i + j) % 2) * 0.1]} rotation={[0, Math.PI / 2, 0]} />
              ))}
            </group>
          ))}
          <WallScreen kind="dashboard" registry={reg} position={[0.45, 2.05, -2.46]} width={1.7} seed={8} glowColor="#67e8f9" />
          <Prop name="desk" position={[0.4, 0, DESK_Z + 0.2]} />
          <Monitor kind="sql" registry={reg} position={[0.05, DESK_TOP, DESK_Z + 0.08]} rotationY={0.14} seed={9} glowColor="#a5f3fc" />
          <Monitor kind="dashboard" registry={reg} position={[0.78, DESK_TOP, DESK_Z + 0.08]} rotationY={-0.14} seed={10} glowColor="#86efac" />
          <Keyboard position={[0.38, DESK_TOP, DESK_Z + 0.5]} />
          <Mouse position={[0.8, DESK_TOP, DESK_Z + 0.5]} />
          <Prop name="thermos" position={[-0.4, DESK_TOP, DESK_Z + 0.35]} />
          <OfficeChair position={[0.38, 0, -0.9]} rotationY={Math.PI} />
          <Developer pose="typing" position={[0.38, 0, -0.95]} rotationY={Math.PI} seed={4} lookYaw={0.15} />
          <Prop name="fluorescent" position={[0.4, ROOM.h - 0.002, -0.4]} rotation={[Math.PI, 0, 0]} scale={1.4} />
          <pointLight position={[0.4, 2.85, -0.4]} color="#e0f7ff" intensity={7} distance={8} decay={2} />
          <Shadows />
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 05 · Server room / NOC ───────────── */

export const DevOpsRoom = ({ index, shared }: { index: number; shared: MutableRefObject<SceneShared> }) => {
  const floor = useSurface("tiles", [3.5, 2.5], "#9aa3a0");
  const back = useMemo(() => paint("#1d2321"), []);
  const left = useMemo(() => paint("#232a28"), []);
  return (
    <RoomFrame index={index} shared={shared}>
      {(reg) => (
        <>
          <Shell floor={floor} back={back} left={left} accent="#34d399" ceiling="#1a1f1d" />
          {[-1.75, -1.1, -0.45, 0.2, 0.85].map((z, i) => (
            <ServerRack key={z} position={[-2.9, 0, z]} rotationY={Math.PI / 2} seed={i} />
          ))}
          {/* Cable tray */}
          <mesh position={[-2.9, 2.3, -0.45]}>
            <boxGeometry args={[0.4, 0.06, 3.4]} />
            <meshStandardMaterial color="#3d4542" roughness={0.6} metalness={0.7} />
          </mesh>
          <WallScreen kind="pipeline" registry={reg} position={[1.25, 1.85, -2.46]} width={2.3} seed={11} glowColor="#6ee7b7" />
          <Prop name="desk" position={[1.25, 0, -0.95]} />
          <Monitor kind="cluster" registry={reg} position={[0.88, DESK_TOP, -1.05]} rotationY={0.12} seed={12} glowColor="#67e8f9" />
          <Monitor kind="terraform" registry={reg} position={[1.62, DESK_TOP, -1.05]} rotationY={-0.12} seed={13} glowColor="#6ee7b7" />
          <Keyboard position={[1.24, DESK_TOP, -0.62]} />
          <Mouse position={[1.66, DESK_TOP, -0.62]} />
          <Mug position={[0.6, DESK_TOP, -0.6]} />
          <OfficeChair position={[1.24, 0, -0.18]} rotationY={Math.PI} />
          <Developer pose="glance" position={[1.24, 0, -0.22]} rotationY={Math.PI} seed={5} lookYaw={0} />
          {[-1.6, 1.2].map((x) => (
            <Prop key={x} name="fluorescent" position={[x, ROOM.h - 0.002, -0.6]} rotation={[Math.PI, 0, 0]} scale={1.4} />
          ))}
          <Prop name="camera" position={[-3.3, 2.85, 2.1]} rotation={[0, 2.4, 0]} />
          <pointLight position={[-1.6, 2.8, -0.6]} color="#e8fff5" intensity={9} distance={8} decay={2} />
          <pointLight position={[1.2, 2.8, -0.2]} color="#e8fff5" intensity={9} distance={8} decay={2} />
          <pointLight position={[-2.0, 1.2, -0.45]} color="#34d399" intensity={2.5} distance={3.5} decay={2} />
          <Shadows />
        </>
      )}
    </RoomFrame>
  );
};
