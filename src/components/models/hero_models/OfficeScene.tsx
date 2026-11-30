import { Suspense, useCallback, useEffect, useMemo, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, PerformanceMonitor, useProgress } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { AiRoom, ApiRoom, DataRoom, DevOpsRoom, FrontendRoom, IntroRoom } from "./office/Rooms";
import { INTRO, INTRO_SHOT, INTRO_Y, ROOM, ROOM_LIGHTS, ROOM_SHOTS, floorY, roomY, type SceneShared } from "./office/layout";
import { QUALITY, QualityContext, STEP_DOWN, type Quality } from "./office/quality";

/* ──────────────────────────────────────────────────────────────
   "The Studio" — a five-floor cut-away building. Each floor is a
   real room for one layer of the stack, with the same developer
   at work in every one. `state.chapter` (0…6) is scrubbed by GSAP:
   0 = building overview, 1–5 = inside each room, 6 = outro.

   Loading is progressive so the page never locks up: rooms mount
   one at a time; each is warmed (async shader compile + texture
   upload spread over frames) before it's shown.
   ────────────────────────────────────────────────────────────── */

export type OfficeState = { chapter: number };

// Index 0–4 = building floors, 5 = opening night-desk set
const ROOMS = [FrontendRoom, ApiRoom, AiRoom, DataRoom, DevOpsRoom, IntroRoom];
const FLOOR_COUNT = 5;
/** Mount the opening set first so the first frame is ready soonest. */
const MOUNT_ORDER = [INTRO, 0, 1, 2, 3, 4];

type V3 = [number, number, number];
type Shot = { pos: THREE.Vector3; target: THREE.Vector3; mobileTarget: THREE.Vector3; ox: number; oyMobile: number; mobilePull: number };

const MID_Y = floorY(2) + ROOM.h / 2;

const buildShots = (): Shot[] => {
  const s = (pos: V3, target: V3, ox: number, oyMobile: number, mobilePull: number, mobileTarget?: V3): Shot => ({
    pos: new THREE.Vector3(...pos),
    target: new THREE.Vector3(...target),
    mobileTarget: new THREE.Vector3(...(mobileTarget ?? target)),
    ox,
    oyMobile,
    mobilePull,
  });
  const rooms = ROOM_SHOTS.map((r, i) =>
    s(
      [r.pos[0], r.pos[1] + floorY(i), r.pos[2]],
      [r.target[0], r.target[1] + floorY(i), r.target[2]],
      -0.19,
      0.16,
      1.45,
      r.mobileTarget && [r.mobileTarget[0], r.mobileTarget[1] + floorY(i), r.mobileTarget[2]]
    )
  );
  const I = INTRO_SHOT;
  const iy = (v: V3): V3 => [v[0], v[1] + INTRO_Y, v[2]];
  return [
    s(iy(I.pos), iy(I.target), -0.19, -0.27, 1.35, I.mobileTarget && iy(I.mobileTarget)),
    ...rooms,
    s([-16, MID_Y + 5.5, 35], [0.4, MID_Y + 0.3, 0], -0.17, -0.06, 1.8),
  ];
};

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

const Rig = ({
  state,
  shared,
  isMobile,
  reducedMotion,
}: {
  state: MutableRefObject<OfficeState>;
  shared: MutableRefObject<SceneShared>;
  isMobile: boolean;
  reducedMotion: boolean;
}) => {
  const { camera, size } = useThree();
  const shots = useMemo(buildShots, []);
  const c = useRef(0);
  const pointer = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  const pos = useMemo(() => new THREE.Vector3(), []);
  const target = useMemo(() => new THREE.Vector3(), []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    if (isMobile) return;
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = (e.clientY / window.innerHeight) * 2 - 1;
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [isMobile]);

  useEffect(() => () => (camera as THREE.PerspectiveCamera).clearViewOffset(), [camera]);

  useFrame(({ clock }, delta) => {
    c.current = THREE.MathUtils.damp(c.current, state.current.chapter, 4.5, Math.min(delta, 0.1));
    const cc = Math.min(Math.max(c.current, 0), shots.length - 1);
    const k = Math.min(Math.floor(cc), shots.length - 2);
    const f = smooth(cc - k);
    const a = shots[k];
    const b = shots[k + 1];

    // Overview shows every floor; otherwise only the floors around the camera are drawn
    // Building-wide overview is the outro only; the opening is the night-desk close-up
    const overview = clamp01(cc - (shots.length - 2));
    shared.current.overview = overview;
    shared.current.chapter = cc;
    for (let i = 0; i < FLOOR_COUNT; i++) {
      shared.current.visible[i] = Math.max(overview, Math.abs(cc - (i + 1)) < 1.02 ? 1 : 0);
      shared.current.focus[i] = 1 - Math.min(Math.abs(cc - (i + 1)), 1);
    }
    shared.current.visible[INTRO] = cc < 1.02 ? 1 : 0;
    shared.current.focus[INTRO] = 1 - Math.min(cc, 1);

    const pull = (p: Shot) => (isMobile ? p.mobilePull : 1);
    const tA = isMobile ? a.mobileTarget : a.target;
    const tB = isMobile ? b.mobileTarget : b.target;
    pos.copy(a.pos).sub(a.target).multiplyScalar(pull(a)).add(tA);
    tmp.copy(b.pos).sub(b.target).multiplyScalar(pull(b)).add(tB);
    pos.lerp(tmp, f);
    target.lerpVectors(tA, tB, f);

    // Arc out between rooms so the camera never cuts through a slab
    // (also from the opening set down to floor 01, around the roof)
    const between = k <= shots.length - 3 ? (k === 0 ? 1.4 : 1) : 0.35;
    pos.z += Math.sin(f * Math.PI) * 4.2 * between;
    pos.x += Math.sin(f * Math.PI) * 1.2 * between;

    // Parallax + gentle handheld drift
    const now = clock.getElapsedTime();
    const p = pointer.current;
    p.sx = THREE.MathUtils.damp(p.sx, p.x, 2.5, delta);
    p.sy = THREE.MathUtils.damp(p.sy, p.y, 2.5, delta);
    const drift = reducedMotion ? 0 : 1 - overview;
    pos.x += p.sx * (0.25 + overview * 1.2) + Math.sin(now * 0.31) * 0.05 * drift;
    pos.y += -p.sy * (0.15 + overview * 0.6) + Math.sin(now * 0.43) * 0.03 * drift;

    // Slow cinematic push-in on the opening shot
    const intro = 1 - Math.min(cc, 1);
    if (intro > 0 && !reducedMotion) {
      const push = (0.5 + 0.5 * Math.sin(now * 0.12 - Math.PI / 2)) * 0.18 * intro;
      pos.lerp(target, push);
    }

    camera.position.copy(pos);
    camera.lookAt(target);

    const ox = isMobile ? 0 : THREE.MathUtils.lerp(a.ox, b.ox, f);
    const oy = isMobile ? THREE.MathUtils.lerp(a.oyMobile, b.oyMobile, f) : 0;
    (camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, ox * size.width, oy * size.height, size.width, size.height);
  });

  return null;
};

/* ───────────── Building exterior (always visible) ───────────── */

const columnMat = new THREE.MeshStandardMaterial({ color: "#202228", roughness: 0.45, metalness: 0.7 });
const plinthMat = new THREE.MeshStandardMaterial({ color: "#121317", roughness: 0.8 });

/** Slender corner columns + plinth so the cut-away reads as a real building. */
const Facade = () => {
  const top = floorY(0) + ROOM.h + ROOM.slab;
  const bottom = floorY(FLOOR_COUNT - 1) - ROOM.slab;
  const h = top - bottom;
  const x = ROOM.w / 2 + 0.15;
  const z = ROOM.d / 2 + 0.15;
  return (
    <group>
      {/* No front-right column: at the opening angle it would split the rooms */}
      {[
        [-x, z],
        [x, -z],
      ].map(([cx, cz]) => (
        <mesh key={`${cx}${cz}`} position={[cx, bottom + h / 2, cz]} material={columnMat}>
          <boxGeometry args={[0.22, h, 0.22]} />
        </mesh>
      ))}
      <mesh position={[0, bottom - 0.45, 0]} material={plinthMat}>
        <boxGeometry args={[ROOM.w + 1.2, 0.9, ROOM.d + 1.2]} />
      </mesh>
    </group>
  );
};

/** Brighter fill in the building overview so lower floors don't sink into the dark. */
const OverviewLights = ({ shared }: { shared: MutableRefObject<SceneShared> }) => {
  const hemi = useRef<THREE.HemisphereLight>(null);
  const amb = useRef<THREE.AmbientLight>(null);
  useFrame(() => {
    const o = shared.current.overview;
    if (hemi.current) hemi.current.intensity = 0.35 + o * 0.55;
    if (amb.current) amb.current.intensity = 0.12 + o * 0.18;
  });
  return (
    <>
      <hemisphereLight ref={hemi} args={["#c7cdfc", "#1a1410", 0.35]} />
      <ambientLight ref={amb} intensity={0.12} />
    </>
  );
};

/* ───────────── Progressive warm-up ───────────── */

const nextFrame = () => new Promise<void>((r) => requestAnimationFrame(() => r()));

/** Compile a room's shaders asynchronously and upload its textures a few per frame. */
async function warmRoom(gl: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera, index: number) {
  const room = scene.getObjectByName(`room-${index}`);
  if (!room) return;
  // Compile in small batches across frames (compile() only walks visible objects)
  const meshes: THREE.Object3D[] = [];
  room.traverse((o) => (o as THREE.Mesh).isMesh && meshes.push(o));
  const seen = new Set<string>();
  for (let i = 0; i < meshes.length; i += 10) {
    const batch = meshes.slice(i, i + 10).filter((m) => {
      const mat = (m as THREE.Mesh).material as THREE.Material;
      const key = `${mat.type}|${(mat as THREE.Material & { uuid: string }).uuid}`;
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
    if (!batch.length) continue;
    // Include currently-hidden meshes too (e.g. the close-up LOD of the developer)
    const was = batch.map((m) => m.visible);
    batch.forEach((m) => (m.visible = true));
    const pending = Promise.all(batch.map((m) => gl.compileAsync(m, camera, scene)));
    batch.forEach((m, j) => (m.visible = was[j]));
    await pending;
    await nextFrame();
  }

  const textures = new Set<THREE.Texture>();
  room.traverse((o) => {
    const mats = (o as THREE.Mesh).material;
    if (!mats) return;
    (Array.isArray(mats) ? mats : [mats]).forEach((m) => {
      Object.values(m).forEach((v) => v instanceof THREE.Texture && textures.add(v));
    });
  });
  let n = 0;
  for (const t of textures) {
    gl.initTexture(t);
    if (++n % 3 === 0) await nextFrame();
  }
  await nextFrame();
}

const RoomLoaded = ({ index, onWarm }: { index: number; onWarm: (i: number) => void }) => {
  const { gl, scene, camera } = useThree();
  useEffect(() => {
    let cancelled = false;
    // Let the freshly mounted room settle for a frame, then warm it
    nextFrame()
      .then(() => warmRoom(gl, scene, camera, index))
      .then(() => !cancelled && onWarm(index));
    return () => {
      cancelled = true;
    };
  }, [gl, scene, camera, index, onWarm]);
  return null;
};

const ProgressReporter = ({ onProgress, warmed }: { onProgress?: (p: number) => void; warmed: number }) => {
  // Polled (not subscribed) so loader updates never land mid-render.
  // 80% = downloads, 20% = rooms warmed up.
  useEffect(() => {
    const id = setInterval(() => {
      const dl = useProgress.getState().progress;
      onProgress?.(Math.min(100, dl * 0.85 + (warmed > 0 ? 15 : 0)));
    }, 150);
    return () => clearInterval(id);
  }, [onProgress, warmed]);
  return null;
};

const Effects = ({ quality }: { quality: Quality }) => {
  const gl = useThree((s) => s.gl);
  // Never build passes on a lost context (getContextAttributes() returns null)
  if (!quality.postprocessing || gl.getContext().isContextLost()) return null;
  if (quality.ao) {
    return (
      <EffectComposer multisampling={quality.multisampling} enableNormalPass={false}>
        <N8AO halfRes aoRadius={0.6} intensity={2.2} distanceFalloff={0.8} quality="performance" />
        <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.75} radius={0.7} />
        <Vignette offset={0.28} darkness={0.62} />
        <ToneMapping mode={ToneMappingMode.AGX} />
      </EffectComposer>
    );
  }
  return (
    <EffectComposer multisampling={quality.multisampling} enableNormalPass={false}>
      <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.7} radius={0.7} />
      <Vignette offset={0.28} darkness={0.6} />
      <ToneMapping mode={ToneMappingMode.AGX} />
    </EffectComposer>
  );
};

/** Without post-processing the renderer does the tone mapping itself. */
const RendererToneMapping = ({ quality }: { quality: Quality }) => {
  const gl = useThree((s) => s.gl);
  useEffect(() => {
    gl.toneMapping = quality.postprocessing ? THREE.NoToneMapping : THREE.AgXToneMapping;
  }, [gl, quality.postprocessing]);
  return null;
};

type Props = {
  state: MutableRefObject<OfficeState>;
  active: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
  initialTier: Quality["tier"];
  onReady?: () => void;
  onProgress?: (p: number) => void;
  /** Called if the GPU drops the WebGL context; the host falls back to the poster. */
  onFail?: () => void;
};

const OfficeScene = ({ state, active, isMobile, reducedMotion, initialTier, onReady, onProgress, onFail }: Props) => {
  const shared = useRef<SceneShared>({ visible: ROOMS.map(() => 1), focus: ROOMS.map(() => 0), overview: 1, chapter: 0 });
  const [tier, setTier] = useState<Quality["tier"]>(initialTier);
  const quality = QUALITY[tier];
  const [mounted, setMounted] = useState(1); // rooms mounted so far (one at a time)
  const [warm, setWarm] = useState<boolean[]>(() => ROOMS.map(() => false));
  const readySent = useRef(false);

  const onWarm = useCallback((i: number) => {
    setWarm((w) => (w[i] ? w : w.map((v, j) => (j === i ? true : v))));
    setMounted((m) => Math.max(m, Math.min(ROOMS.length, MOUNT_ORDER.indexOf(i) + 2)));
  }, []);

  const warmedCount = warm.filter(Boolean).length;
  useEffect(() => {
    // The opening shot only needs the night-desk set; floors keep loading behind it
    if (warm[INTRO] && !readySent.current) {
      readySent.current = true;
      onReady?.();
    }
  }, [warm, onReady]);

  // Step quality down if the device can't hold a smooth frame rate
  const decline = useCallback(() => {
    if (!readySent.current) return; // don't judge while still loading
    setTier((t) => STEP_DOWN[t] ?? t);
  }, []);

  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={quality.dpr}
      camera={{ position: [14, MID_Y + 4.5, 36], fov: 34, near: 0.1, far: 200 }}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl, scene }) => {
        gl.domElement.addEventListener(
          "webglcontextlost",
          (e) => {
            e.preventDefault();
            onFail?.();
          },
          { once: true }
        );
        // Synchronous shader-error checks stall the CPU on the GPU driver; dev only
        gl.debug.checkShaderErrors = import.meta.env.DEV;
        gl.setClearColor("#07070b");
        scene.background = new THREE.Color("#07070b");
      }}
      style={{ pointerEvents: "none" }}
    >
      <QualityContext.Provider value={quality}>
        <PerformanceMonitor onDecline={decline} flipflops={3} />
        <RendererToneMapping quality={quality} />
        <fog attach="fog" args={["#07070b", isMobile ? 70 : 48, isMobile ? 160 : 115]} />
        <OverviewLights shared={shared} />
        <Facade />

        <Suspense fallback={null}>
          <Environment resolution={quality.tier === "low" ? 64 : 256} frames={1}>
            <Lightformer form="rect" intensity={2.2} color="#ffffff" scale={[10, 4, 1]} position={[0, 6, 6]} />
            <Lightformer form="rect" intensity={1.2} color="#c4b5fd" scale={[6, 6, 1]} position={[-8, 2, 2]} rotation-y={Math.PI / 2} />
            <Lightformer form="rect" intensity={0.8} color="#93c5fd" scale={[6, 6, 1]} position={[8, 1, -2]} rotation-y={-Math.PI / 2} />
          </Environment>
        </Suspense>

        {MOUNT_ORDER.slice(0, mounted).map((i) => {
          const Room = ROOMS[i];
          return (
            <Suspense key={i} fallback={null}>
              <Room index={i} shared={shared} warm={warm[i]} />
              <RoomLoaded index={i} onWarm={onWarm} />
            </Suspense>
          );
        })}

        {/* All room lights exist from the first frame (constant light count = no recompiles) */}
        {ROOM_LIGHTS.map((lights, r) =>
          lights.map((l, i) => (
            <pointLight
              key={`${r}-${i}`}
              position={[l.position[0], l.position[1] + roomY(r), l.position[2]]}
              color={l.color}
              intensity={warm[r] ? l.intensity : 0}
              distance={l.distance}
              decay={2}
            />
          ))
        )}

        {/* Roof slab over the top floor */}
        <mesh position={[0, floorY(0) + ROOM.h + ROOM.slab / 2, 0]}>
          <boxGeometry args={[ROOM.w + 0.3, ROOM.slab, ROOM.d + 0.3]} />
          <meshStandardMaterial color="#1a1b1f" roughness={0.8} />
        </mesh>

        <ProgressReporter onProgress={onProgress} warmed={warmedCount} />
        <Rig state={state} shared={shared} isMobile={isMobile} reducedMotion={reducedMotion} />
        <Effects quality={quality} />
      </QualityContext.Provider>
    </Canvas>
  );
};

export default OfficeScene;
