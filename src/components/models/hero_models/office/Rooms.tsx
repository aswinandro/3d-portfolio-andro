import { useMemo, useRef, type MutableRefObject, type ReactNode } from "react";
import { useFrame, useLoader, type ThreeElements } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import { ASSETS, type SurfaceKey } from "./assets";
import { ROOM, roomY, type SceneShared } from "./layout";
import { useQuality } from "./quality";
import { RoomContext } from "./roomContext";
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

/* Textures decode off the main thread (ImageBitmap) where supported, and each
   image becomes ONE shared GPU texture — tiling is done in the mesh UVs, so
   rooms that reuse a surface never re-upload it. */
const UA = typeof navigator !== "undefined" ? navigator.userAgent : "";
const isSafari = /^((?!chrome|android).)*safari/i.test(UA);
const ffMatch = UA.match(/Firefox\/(\d+)/);
const canBitmap = typeof createImageBitmap !== "undefined" && !isSafari && !(ffMatch && Number(ffMatch[1]) < 98);
const ImageLoader = (canBitmap ? THREE.ImageBitmapLoader : THREE.TextureLoader) as unknown as typeof THREE.TextureLoader;

const textureCache = new Map<string, THREE.Texture>();
const toTexture = (url: string, src: THREE.Texture | ImageBitmap, srgb: boolean) => {
  let tex = textureCache.get(url);
  if (!tex) {
    tex = src instanceof THREE.Texture ? src : new THREE.Texture(src);
    if (!(src instanceof THREE.Texture)) tex.flipY = false; // already flipped while decoding
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.anisotropy = 4;
    if (srgb) tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    textureCache.set(url, tex);
  }
  return tex;
};

type Surface = { material: THREE.Material; repeat: [number, number] };

const materialCache = new Map<string, THREE.MeshStandardMaterial>();

const useSurface = (key: SurfaceKey, repeat: [number, number], tint?: string): Surface => {
  const base = ASSETS.textures[key];
  const urls = [`${base}_diff.webp`, `${base}_nor.webp`, `${base}_rough.webp`];
  const loaded = useLoader(ImageLoader, urls, (loader) => {
    if (canBitmap) (loader as unknown as THREE.ImageBitmapLoader).setOptions({ imageOrientation: "flipY" });
  }) as unknown as (THREE.Texture | ImageBitmap)[];
  return useMemo(() => {
    const id = `${key}|${tint ?? ""}`;
    let material = materialCache.get(id);
    if (!material) {
      material = new THREE.MeshStandardMaterial({
        map: toTexture(urls[0], loaded[0], true),
        normalMap: toTexture(urls[1], loaded[1], false),
        roughnessMap: toTexture(urls[2], loaded[2], false),
        color: tint ?? "#ffffff",
        normalScale: new THREE.Vector2(0.8, 0.8),
      });
      materialCache.set(id, material);
    }
    return { material, repeat };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, tint, loaded, repeat[0], repeat[1]]);
};

const paint = (color: string, roughness = 0.88): Surface => ({
  material: new THREE.MeshStandardMaterial({ color, roughness, metalness: 0 }),
  repeat: [1, 1],
});

const slabMat = new THREE.MeshStandardMaterial({ color: "#1a1b1f", roughness: 0.8 });

/** Plane whose UVs are pre-scaled for tiling (so the texture can be shared). */
const TiledPlane = ({ w, h, surface, ...props }: { w: number; h: number; surface: Surface } & ThreeElements["mesh"]) => {
  const geo = useMemo(() => {
    const g = new THREE.PlaneGeometry(w, h);
    const uv = g.attributes.uv as THREE.BufferAttribute;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * surface.repeat[0], uv.getY(i) * surface.repeat[1]);
    return g;
  }, [w, h, surface.repeat]);
  return <mesh geometry={geo} material={surface.material} receiveShadow {...props} />;
};

type ShellProps = {
  floor: Surface;
  back: Surface;
  left: Surface;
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
      <TiledPlane w={w} h={d} surface={floor} rotation-x={-Math.PI / 2} />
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
      <TiledPlane w={w} h={h} surface={back} position={[0, h / 2, -d / 2]} />
      <TiledPlane w={d} h={h} surface={left} position={[-w / 2, h / 2, 0]} rotation-y={Math.PI / 2} />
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
  warm,
  children,
}: {
  index: number;
  shared: MutableRefObject<SceneShared>;
  warm: boolean;
  children: (registry: ScreenRegistry) => ReactNode;
}) => {
  const group = useRef<THREE.Group>(null);
  const registry = useRef([]) as ScreenRegistry;
  const last = useRef(-1);
  const quality = useQuality();
  const ctx = useMemo(() => ({ index, shared }), [index, shared]);

  useFrame(({ clock }) => {
    const g = group.current;
    if (!g) return;
    // Stay hidden until shaders/textures are warmed up — no first-frame hitch
    const vis = warm && shared.current.visible[index] > 0.001;
    g.visible = vis;
    if (!vis) return;
    const t = clock.getElapsedTime();
    const [focusFps, idleFps] = quality.screenFps;
    const fps = shared.current.focus[index] > 0.5 ? focusFps : idleFps;
    // Screens far from the camera stay frozen on their last frame (no texture uploads)
    if (fps > 0 && t - last.current > 1 / fps) {
      last.current = t;
      registry.current.forEach((p) => p.paint(t));
    }
  });

  return (
    <RoomContext.Provider value={ctx}>
      <group ref={group} position-y={roomY(index)} visible={false} name={`room-${index}`}>
        {children(registry)}
        {warm && quality.contactShadows && <Shadows />}
      </group>
    </RoomContext.Provider>
  );
};

const Shadows = () => (
  <ContactShadows position={[0, 0.003, 0]} scale={[ROOM.w, ROOM.d]} opacity={0.55} blur={2.2} far={1.6} resolution={512} frames={1} color="#000000" />
);

type RoomProps = { index: number; shared: MutableRefObject<SceneShared>; warm: boolean };

/* Common desk setup: desk centred at x, back against the wall */
const DESK_Z = -1.9;
const DESK_TOP = 0.79;

/* ───────────── 01 · Frontend studio ───────────── */

export const FrontendRoom = ({ index, shared, warm }: RoomProps) => {
  const floor = useSurface("parquet", [3, 2.2]);
  const back = useMemo(() => paint("#e8e3db"), []);
  const left = useMemo(() => paint("#ddd6cc"), []);
  return (
    <RoomFrame index={index} shared={shared} warm={warm}>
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
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 02 · API loft ───────────── */

export const ApiRoom = ({ index, shared, warm }: RoomProps) => {
  const floor = useSurface("concrete", [2.5, 1.8]);
  const back = useSurface("brick", [2.2, 1.1], "#c9b8ac");
  const left = useMemo(() => paint("#3a3d44"), []);
  return (
    <RoomFrame index={index} shared={shared} warm={warm}>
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
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 03 · AI lab ───────────── */

export const AiRoom = ({ index, shared, warm }: RoomProps) => {
  const floor = useSurface("tiles", [2.5, 1.8], "#8d86a3");
  const back = useMemo(() => paint("#1b1724", 0.9), []);
  const left = useMemo(() => paint("#221d2c", 0.9), []);
  const strip = useMemo(() => {
    const m = new THREE.MeshBasicMaterial({ color: "#e879f9", toneMapped: false });
    m.color.multiplyScalar(2.6);
    return m;
  }, []);
  return (
    <RoomFrame index={index} shared={shared} warm={warm}>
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
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 04 · Data room ───────────── */

export const DataRoom = ({ index, shared, warm }: RoomProps) => {
  const floor = useSurface("concrete", [2.5, 1.8], "#b7c4c9");
  const back = useMemo(() => paint("#2c3a40"), []);
  const left = useMemo(() => paint("#33434a"), []);
  return (
    <RoomFrame index={index} shared={shared} warm={warm}>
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
          <WallScreen kind="dashboard" registry={reg} position={[0.45, 2.05, -2.46]} width={1.7} seed={8} />
          <Prop name="desk" position={[0.4, 0, DESK_Z + 0.2]} />
          <Monitor kind="sql" registry={reg} position={[0.05, DESK_TOP, DESK_Z + 0.08]} rotationY={0.14} seed={9} glowColor="#a5f3fc" />
          <Monitor kind="dashboard" registry={reg} position={[0.78, DESK_TOP, DESK_Z + 0.08]} rotationY={-0.14} seed={10} glowColor="#86efac" />
          <Keyboard position={[0.38, DESK_TOP, DESK_Z + 0.5]} />
          <Mouse position={[0.8, DESK_TOP, DESK_Z + 0.5]} />
          <Prop name="thermos" position={[-0.4, DESK_TOP, DESK_Z + 0.35]} />
          <OfficeChair position={[0.38, 0, -0.9]} rotationY={Math.PI} />
          <Developer pose="typing" position={[0.38, 0, -0.95]} rotationY={Math.PI} seed={4} lookYaw={0.15} />
          <Prop name="fluorescent" position={[0.4, ROOM.h - 0.002, -0.4]} rotation={[Math.PI, 0, 0]} scale={1.4} />
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 05 · Server room / NOC ───────────── */

export const DevOpsRoom = ({ index, shared, warm }: RoomProps) => {
  const floor = useSurface("tiles", [3.5, 2.5], "#9aa3a0");
  const back = useMemo(() => paint("#1d2321"), []);
  const left = useMemo(() => paint("#232a28"), []);
  return (
    <RoomFrame index={index} shared={shared} warm={warm}>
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
          <WallScreen kind="pipeline" registry={reg} position={[1.25, 1.85, -2.46]} width={2.3} seed={11} />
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
        </>
      )}
    </RoomFrame>
  );
};

/* ───────────── 00 · Opening: the night desk ───────────── */

const underglow = (() => {
  const m = new THREE.MeshBasicMaterial({ color: "#8b5cf6", toneMapped: false });
  m.color.multiplyScalar(3);
  return m;
})();

export const IntroRoom = ({ index, shared, warm }: RoomProps) => {
  const floor = useSurface("parquet", [3, 2.2], "#5b4b44");
  const back = useMemo(() => paint("#121319", 0.92), []);
  const left = useMemo(() => paint("#16171e", 0.92), []);
  return (
    <RoomFrame index={index} shared={shared} warm={warm}>
      {(reg) => (
        <>
          <Shell floor={floor} back={back} left={left} accent="#8b5cf6" ceiling="#0d0e12" />
          {/* Night city behind the desk */}
          <CityWindow position={[0.45, 1.75, -2.49]} width={3.6} height={1.8} tint="#a5b4fc" />
          <Prop name="desk" position={[0.4, 0, DESK_Z]} />
          <Monitor kind="logs" registry={reg} position={[-0.42, DESK_TOP, DESK_Z + 0.02]} rotationY={0.45} seed={21} />
          <Monitor kind="react" registry={reg} position={[0.4, DESK_TOP, DESK_Z - 0.12]} width={1.0} seed={22} />
          <Monitor kind="dashboard" registry={reg} position={[1.22, DESK_TOP, DESK_Z + 0.02]} rotationY={-0.45} seed={23} />
          <Keyboard position={[0.38, DESK_TOP, DESK_Z + 0.32]} />
          {/* RGB underglow */}
          <mesh position={[0.365, DESK_TOP + 0.002, DESK_Z + 0.32]} material={underglow}>
            <boxGeometry args={[0.43, 0.003, 0.14]} />
          </mesh>
          <Mouse position={[0.8, DESK_TOP, DESK_Z + 0.32]} />
          <Mug position={[-0.2, DESK_TOP, DESK_Z + 0.3]} />
          <Prop name="deskLamp" position={[1.3, DESK_TOP, DESK_Z - 0.1]} rotation={[0, -0.7, 0]} />
          <Prop name="plant" position={[-0.55, DESK_TOP, DESK_Z - 0.25]} scale={1.3} />
          <Prop name="notepads" position={[1.05, DESK_TOP, DESK_Z + 0.32]} scale={0.3} rotation={[0, 0.3, 0]} />
          <OfficeChair position={[0.38, 0, -1.1]} rotationY={Math.PI} />
          <Developer pose="typing" position={[0.38, 0, -1.15]} rotationY={Math.PI} seed={6} lookYaw={0.05} />
        </>
      )}
    </RoomFrame>
  );
};

