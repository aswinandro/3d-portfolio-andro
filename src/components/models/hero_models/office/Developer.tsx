import { useMemo, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import { useGLTF } from "@react-three/drei";
import { clone as cloneSkinned } from "three/examples/jsm/utils/SkeletonUtils.js";
import * as THREE from "three";
import { ASSETS } from "./assets";

/* ──────────────────────────────────────────────────────────────
   A realistic developer, posed procedurally.
   The rig faces +Z with its left side on +X (A-pose at rest).
   Each frame we restore the rest pose, then *aim* limbs at
   directions given in character space — robust to the rig's
   local bone axes — and layer small motions on top (typing,
   breathing, glances, blinking, ponytail sway).
   ────────────────────────────────────────────────────────────── */

export type DevPose = "typing" | "mouse" | "whiteboard" | "glance";

type Props = {
  pose: DevPose;
  position?: [number, number, number];
  rotationY?: number;
  /** Random phase so several developers never move in sync. */
  seed?: number;
  /** Where the head should look, in character space (approx). */
  lookYaw?: number;
  active?: boolean;
};

const SEAT_DROP = 0.45; // hips drop from standing to seated

const _a = new THREE.Vector3();
const _b = new THREE.Vector3();
const _d = new THREE.Vector3();
const _q = new THREE.Quaternion();
const _wq = new THREE.Quaternion();
const _pq = new THREE.Quaternion();
const _rootQ = new THREE.Quaternion();

const X = new THREE.Vector3(1, 0, 0);
const Y = new THREE.Vector3(0, 1, 0);
const Z = new THREE.Vector3(0, 0, 1);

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

/** Twist a bone around its own (current) length axis. */
function twist(bone: THREE.Object3D | undefined, child: THREE.Object3D | undefined, angle: number) {
  if (!bone || !child || angle === 0) return;
  bone.getWorldPosition(_a);
  child.getWorldPosition(_b);
  _q.setFromAxisAngle(_b.sub(_a).normalize(), angle);
  bone.getWorldQuaternion(_wq).premultiply(_q);
  setWorldQuat(bone);
}

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const isShown = (o: THREE.Object3D | null) => {
  for (let n = o; n; n = n.parent) if (!n.visible) return false;
  return true;
};
const FINGERS = ["Index", "Middle", "Ring", "Pinky"] as const;

const Developer = ({ pose, position = [0, 0, 0], rotationY = 0, seed = 0, lookYaw = 0, active = true }: Props) => {
  const { scene } = useGLTF(ASSETS.developer);
  const root = useRef<THREE.Group>(null);

  const rig = useMemo(() => {
    const model = cloneSkinned(scene) as THREE.Object3D;
    const bones: Record<string, THREE.Bone> = {};
    const blinkMeshes: { mesh: THREE.Mesh; idx: number[] }[] = [];
    model.traverse((o) => {
      if ((o as THREE.Bone).isBone) bones[o.name] = o as THREE.Bone;
      const mesh = o as THREE.SkinnedMesh;
      if (mesh.isMesh) {
        mesh.frustumCulled = false;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const dict = mesh.morphTargetDictionary;
        if (dict) {
          const idx = Object.entries(dict)
            .filter(([k]) => /eyeBlink/i.test(k))
            .map(([, i]) => i);
          if (idx.length) blinkMeshes.push({ mesh, idx });
        }
        const mat = mesh.material as THREE.MeshStandardMaterial;
        if (mat?.isMeshStandardMaterial) {
          mat.envMapIntensity = 0.9;
          if (/body/i.test(mat.name)) mat.roughness = 0.62;
        }
      }
    });
    const rest = Object.values(bones).map((b) => [b, b.quaternion.clone()] as const);
    return { model, bones, rest, blinkMeshes };
  }, [scene]);

  const seated = pose !== "whiteboard";
  const nextBlink = useRef(1 + Math.random() * 3);

  useFrame(({ clock }) => {
    if (!active || !root.current || !isShown(root.current)) return;
    const t = clock.getElapsedTime() + seed * 7.3;
    const B = rig.bones;

    for (const [b, q] of rig.rest) b.quaternion.copy(q);
    rig.model.updateMatrixWorld(true);
    rig.model.getWorldQuaternion(_rootQ);

    const breathe = Math.sin(t * 1.5) * 0.012;

    if (seated) {
      // Legs: thighs forward, shins down, feet flat
      const kneeOut = 0.12;
      aim(B.LeftUpLeg, B.LeftLeg, v(kneeOut, -0.04, 1));
      aim(B.RightUpLeg, B.RightLeg, v(-kneeOut, -0.04, 1));
      aim(B.LeftLeg, B.LeftFoot, v(0.02, -1, 0.1));
      aim(B.RightLeg, B.RightFoot, v(-0.02, -1, 0.16));
      aim(B.LeftFoot, B.LeftToeBase, v(0.05, -0.25, 1));
      aim(B.RightFoot, B.RightToeBase, v(-0.05, -0.25, 1));
    }

    // Torso
    const lean = pose === "mouse" ? -0.03 : pose === "whiteboard" ? 0.02 : 0.06;
    turn(B.Spine, X, lean * 0.5 + breathe);
    turn(B.Spine1, X, lean * 0.35);
    turn(B.Spine2, X, lean * 0.25 + breathe);
    if (pose === "whiteboard") turn(B.Spine1, Y, -0.25);

    // Head: settle on the screen, occasional glances
    const glance = Math.sin(t * 0.37) * 0.06 + Math.max(0, Math.sin(t * 0.13)) ** 8 * 0.35;
    const yaw =
      pose === "glance" ? lookYaw + Math.sin(t * 0.25) * 0.25 : pose === "whiteboard" ? -0.35 + Math.sin(t * 0.6) * 0.08 : lookYaw + glance;
    turn(B.Neck, Y, yaw * 0.4);
    turn(B.Head, Y, yaw * 0.6);
    const pitch = pose === "whiteboard" ? -0.12 : 0.1 + Math.sin(t * 0.9) * 0.02;
    turn(B.Neck, X, pitch * 0.5);
    turn(B.Head, X, pitch * 0.5);

    if (pose === "whiteboard") {
      // Right hand writing on a board to the character's right-front
      const wx = Math.sin(t * 2.2) * 0.12;
      const wy = Math.sin(t * 4.4) * 0.06 + Math.sin(t * 0.7) * 0.05;
      aim(B.RightArm, B.RightForeArm, v(-0.55, 0.05 + wy * 0.5, 0.82));
      aim(B.RightForeArm, B.RightHand, v(-0.25 + wx, 0.62 + wy, 0.74));
      aim(B.RightHand, B.RightHandMiddle1, v(-0.15 + wx, 0.35, 0.92));
      // Left arm relaxed, holding the marker cap
      aim(B.LeftArm, B.LeftForeArm, v(0.14, -0.98, 0.08));
      aim(B.LeftForeArm, B.LeftHand, v(0.02, -0.55, 0.83));
      for (const f of FINGERS) {
        aim(B[`RightHand${f}1`], B[`RightHand${f}2`], v(-0.2, 0.0, 0.98));
        aim(B[`RightHand${f}2`], B[`RightHand${f}3`], v(-0.1, -0.6, 0.8));
      }
    } else {
      // Arms to the keyboard; elbows by the body
      const tapL = Math.sin(t * 9.1 + 0.6) * 0.5 + Math.sin(t * 13.7) * 0.5;
      const tapR = Math.sin(t * 10.3 + 2.1) * 0.5 + Math.sin(t * 15.1 + 1.3) * 0.5;
      const typing = pose === "mouse" ? 0 : 1;

      aim(B.LeftArm, B.LeftForeArm, v(0.2, -0.7, 0.6));
      aim(B.LeftForeArm, B.LeftHand, v(-0.4, 0.3 + tapL * 0.03 * typing, 0.87));
      aim(B.LeftHand, B.LeftHandMiddle1, v(-0.15, -0.3 + tapL * 0.06 * typing, 0.94));
      twist(B.LeftHand, B.LeftHandMiddle1, -0.2);

      if (pose === "mouse") {
        aim(B.RightArm, B.RightForeArm, v(-0.3, -0.7, 0.6));
        aim(B.RightForeArm, B.RightHand, v(-0.02, 0.26, 0.96));
        aim(B.RightHand, B.RightHandMiddle1, v(0.02 + Math.sin(t * 1.3) * 0.05, -0.25, 0.96));
      } else {
        aim(B.RightArm, B.RightForeArm, v(-0.2, -0.7, 0.6));
        aim(B.RightForeArm, B.RightHand, v(0.4, 0.3 + tapR * 0.03, 0.87));
        aim(B.RightHand, B.RightHandMiddle1, v(0.15, -0.3 + tapR * 0.06, 0.94));
      }
      twist(B.RightHand, B.RightHandMiddle1, 0.2);

      // Fingers curl over the keys; each finger taps on its own rhythm
      FINGERS.forEach((f, i) => {
        const pL = Math.max(0, Math.sin(t * (11 + i * 2.3) + i * 1.7)) * typing;
        const pR = Math.max(0, Math.sin(t * (12 + i * 1.9) + i * 2.9)) * typing;
        aim(B[`LeftHand${f}1`], B[`LeftHand${f}2`], v(-0.05, -0.35 - pL * 0.35, 0.94));
        aim(B[`LeftHand${f}2`], B[`LeftHand${f}3`], v(0, -0.85, 0.5));
        aim(B[`RightHand${f}1`], B[`RightHand${f}2`], v(0.05, -0.35 - pR * 0.35, 0.94));
        aim(B[`RightHand${f}2`], B[`RightHand${f}3`], v(0, -0.85, 0.5));
      });
    }

    // Ponytail follows the head a little
    turn(B.Ponytail1, X, Math.sin(t * 1.3) * 0.05 - 0.05);
    turn(B.Ponytail1, Z, Math.sin(t * 0.9) * 0.04);

    // Blinking
    if (t > nextBlink.current) nextBlink.current = t + 2 + Math.random() * 4;
    const blink = Math.max(0, 1 - Math.abs(t - (nextBlink.current - 0.12)) / 0.08);
    for (const { mesh, idx } of rig.blinkMeshes) {
      if (mesh.morphTargetInfluences) idx.forEach((i) => (mesh.morphTargetInfluences![i] = blink));
    }
  });

  return (
    <group ref={root} position={[position[0], position[1] - (seated ? SEAT_DROP : 0), position[2]]} rotation-y={rotationY}>
      <primitive object={rig.model} />
    </group>
  );
};

useGLTF.preload(ASSETS.developer);

export default Developer;
