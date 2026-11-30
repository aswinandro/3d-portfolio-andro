import { useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import { ASSETS } from "./assets";
import { withKTX2 } from "./ktx2";
import { useQuality } from "./quality";
import { useRoom } from "./roomContext";

/* ──────────────────────────────────────────────────────────────
   A realistic male developer (MakeHuman/MPFB2 body, CC0), posed
   procedurally on a Mixamo skeleton. The rig faces +Z with its
   left side on +X (T-pose at rest). Each frame we restore the rest
   pose, then *aim* limbs at directions given in character space —
   independent of the rig's local bone axes — and layer motion on
   top: typing, breathing, glances, writing on a whiteboard.
   ────────────────────────────────────────────────────────────── */

export type DevPose = "typing" | "mouse" | "whiteboard" | "glance";

type Props = {
  pose: DevPose;
  position?: [number, number, number];
  rotationY?: number;
  /** Random phase so several developers never move in sync. */
  seed?: number;
  /** Base head yaw (radians, + = character's left). */
  lookYaw?: number;
};

const SEAT_DROP = 0.47; // hips drop from standing to seated

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);

function setWorldQuat(bone: THREE.Object3D) {
  bone.parent!.getWorldQuaternion(_pq);
  bone.quaternion.copy(_pq.invert().multiply(_wq));
  bone.updateMatrixWorld(true);
}

/** Rotate `bone` so the direction bone→child points along `dir` (character space). */
function aim(bone: THREE.Object3D | undefined, child: THREE.Object3D | undefined, dir: THREE.Vector3) {
  if (!bone || !child) return;
  _d.copy(dir).normalize().applyQuaternion(_rootQ);
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _b.sub(_a).normalize();
  _q.setFromUnitVectors(_b, _d);
  bone.getWorldQuaternion(_wq).premultiply(_q);
  setWorldQuat(bone);
}

/** Rotate `bone` around a character-space axis. */
function turn(bone: THREE.Object3D | undefined, axis: THREE.Vector3, angle: number) {
  if (!bone || angle === 0) return;
  _d.copy(axis).applyQuaternion(_rootQ);
  _q.setFromAxisAngle(_d, angle);
  bone.getWorldQuaternion(_wq).premultiply(_q);
  setWorldQuat(bone);
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Plain charcoal tee + dark denim. Denim pixels (blue-dominant) keep their texture;
 *  everything else becomes a flat tee shaded only by brightness, which removes the
 *  printed graphic on the stock shirt. */
function recolorOutfit(m: THREE.MeshStandardMaterial) {
  m.color.set("#ffffff");
  m.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `#ifdef USE_MAP
        vec4 texel = texture2D( map, vMapUv );
        float denim = smoothstep( 0.02, 0.10, texel.b - texel.r );
        float shade = max( max( texel.r, texel.g ), texel.b );
        vec3 tee = vec3( 0.035, 0.04, 0.05 ) * ( 0.45 + 0.55 * shade );
        vec3 jeans = texel.rgb * vec3( 0.45, 0.5, 0.65 );
        diffuseColor.rgb *= mix( tee, jeans, denim );
      #endif`
    );
  };
  m.customProgramCacheKey = () => "outfit-recolor";
  m.needsUpdate = true;
}
const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;

const isShown = (o: THREE.Object3D | null) => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};

const Developer = ({ pose, position = [0, 0, 0], rotationY = 0, seed = 0, lookYaw = 0 }: Props) => {
  const gl = useThree((s) => s.gl);
  const { scene } = useGLTF(ASSETS.developer, false, true, withKTX2(gl));
  const quality = useQuality();
  const room = useRoom();
  const root = useRef<THREE.Group>(null);
  const frame = useRef(0);

  const rig = useMemo(() => {
    const model = cloneSkinned(scene) as THREE.Object3D;
    const bones: Record<string, THREE.Bone> = {};
    const lod: { hi: THREE.Object3D[]; lo: THREE.Object3D[] } = { hi: [], lo: [] };
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name.replace(/^mixamorig:?/, "")] = o as THREE.Bone;
      if (/LOD0$/.test(o.name)) lod.hi.push(o);
      if (/LOD2$/.test(o.name)) lod.lo.push(o);
      const mesh = o as THREE.SkinnedMesh;
      if (!mesh.isMesh) return;
      mesh.frustumCulled = false;
      const src = mesh.material as THREE.MeshStandardMaterial;
      const m = src.clone();
      m.envMapIntensity = 0.85;
      if (m.name === "outfit") recolorOutfit(m);
      if (m.name === "skin") m.roughness = 0.6;
      if (/hair|eyebrow|eyelash/.test(m.name)) {
        // Alpha-tested cards: no transparency sorting, cheaper and stable
        m.transparent = false;
        m.alphaTest = 0.45;
        m.depthWrite = true;
      }
      mesh.material = m;
    });
    // Meshes are often split per material under an LOD group; include their children
    const expand = (list: THREE.Object3D[]) => list.flatMap((o) => (o.children.length ? o.children : [o]));
    const rest = Object.values(bones).map((b) => [b, b.quaternion.clone()] as const);
    return { model, bones, rest, lod: { hi: expand(lod.hi), lo: expand(lod.lo) } };
  }, [scene]);

  const seated = pose !== "whiteboard";

  useFrame(({ clock }) => {
    if (!root.current || !isShown(root.current)) return;
    const focus = room ? room.shared.current.focus[room.index] : 1;

    // Level of detail: full mesh only when the camera is in this room
    const hi = focus > 0.3 && !quality.lowPolyPeople;
    rig.lod.hi.forEach((o) => (o.visible = hi));
    rig.lod.lo.forEach((o) => (o.visible = !hi));

    // In the distant overview, pose updates every 3rd frame and fingers are skipped
    frame.current++;
    const detailed = focus > 0.3;
    if (!detailed && frame.current % 3 !== 0) return;

    const t = clock.getElapsedTime() + seed * 7.3;
    const B = rig.bones;

    for (const [b, q] of rig.rest) b.quaternion.copy(q);
    rig.model.updateMatrixWorld(true);
    rig.model.getWorldQuaternion(_rootQ);

    const breathe = Math.sin(t * 1.5) * 0.012;

    if (seated) {
      aim(B.LeftUpLeg, B.LeftLeg, v(0.12, -0.04, 1));
      aim(B.RightUpLeg, B.RightLeg, v(-0.12, -0.04, 1));
      aim(B.LeftLeg, B.LeftFoot, v(0.02, -1, 0.1));
      aim(B.RightLeg, B.RightFoot, v(-0.02, -1, 0.16));
      aim(B.LeftFoot, B.LeftToeBase, v(0.05, -0.3, 1));
      aim(B.RightFoot, B.RightToeBase, v(-0.05, -0.3, 1));
    } else {
      // Standing: relaxed weight shift
      const shift = Math.sin(t * 0.4) * 0.02;
      aim(B.LeftUpLeg, B.LeftLeg, v(0.06 + shift, -1, 0.02));
      aim(B.RightUpLeg, B.RightLeg, v(-0.06 + shift, -1, -0.02));
      aim(B.LeftLeg, B.LeftFoot, v(0.03, -1, -0.03));
      aim(B.RightLeg, B.RightFoot, v(-0.03, -1, -0.03));
    }

    // Torso
    const lean = pose === "mouse" ? -0.03 : pose === "whiteboard" ? 0.02 : 0.07;
    turn(B.Spine, X, lean * 0.5 + breathe);
    turn(B.Spine1, X, lean * 0.35);
    turn(B.Spine2, X, lean * 0.25 + breathe);
    if (pose === "whiteboard") turn(B.Spine1, Y, -0.22);

    // Head: on the screen, with occasional glances
    const glance = Math.sin(t * 0.37) * 0.06 + Math.max(0, Math.sin(t * 0.13)) ** 8 * 0.35;
    const yaw =
      pose === "glance"
        ? lookYaw + Math.sin(t * 0.25) * 0.25
        : pose === "whiteboard"
          ? -0.3 + Math.sin(t * 0.6) * 0.08
          : lookYaw + glance;
    turn(B.Neck, Y, yaw * 0.4);
    turn(B.Head, Y, yaw * 0.6);
    const pitch = pose === "whiteboard" ? -0.1 : 0.12 + Math.sin(t * 0.9) * 0.02;
    turn(B.Neck, X, pitch * 0.5);
    turn(B.Head, X, pitch * 0.5);

    if (pose === "whiteboard") {
      const wx = Math.sin(t * 2.2) * 0.12;
      const wy = Math.sin(t * 4.4) * 0.06 + Math.sin(t * 0.7) * 0.05;
      aim(B.RightArm, B.RightForeArm, v(-0.55, 0.05 + wy * 0.5, 0.82));
      aim(B.RightForeArm, B.RightHand, v(-0.25 + wx, 0.62 + wy, 0.74));
      aim(B.RightHand, B.RightHandMiddle1, v(-0.15 + wx, 0.35, 0.92));
      aim(B.LeftArm, B.LeftForeArm, v(0.16, -0.98, 0.06));
      aim(B.LeftForeArm, B.LeftHand, v(0.04, -0.6, 0.8));
      aim(B.LeftHand, B.LeftHandMiddle1, v(0.02, -0.8, 0.6));
      if (detailed) {
        for (const f of FINGERS) {
          aim(B[`RightHand${f}1`], B[`RightHand${f}2`], v(-0.2, 0.0, 0.98));
          aim(B[`RightHand${f}2`], B[`RightHand${f}3`], v(-0.1, -0.6, 0.8));
          aim(B[`LeftHand${f}1`], B[`LeftHand${f}2`], v(0, -0.9, 0.4));
          aim(B[`LeftHand${f}2`], B[`LeftHand${f}3`], v(0, -0.6, -0.4));
        }
      }
    } else {
      const tapL = Math.sin(t * 9.1 + 0.6) * 0.5 + Math.sin(t * 13.7) * 0.5;
      const tapR = Math.sin(t * 10.3 + 2.1) * 0.5 + Math.sin(t * 15.1 + 1.3) * 0.5;
      const typing = pose === "mouse" ? 0 : 1;

      aim(B.LeftArm, B.LeftForeArm, v(0.2, -0.7, 0.6));
      aim(B.LeftForeArm, B.LeftHand, v(-0.4, 0.3 + tapL * 0.03 * typing, 0.87));
      aim(B.LeftHand, B.LeftHandMiddle1, v(-0.15, -0.3 + tapL * 0.06 * typing, 0.94));

      if (pose === "mouse") {
        aim(B.RightArm, B.RightForeArm, v(-0.3, -0.7, 0.6));
        aim(B.RightForeArm, B.RightHand, v(-0.02, 0.26, 0.96));
        aim(B.RightHand, B.RightHandMiddle1, v(0.02 + Math.sin(t * 1.3) * 0.05, -0.25, 0.96));
      } else {
        aim(B.RightArm, B.RightForeArm, v(-0.2, -0.7, 0.6));
        aim(B.RightForeArm, B.RightHand, v(0.4, 0.3 + tapR * 0.03, 0.87));
        aim(B.RightHand, B.RightHandMiddle1, v(0.15, -0.3 + tapR * 0.06, 0.94));
      }

      if (detailed) {
        FINGERS.forEach((f, i) => {
          const pL = Math.max(0, Math.sin(t * (11 + i * 2.3) + i * 1.7)) * typing;
          const pR = Math.max(0, Math.sin(t * (12 + i * 1.9) + i * 2.9)) * typing;
          aim(B[`LeftHand${f}1`], B[`LeftHand${f}2`], v(-0.05, -0.35 - pL * 0.35, 0.94));
          aim(B[`LeftHand${f}2`], B[`LeftHand${f}3`], v(0, -0.85, 0.5));
          aim(B[`RightHand${f}1`], B[`RightHand${f}2`], v(0.05, -0.35 - pR * 0.35, 0.94));
          aim(B[`RightHand${f}2`], B[`RightHand${f}3`], v(0, -0.85, 0.5));
        });
      }
    }
  });

  return (
    <group ref={root} position={[position[0], position[1] - (seated ? SEAT_DROP : 0), position[2]]} rotation-y={rotationY}>
      <primitive object={rig.model} />
    </group>
  );
};

export default Developer;
