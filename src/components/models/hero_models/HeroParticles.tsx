import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";

export type HeroScrollState = { morph: number };

const VERT = /* glsl */ `
  uniform float uMorph;
  uniform float uTime;
  uniform float uIntro;
  uniform float uSize;
  uniform float uPixelRatio;

  attribute vec3 aSphere;
  attribute vec3 aKnot;
  attribute vec3 aGrid;
  attribute float aRandom;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    // Per-particle staggered progress so shapes dissolve rather than snap
    float d = aRandom * 0.35;
    float m1 = smoothstep(d, d + 0.65, clamp(uMorph, 0.0, 1.0));
    float m2 = smoothstep(d, d + 0.65, clamp(uMorph - 1.0, 0.0, 1.0));

    vec3 p = mix(aSphere, aKnot, m1);
    p = mix(p, aGrid, m2);

    // Burst outward mid-transition
    float burst = sin(m1 * 3.14159) + sin(m2 * 3.14159);
    p += normalize(p + 0.0001) * burst * (0.25 + aRandom * 0.6);

    // Intro: particles fly in from far away and assemble
    p *= mix(4.0 + aRandom * 6.0, 1.0, uIntro);

    // Ambient drift
    p += vec3(
      sin(uTime * 0.6 + aRandom * 20.0),
      cos(uTime * 0.5 + aRandom * 15.0),
      sin(uTime * 0.4 + aRandom * 10.0)
    ) * 0.035;

    // Rolling wave across the grid
    p.y += m2 * sin(p.x * 1.1 + uTime * 0.9) * cos(p.z * 1.3 + uTime * 0.7) * 0.32;

    vec4 mv = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = uSize * uPixelRatio * (0.55 + aRandom) / -mv.z;

    vec3 violet = vec3(0.66, 0.33, 0.97);
    vec3 indigo = vec3(0.39, 0.40, 0.95);
    vec3 cyan   = vec3(0.02, 0.71, 0.83);
    vColor = mix(violet, indigo, clamp(p.y * 0.22 + 0.5, 0.0, 1.0));
    vColor = mix(vColor, cyan, m2 * step(0.82, aRandom));
    vColor = mix(vColor, vec3(1.0), step(0.97, aRandom) * 0.6);

    vAlpha = (0.3 + aRandom * 0.7) * uIntro;
  }
`;

const FRAG = /* glsl */ `
  varying vec3 vColor;
  varying float vAlpha;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(vColor, a * a * vAlpha);
  }
`;

function buildShapes(count: number) {
  const sphere = new Float32Array(count * 3);
  const knot = new Float32Array(count * 3);
  const grid = new Float32Array(count * 3);
  const random = new Float32Array(count);

  const golden = Math.PI * (3 - Math.sqrt(5));
  const side = Math.ceil(Math.sqrt(count));
  const tilt = 0.55;

  for (let i = 0; i < count; i++) {
    const i3 = i * 3;
    random[i] = Math.random();

    // Fibonacci sphere with a faint shell thickness
    const y = 1 - (i / (count - 1)) * 2;
    const r = Math.sqrt(1 - y * y);
    const th = golden * i;
    const R = 2.3 + (Math.random() - 0.5) * 0.12;
    sphere[i3] = Math.cos(th) * r * R;
    sphere[i3 + 1] = y * R;
    sphere[i3 + 2] = Math.sin(th) * r * R;

    // (2,3) torus knot with a fuzzy tube
    const t = (i / count) * Math.PI * 2;
    const kr = Math.cos(3 * t) + 2;
    const tube = 0.28 * Math.cbrt(Math.random());
    const a = Math.random() * Math.PI * 2;
    const b = Math.random() * Math.PI;
    knot[i3] = (kr * Math.cos(2 * t)) * 0.78 + tube * Math.sin(b) * Math.cos(a);
    knot[i3 + 1] = (kr * Math.sin(2 * t)) * 0.78 + tube * Math.sin(b) * Math.sin(a);
    knot[i3 + 2] = -Math.sin(3 * t) * 0.78 + tube * Math.cos(b);

    // Tilted plane grid
    const gx = ((i % side) / side - 0.5) * 11;
    const gz = (Math.floor(i / side) / side - 0.5) * 7;
    grid[i3] = gx;
    grid[i3 + 1] = -gz * Math.sin(tilt) - 0.4;
    grid[i3 + 2] = gz * Math.cos(tilt);
  }

  return { sphere, knot, grid, random };
}

const smooth = (x: number) => {
  const t = Math.min(Math.max(x, 0), 1);
  return t * t * (3 - 2 * t);
};

type FieldProps = {
  state: MutableRefObject<HeroScrollState>;
  count: number;
  isMobile: boolean;
  reducedMotion: boolean;
};

const ParticleField = ({ state, count, isMobile, reducedMotion }: FieldProps) => {
  const group = useRef<THREE.Group>(null);
  const material = useRef<THREE.ShaderMaterial>(null);
  const morph = useRef(0);
  const pointer = useRef({ x: 0, y: 0 });
  const { camera, gl } = useThree();

  useEffect(() => {
    if (isMobile) return;
    const onMove = (e: PointerEvent) => {
      pointer.current.x = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.current.y = -((e.clientY / window.innerHeight) * 2 - 1);
    };
    window.addEventListener("pointermove", onMove, { passive: true });
    return () => window.removeEventListener("pointermove", onMove);
  }, [isMobile]);

  const geometry = useMemo(() => {
    const { sphere, knot, grid, random } = buildShapes(count);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(sphere.slice(), 3));
    g.setAttribute("aSphere", new THREE.BufferAttribute(sphere, 3));
    g.setAttribute("aKnot", new THREE.BufferAttribute(knot, 3));
    g.setAttribute("aGrid", new THREE.BufferAttribute(grid, 3));
    g.setAttribute("aRandom", new THREE.BufferAttribute(random, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 20);
    return g;
  }, [count]);

  const uniforms = useMemo(
    () => ({
      uMorph: { value: 0 },
      uTime: { value: 0 },
      uIntro: { value: reducedMotion ? 1 : 0 },
      uSize: { value: isMobile ? 42 : 34 },
      uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
    }),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    []
  );

  useFrame(({ clock }, delta) => {
    const u = material.current?.uniforms;
    const g = group.current;
    if (!u || !g) return;

    const t = clock.getElapsedTime();
    morph.current = THREE.MathUtils.damp(morph.current, state.current.morph, 6, delta);
    const m = morph.current;
    const m1 = smooth(m);
    const m2 = smooth(m - 1);

    u.uMorph.value = m;
    if (!reducedMotion) {
      u.uTime.value = t;
      u.uIntro.value = 1 - Math.pow(1 - Math.min(t / 2.4, 1), 4);
    }

    // Shape sits beside the copy for each chapter: right → left → centre
    const targetX = isMobile ? 0 : THREE.MathUtils.lerp(THREE.MathUtils.lerp(2.6, -2.4, m1), 0, m2);
    // Mobile: sphere sits low under the CTAs, knot rises above the bottom copy, grid centres
    const targetY = isMobile ? THREE.MathUtils.lerp(THREE.MathUtils.lerp(-3.6, 1.3, m1), -0.4, m2) : 0;
    g.position.x = THREE.MathUtils.damp(g.position.x, targetX, 4, delta);
    g.position.y = THREE.MathUtils.damp(g.position.y, targetY, 4, delta);

    const spin = reducedMotion ? 0 : t * 0.06 * (1 - m2);
    g.rotation.y = spin + m * Math.PI * 0.55 * (1 - m2) + pointer.current.x * 0.25;
    g.rotation.x = THREE.MathUtils.damp(g.rotation.x, -pointer.current.y * 0.18 + m1 * 0.25 * (1 - m2), 3, delta);
    g.rotation.z = m1 * (1 - m2) * 0.35;

    camera.position.z = THREE.MathUtils.lerp(isMobile ? 12 : 9.5, isMobile ? 13 : 8.5, m1) - m2 * 0.5;
  });

  return (
    <group ref={group}>
      <points geometry={geometry} frustumCulled={false}>
        <shaderMaterial
          ref={material}
          vertexShader={VERT}
          fragmentShader={FRAG}
          uniforms={uniforms}
          transparent
          depthWrite={false}
          blending={THREE.AdditiveBlending}
        />
      </points>
    </group>
  );
};

type SceneProps = {
  state: MutableRefObject<HeroScrollState>;
  active: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
};

const HeroParticles = ({ state, active, isMobile, reducedMotion }: SceneProps) => (
  <Canvas
    frameloop={active ? "always" : "never"}
    dpr={[1, isMobile ? 1.5 : 2]}
    camera={{ position: [0, 0, 9.5], fov: 45 }}
    gl={{ antialias: false, alpha: true, powerPreference: "high-performance" }}
    style={{ pointerEvents: "none" }}
  >
    <ParticleField
      state={state}
      count={isMobile ? 4500 : 11000}
      isMobile={isMobile}
      reducedMotion={reducedMotion}
    />
  </Canvas>
);

export default HeroParticles;
