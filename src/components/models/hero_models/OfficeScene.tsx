import { Suspense, useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Environment, Lightformer, useProgress } from "@react-three/drei";
import { Bloom, EffectComposer, N8AO, ToneMapping, Vignette } from "@react-three/postprocessing";
import { ToneMappingMode } from "postprocessing";
import * as THREE from "three";
import { AiRoom, ApiRoom, DataRoom, DevOpsRoom, FrontendRoom } from "./office/Rooms";
import { ROOM, ROOM_SHOTS, floorY, type SceneShared } from "./office/layout";

const ROOMS = [FrontendRoom, ApiRoom, AiRoom, DataRoom, DevOpsRoom];

/* ──────────────────────────────────────────────────────────────
   "The Studio" — a five-floor cut-away building. Each floor is a
   real room for one layer of the stack, with the same developer
   at work in every one. `state.chapter` (0…6) is scrubbed by GSAP:
   0 = building overview, 1–5 = inside each room, 6 = outro.
   ────────────────────────────────────────────────────────────── */

export type OfficeState = { chapter: number };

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
  return [
    s([14, MID_Y + 4.5, 36], [0.3, MID_Y + 0.5, 0], -0.17, -0.3, 1.75),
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
  readyAt,
}: {
  state: MutableRefObject<OfficeState>;
  shared: MutableRefObject<SceneShared>;
  isMobile: boolean;
  reducedMotion: boolean;
  readyAt: MutableRefObject<number | null>;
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
    c.current = THREE.MathUtils.damp(c.current, state.current.chapter, 4.5, delta);
    const cc = Math.min(Math.max(c.current, 0), shots.length - 1);
    const k = Math.min(Math.floor(cc), shots.length - 2);
    const f = smooth(cc - k);
    const a = shots[k];
    const b = shots[k + 1];

    // Rooms: overview shows all, otherwise only the rooms around the camera
    const overview = clamp01(Math.max(1 - cc, cc - (shots.length - 2)));
    shared.current.visible = ROOMS.map((_, i) => Math.max(overview, Math.abs(cc - (i + 1)) < 1.02 ? 1 : 0));
    shared.current.focus = ROOMS.map((_, i) => 1 - Math.min(Math.abs(cc - (i + 1)), 1));

    const pull = (p: Shot) => (isMobile ? p.mobilePull : 1);
    const tA = isMobile ? a.mobileTarget : a.target;
    const tB = isMobile ? b.mobileTarget : b.target;
    pos.copy(a.pos).sub(a.target).multiplyScalar(pull(a)).add(tA);
    tmp.copy(b.pos).sub(b.target).multiplyScalar(pull(b)).add(tB);
    pos.lerp(tmp, f);
    target.lerpVectors(tA, tB, f);

    // Arc out between rooms so the camera never cuts through a slab
    const between = k >= 1 && k <= shots.length - 3 ? 1 : 0.35;
    pos.z += Math.sin(f * Math.PI) * 4.2 * between;
    pos.x += Math.sin(f * Math.PI) * 1.2 * between;

    // Intro dolly once assets are ready
    const now = clock.getElapsedTime();
    const since = readyAt.current === null ? 0 : now - readyAt.current;
    const intro = reducedMotion ? 1 : smooth(since / 3.2);
    pos.lerp(tmp.set(pos.x + 8, pos.y + 6, pos.z + 14), (1 - intro) * overview);

    // Parallax + gentle handheld drift
    const p = pointer.current;
    p.sx = THREE.MathUtils.damp(p.sx, p.x, 2.5, delta);
    p.sy = THREE.MathUtils.damp(p.sy, p.y, 2.5, delta);
    const drift = reducedMotion ? 0 : 1;
    const inRoom = 1 - overview;
    pos.x += (p.sx * (0.25 + overview * 1.2) + Math.sin(now * 0.31) * 0.05 * drift * inRoom);
    pos.y += (-p.sy * (0.15 + overview * 0.6) + Math.sin(now * 0.43) * 0.03 * drift * inRoom);

    camera.position.copy(pos);
    camera.lookAt(target);

    const ox = isMobile ? 0 : THREE.MathUtils.lerp(a.ox, b.ox, f);
    const oy = isMobile ? THREE.MathUtils.lerp(a.oyMobile, b.oyMobile, f) : 0;
    (camera as THREE.PerspectiveCamera).setViewOffset(size.width, size.height, ox * size.width, oy * size.height, size.width, size.height);
  });

  return null;
};

const Ready = ({ onReady }: { onReady: () => void }) => {
  useEffect(onReady, [onReady]);
  return null;
};

/** Reports loading progress (0–100) to the DOM overlay. */
const ProgressReporter = ({ onProgress }: { onProgress?: (p: number) => void }) => {
  // Polled (not subscribed) so loader updates never land mid-render
  useEffect(() => {
    const id = setInterval(() => onProgress?.(useProgress.getState().progress), 150);
    return () => clearInterval(id);
  }, [onProgress]);
  return null;
};

type Props = {
  state: MutableRefObject<OfficeState>;
  active: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
  onReady?: () => void;
  onProgress?: (p: number) => void;
};

const OfficeScene = ({ state, active, isMobile, reducedMotion, onReady, onProgress }: Props) => {
  const shared = useRef<SceneShared>({ visible: ROOMS.map(() => 1), focus: ROOMS.map(() => 0) });
  const readyAt = useRef<number | null>(null);
  const clockRef = useRef<THREE.Clock | null>(null);

  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={isMobile ? [1, 1.25] : [1, 1.6]}
      camera={{ position: [20, 4, 40], fov: 34, near: 0.1, far: 200 }}
      gl={{ antialias: false, alpha: false, powerPreference: "high-performance", stencil: false }}
      onCreated={({ gl, clock, scene }) => {
        gl.setClearColor("#07070b");
        scene.background = new THREE.Color("#07070b");
        clockRef.current = clock;
      }}
      style={{ pointerEvents: "none" }}
    >
      <fog attach="fog" args={["#07070b", isMobile ? 60 : 34, isMobile ? 150 : 80]} />
      <hemisphereLight args={["#c7cdfc", "#1a1410", 0.35]} />
      <ambientLight intensity={0.12} />

      <Suspense fallback={null}>
        <Environment resolution={256} frames={1}>
          <Lightformer form="rect" intensity={2.2} color="#ffffff" scale={[10, 4, 1]} position={[0, 6, 6]} />
          <Lightformer form="rect" intensity={1.2} color="#c4b5fd" scale={[6, 6, 1]} position={[-8, 2, 2]} rotation-y={Math.PI / 2} />
          <Lightformer form="rect" intensity={0.8} color="#93c5fd" scale={[6, 6, 1]} position={[8, 1, -2]} rotation-y={-Math.PI / 2} />
        </Environment>

        {ROOMS.map((Room, i) => (
          <Room key={i} index={i} shared={shared} />
        ))}
        {/* Roof slab over the top floor */}
        <mesh position={[0, floorY(0) + ROOM.h + ROOM.slab / 2, 0]}>
          <boxGeometry args={[ROOM.w + 0.3, ROOM.slab, ROOM.d + 0.3]} />
          <meshStandardMaterial color="#1a1b1f" roughness={0.8} />
        </mesh>

        <Ready
          onReady={() => {
            readyAt.current = clockRef.current?.getElapsedTime() ?? 0;
            onReady?.();
          }}
        />
      </Suspense>

      <ProgressReporter onProgress={onProgress} />
      <Rig state={state} shared={shared} isMobile={isMobile} reducedMotion={reducedMotion} readyAt={readyAt} />

      {isMobile ? (
        <EffectComposer multisampling={0} enableNormalPass={false}>
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.7} radius={0.7} />
          <Vignette offset={0.28} darkness={0.6} />
          <ToneMapping mode={ToneMappingMode.AGX} />
        </EffectComposer>
      ) : (
        <EffectComposer multisampling={4} enableNormalPass={false}>
          <N8AO halfRes aoRadius={0.6} intensity={2.2} distanceFalloff={0.8} quality="medium" />
          <Bloom mipmapBlur luminanceThreshold={1} luminanceSmoothing={0.2} intensity={0.75} radius={0.7} />
          <Vignette offset={0.28} darkness={0.62} />
          <ToneMapping mode={ToneMappingMode.AGX} />
        </EffectComposer>
      )}
    </Canvas>
  );
};

export default OfficeScene;
