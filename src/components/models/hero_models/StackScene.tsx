import { useEffect, useMemo, useRef, type MutableRefObject, type ReactNode } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Html } from "@react-three/drei";
import * as THREE from "three";

/* ──────────────────────────────────────────────────────────────
   "The Stack" — an exploded, holographic software architecture.
   Five layers (Frontend → APIs → AI → Data → Cloud) stacked in
   space, connected by flowing data packets. `state.chapter`
   (0…6, driven by GSAP ScrollTrigger) flies the camera through it.
   ────────────────────────────────────────────────────────────── */

export type StackState = { chapter: number };

const STACK_LAYERS = [
  { id: "frontend", label: "Frontend", color: "#a855f7" },
  { id: "api", label: "APIs & Services", color: "#818cf8" },
  { id: "ai", label: "AI & LLMs", color: "#e879f9" },
  { id: "data", label: "Data", color: "#22d3ee" },
  { id: "cloud", label: "Cloud & DevOps", color: "#34d399" },
] as const;

const GAP = 2.6;
const W = 6;
const D = 4;
const layerY = (i: number) => -i * GAP;
const CENTER_Y = layerY(2);

const clamp01 = (x: number) => Math.min(Math.max(x, 0), 1);
const smooth = (x: number) => {
  const t = clamp01(x);
  return t * t * (3 - 2 * t);
};

/* ───────────────────────── Materials ───────────────────────── */
// Every material exposes uOpacity + uTime so a layer can drive them all at once.

const holoMaterial = (color: string, strength = 1) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uStrength: { value: strength },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying float vTop;
      void main() {
        vUv = uv;
        vTop = step(0.5, normal.y);
        vec4 p = vec4(position, 1.0);
        #ifdef USE_INSTANCING
          p = instanceMatrix * p;
        #endif
        gl_Position = projectionMatrix * modelViewMatrix * p;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uStrength;
      varying vec2 vUv;
      varying float vTop;
      void main() {
        vec2 e = min(vUv, 1.0 - vUv);
        float edge = min(e.x, e.y);
        float line = 1.0 - smoothstep(0.0, fwidth(edge) * 1.6, edge);
        float glow = exp(-edge * 12.0) * 0.3;
        float a = (0.045 + vTop * 0.07 + line * 0.95 + glow) * uOpacity * uStrength;
        gl_FragColor = vec4(uColor * (0.75 + line * 0.6), a);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

const plateMaterial = (color: string) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uSize: { value: new THREE.Vector2(W, D) },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor;
      uniform float uOpacity;
      uniform float uTime;
      uniform vec2 uSize;
      varying vec2 vUv;
      void main() {
        vec2 p = vUv * uSize * 2.0;
        vec2 g = abs(fract(p - 0.5) - 0.5) / fwidth(p);
        float grid = 1.0 - min(min(g.x, g.y), 1.0);

        vec2 d = min(vUv, 1.0 - vUv) * uSize;
        float edge = min(d.x, d.y);
        float border = 1.0 - smoothstep(0.0, fwidth(edge) * 1.8, edge);
        float inner = exp(-edge * 2.5);

        // Corner brackets
        float corner = step(max(d.x, d.y), 0.45) * border;

        // Scan sweep
        float sweep = exp(-pow((vUv.x - (fract(uTime * 0.09) * 1.6 - 0.3)) * 7.0, 2.0));

        float a = 0.05 + grid * 0.09 + border * 0.6 + corner * 0.8 + inner * 0.12 + sweep * 0.07;
        gl_FragColor = vec4(uColor * (0.55 + border * 0.7), a * uOpacity);
      }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    side: THREE.DoubleSide,
  });

const lineMaterial = (color: string, alpha = 0.35) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uAlpha: { value: alpha },
    },
    vertexShader: /* glsl */ `
      void main() { gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uColor; uniform float uOpacity; uniform float uAlpha;
      void main() { gl_FragColor = vec4(uColor, uAlpha * uOpacity); }
    `,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

const POINT_FRAG = /* glsl */ `
  uniform vec3 uColor;
  uniform float uOpacity;
  varying float vA;
  varying vec3 vTint;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float a = smoothstep(0.5, 0.0, d);
    gl_FragColor = vec4(mix(uColor, vec3(1.0), vTint.x), a * a * vA * uOpacity);
  }
`;

/** Packets travelling along line segments. */
const packetMaterial = (color: string, size: number, pixelRatio: number) =>
  new THREE.ShaderMaterial({
    uniforms: {
      uColor: { value: new THREE.Color(color) },
      uOpacity: { value: 1 },
      uTime: { value: 0 },
      uSize: { value: size },
      uPixelRatio: { value: pixelRatio },
    },
    vertexShader: /* glsl */ `
      uniform float uTime; uniform float uSize; uniform float uPixelRatio;
      attribute vec3 aStart; attribute vec3 aEnd; attribute float aOffset; attribute float aSpeed;
      varying float vA; varying vec3 vTint;
      void main() {
        float t = fract(uTime * aSpeed + aOffset);
        vec3 p = mix(aStart, aEnd, t);
        vec4 mv = modelViewMatrix * vec4(p, 1.0);
        gl_Position = projectionMatrix * mv;
        gl_PointSize = uSize * uPixelRatio / -mv.z;
        vA = sin(t * 3.14159);
        vTint = vec3(0.35);
      }
    `,
    fragmentShader: POINT_FRAG,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

/* ───────────────────────── Primitives ───────────────────────── */

type Seg = [THREE.Vector3, THREE.Vector3];

const Flow = ({
  segments,
  color,
  perSegment = 3,
  speed = 0.32,
  lineAlpha = 0.28,
  size = 70,
  bidirectional = false,
}: {
  segments: Seg[];
  color: string;
  perSegment?: number;
  speed?: number;
  lineAlpha?: number;
  size?: number;
  bidirectional?: boolean;
}) => {
  const { gl } = useThree();
  const { lineGeo, packetGeo, lineMat, packetMat } = useMemo(() => {
    const lp: number[] = [];
    segments.forEach(([a, b]) => lp.push(a.x, a.y, a.z, b.x, b.y, b.z));
    const lineGeo = new THREE.BufferGeometry();
    lineGeo.setAttribute("position", new THREE.Float32BufferAttribute(lp, 3));

    const n = segments.length * perSegment;
    const start = new Float32Array(n * 3);
    const end = new Float32Array(n * 3);
    const offset = new Float32Array(n);
    const spd = new Float32Array(n);
    let k = 0;
    segments.forEach(([a, b]) => {
      for (let j = 0; j < perSegment; j++, k++) {
        const reverse = bidirectional && j % 2 === 1;
        const [s, e] = reverse ? [b, a] : [a, b];
        start.set([s.x, s.y, s.z], k * 3);
        end.set([e.x, e.y, e.z], k * 3);
        offset[k] = j / perSegment + Math.random() * 0.2;
        spd[k] = speed * (0.75 + Math.random() * 0.5);
      }
    });
    const packetGeo = new THREE.BufferGeometry();
    packetGeo.setAttribute("position", new THREE.BufferAttribute(start.slice(), 3));
    packetGeo.setAttribute("aStart", new THREE.BufferAttribute(start, 3));
    packetGeo.setAttribute("aEnd", new THREE.BufferAttribute(end, 3));
    packetGeo.setAttribute("aOffset", new THREE.BufferAttribute(offset, 1));
    packetGeo.setAttribute("aSpeed", new THREE.BufferAttribute(spd, 1));

    return {
      lineGeo,
      packetGeo,
      lineMat: lineMaterial(color, lineAlpha),
      packetMat: packetMaterial(color, size, Math.min(gl.getPixelRatio(), 2)),
    };
  }, [segments, color, perSegment, speed, lineAlpha, size, bidirectional, gl]);

  return (
    <>
      <lineSegments geometry={lineGeo} material={lineMat} />
      <points geometry={packetGeo} material={packetMat} frustumCulled={false} />
    </>
  );
};

const unitBox = (() => {
  const g = new THREE.BoxGeometry(1, 1, 1);
  g.translate(0, 0.5, 0); // base sits on the plate
  return g;
})();

type Block = { x: number; z: number; w: number; d: number; h: number; y?: number };

/** Instanced holographic boxes; `animate` can mutate each block's matrix per frame. */
const HoloBoxes = ({
  blocks,
  color,
  strength = 1,
  animate,
}: {
  blocks: Block[];
  color: string;
  strength?: number;
  animate?: (i: number, b: Block, t: number, out: { y: number; h: number }) => void;
}) => {
  const ref = useRef<THREE.InstancedMesh>(null);
  const mat = useMemo(() => holoMaterial(color, strength), [color, strength]);
  const tmp = useMemo(() => ({ m: new THREE.Matrix4(), o: { y: 0, h: 0 } }), []);

  const write = (t: number) => {
    const mesh = ref.current;
    if (!mesh) return;
    blocks.forEach((b, i) => {
      tmp.o.y = b.y ?? 0;
      tmp.o.h = b.h;
      animate?.(i, b, t, tmp.o);
      tmp.m.makeScale(b.w, tmp.o.h, b.d).setPosition(b.x, tmp.o.y, b.z);
      mesh.setMatrixAt(i, tmp.m);
    });
    mesh.instanceMatrix.needsUpdate = true;
  };

  useEffect(() => write(0));
  useFrame(() => animate && write(mat.uniforms.uTime.value));

  return <instancedMesh ref={ref} args={[unitBox, mat, blocks.length]} frustumCulled={false} />;
};

const Plate = ({ color }: { color: string }) => {
  const mat = useMemo(() => plateMaterial(color), [color]);
  return (
    <mesh rotation-x={-Math.PI / 2} material={mat}>
      <planeGeometry args={[W, D]} />
    </mesh>
  );
};

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/* ───────────────────────── Layers ───────────────────────── */

const FrontendLayer = ({ color }: { color: string }) => {
  const blocks = useMemo<Block[]>(
    () => [
      { x: 0, z: -1.6, w: 5.4, d: 0.4, h: 0.1 }, // nav
      { x: -2.25, z: 0.3, w: 0.9, d: 3.0, h: 0.1 }, // sidebar
      { x: 0.55, z: -0.7, w: 4.3, d: 0.95, h: 0.16 }, // hero card
      { x: -0.93, z: 0.5, w: 1.3, d: 1.0, h: 0.28 },
      { x: 0.55, z: 0.5, w: 1.3, d: 1.0, h: 0.28 },
      { x: 2.03, z: 0.5, w: 1.3, d: 1.0, h: 0.28 },
      { x: 0.55, z: 1.5, w: 4.3, d: 0.5, h: 0.08 }, // footer
    ],
    []
  );
  return (
    <>
      <HoloBoxes
        blocks={blocks}
        color={color}
        animate={(i, b, t, o) => {
          if (i >= 3 && i <= 5) {
            const k = 0.5 + 0.5 * Math.sin(t * 1.3 + i * 1.4);
            o.y = 0.05 + k * 0.35;
            o.h = b.h * (0.7 + k * 0.6);
          } else if (i === 2) {
            o.y = 0.04 + 0.06 * Math.sin(t * 0.8);
          }
        }}
      />
      <Flow
        color={color}
        segments={[
          [v(-2.25, 0.12, -1.1), v(-2.25, 0.12, 1.7)],
          [v(-2.4, 0.12, -1.6), v(2.6, 0.12, -1.6)],
        ]}
        perSegment={2}
        lineAlpha={0}
        size={60}
        speed={0.25}
      />
    </>
  );
};

const ApiLayer = ({ color }: { color: string }) => {
  const nodes = useMemo(
    () => ({
      gateway: v(0, 0.22, 1.35),
      center: v(0, 0.3, 0.05),
      a: v(-2.2, 0.3, -0.2),
      b: v(-0.95, 0.3, -1.25),
      c: v(0.95, 0.3, -1.25),
      d: v(2.2, 0.3, -0.2),
      queue: v(-2.1, 0.18, 1.3),
    }),
    []
  );
  const blocks = useMemo<Block[]>(() => {
    const s = 0.6;
    return [
      { x: 0, z: 1.35, w: 1.4, d: 0.55, h: 0.45 },
      { x: -2.1, z: 1.3, w: 0.9, d: 0.45, h: 0.32 },
      ...[nodes.center, nodes.a, nodes.b, nodes.c, nodes.d].map((p) => ({ x: p.x, z: p.z, w: s, d: s, h: s })),
    ];
  }, [nodes]);
  const segments = useMemo<Seg[]>(() => {
    const { gateway, center, a, b, c, d, queue } = nodes;
    return [
      [gateway, center],
      [gateway, a],
      [gateway, d],
      [center, b],
      [center, c],
      [a, b],
      [d, c],
      [center, queue],
      [b, c],
    ];
  }, [nodes]);
  return (
    <>
      <HoloBoxes
        blocks={blocks}
        color={color}
        animate={(i, b, t, o) => {
          if (i >= 2) o.y = 0.06 * (0.5 + 0.5 * Math.sin(t * 1.6 + i));
        }}
      />
      <Flow segments={segments} color={color} perSegment={3} bidirectional speed={0.45} />
    </>
  );
};

const AiLayer = ({ color }: { color: string }) => {
  const { gl } = useThree();
  const COUNT = 640;
  const NEIGHBOURS = 7;

  const { cloudGeo, cloudMat, highlight, positions } = useMemo(() => {
    const centers = Array.from({ length: 5 }, () =>
      v((Math.random() - 0.5) * 4.4, 0.7 + Math.random() * 0.8, (Math.random() - 0.5) * 2.6)
    );
    const positions = new Float32Array(COUNT * 3);
    const rnd = new Float32Array(COUNT);
    const highlight = new Float32Array(COUNT);
    const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) * 0.55;
    for (let i = 0; i < COUNT; i++) {
      const c = centers[i % centers.length];
      positions.set([c.x + gauss(), c.y + gauss() * 0.6, c.z + gauss()], i * 3);
      rnd[i] = Math.random();
    }
    const cloudGeo = new THREE.BufferGeometry();
    cloudGeo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    cloudGeo.setAttribute("aRandom", new THREE.BufferAttribute(rnd, 1));
    cloudGeo.setAttribute("aHighlight", new THREE.BufferAttribute(highlight, 1));

    const cloudMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPixelRatio;
        attribute float aRandom; attribute float aHighlight;
        varying float vA; varying vec3 vTint;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.7 + aRandom * 12.0) * 0.04;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (30.0 + aRandom * 30.0 + aHighlight * 80.0) * uPixelRatio / -mv.z;
          vA = 0.35 + aRandom * 0.45 + aHighlight * 0.6;
          vTint = vec3(aHighlight * 0.7);
        }
      `,
      fragmentShader: POINT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { cloudGeo, cloudMat, highlight, positions };
  }, [color, gl]);

  // Query vector + retrieval lines (RAG nearest-neighbour search)
  const linesRef = useRef<THREE.LineSegments>(null);
  const queryRef = useRef<THREE.Points>(null);
  const beamRef = useRef<THREE.LineSegments>(null);
  const linePositions = useMemo(() => new Float32Array(NEIGHBOURS * 6), []);
  const lineMat = useMemo(() => lineMaterial("#f5d0fe", 0.55), []);
  const queryMat = useMemo(() => packetMaterial("#ffffff", 260, Math.min(gl.getPixelRatio(), 2)), [gl]);
  const beamPositions = useMemo(() => new Float32Array(6), []);
  const beamMat = useMemo(() => lineMaterial(color, 0.4), [color]);
  const prev = useRef<number[]>([]);

  const queryGeo = useMemo(() => {
    const g = new THREE.BufferGeometry();
    const z = new Float32Array(3);
    g.setAttribute("position", new THREE.BufferAttribute(z, 3));
    g.setAttribute("aStart", new THREE.BufferAttribute(new Float32Array(3), 3));
    g.setAttribute("aEnd", new THREE.BufferAttribute(new Float32Array(3), 3));
    g.setAttribute("aOffset", new THREE.BufferAttribute(new Float32Array([0.5]), 1));
    g.setAttribute("aSpeed", new THREE.BufferAttribute(new Float32Array([0]), 1));
    return g;
  }, []);

  useFrame(() => {
    const t = cloudMat.uniforms.uTime.value as number;
    const q = v(Math.sin(t * 0.33) * 2.1, 1.05 + Math.sin(t * 0.5) * 0.35, Math.sin(t * 0.23 + 1) * 1.3);

    // Brute-force kNN over 640 points — trivially cheap per frame
    const best: { i: number; d: number }[] = [];
    for (let i = 0; i < COUNT; i++) {
      const dx = positions[i * 3] - q.x;
      const dy = positions[i * 3 + 1] - q.y;
      const dz = positions[i * 3 + 2] - q.z;
      const d = dx * dx + dy * dy + dz * dz;
      if (best.length < NEIGHBOURS || d < best[best.length - 1].d) {
        best.push({ i, d });
        best.sort((a, b) => a.d - b.d);
        if (best.length > NEIGHBOURS) best.pop();
      }
    }
    prev.current.forEach((i) => (highlight[i] = 0));
    best.forEach(({ i }, k) => {
      highlight[i] = 1;
      linePositions.set([q.x, q.y, q.z, positions[i * 3], positions[i * 3 + 1], positions[i * 3 + 2]], k * 6);
    });
    prev.current = best.map((b) => b.i);
    (cloudGeo.attributes.aHighlight as THREE.BufferAttribute).needsUpdate = true;

    if (linesRef.current) {
      (linesRef.current.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
    const qa = queryGeo.attributes;
    (qa.aStart.array as Float32Array).set([q.x, q.y, q.z]);
    (qa.aEnd.array as Float32Array).set([q.x, q.y, q.z]);
    qa.aStart.needsUpdate = true;
    qa.aEnd.needsUpdate = true;

    beamPositions.set([q.x, q.y, q.z, q.x, 0.02, q.z]);
    if (beamRef.current) {
      (beamRef.current.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }
  });

  return (
    <>
      <points geometry={cloudGeo} material={cloudMat} frustumCulled={false} />
      <lineSegments ref={linesRef} material={lineMat} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[linePositions, 3]} />
        </bufferGeometry>
      </lineSegments>
      <lineSegments ref={beamRef} material={beamMat} frustumCulled={false}>
        <bufferGeometry>
          <bufferAttribute attach="attributes-position" args={[beamPositions, 3]} />
        </bufferGeometry>
      </lineSegments>
      <points ref={queryRef} geometry={queryGeo} material={queryMat} frustumCulled={false} />
    </>
  );
};

const DataLayer = ({ color }: { color: string }) => {
  const { gl } = useThree();
  const dbs = useMemo(() => [v(-1.9, 0, -0.55), v(0, 0, -0.55), v(1.9, 0, -0.55)], []);
  const cylMat = useMemo(() => holoMaterial(color), [color]);
  const cylGeo = useMemo(() => {
    const g = new THREE.CylinderGeometry(0.55, 0.55, 1.1, 40, 3, true);
    g.translate(0, 0.55, 0);
    return g;
  }, []);
  const ringGeo = useMemo(() => {
    const pts: number[] = [];
    [0, 0.37, 0.73, 1.1].forEach((y) => {
      for (let i = 0; i < 48; i++) {
        const a0 = (i / 48) * Math.PI * 2;
        const a1 = ((i + 1) / 48) * Math.PI * 2;
        pts.push(Math.cos(a0) * 0.55, y, Math.sin(a0) * 0.55, Math.cos(a1) * 0.55, y, Math.sin(a1) * 0.55);
      }
    });
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(pts, 3));
    return g;
  }, []);
  const ringMat = useMemo(() => lineMaterial(color, 0.7), [color]);

  // Table rows: a grid of records with a travelling "write" wave
  const { rowGeo, rowMat } = useMemo(() => {
    const cols = 28;
    const rows = 6;
    const pos = new Float32Array(cols * rows * 3);
    let k = 0;
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++, k++) pos.set([-2.7 + (c / (cols - 1)) * 5.4, 0.04, 0.75 + r * 0.22], k * 3);
    const rowGeo = new THREE.BufferGeometry();
    rowGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    const rowMat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color(color) },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPixelRatio;
        varying float vA; varying vec3 vTint;
        void main() {
          float w = pow(0.5 + 0.5 * sin(position.x * 1.6 - uTime * 2.4 + position.z * 4.0), 10.0);
          vec4 mv = modelViewMatrix * vec4(position + vec3(0.0, w * 0.12, 0.0), 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (26.0 + w * 50.0) * uPixelRatio / -mv.z;
          vA = 0.25 + w * 0.75;
          vTint = vec3(w * 0.6);
        }
      `,
      fragmentShader: POINT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { rowGeo, rowMat };
  }, [color, gl]);

  const replication = useMemo<Seg[]>(
    () => [
      [v(-1.35, 0.55, -0.55), v(-0.55, 0.55, -0.55)],
      [v(0.55, 0.55, -0.55), v(1.35, 0.55, -0.55)],
      [v(-1.9, 0.02, 0.75), v(-1.9, 0.02, 0.0)],
      [v(0, 0.02, 0.75), v(0, 0.02, 0.0)],
      [v(1.9, 0.02, 0.75), v(1.9, 0.02, 0.0)],
    ],
    []
  );

  return (
    <>
      {dbs.map((p, i) => (
        <group key={i} position={p}>
          <mesh geometry={cylGeo} material={cylMat} />
          <lineSegments geometry={ringGeo} material={ringMat} />
        </group>
      ))}
      <points geometry={rowGeo} material={rowMat} frustumCulled={false} />
      <Flow segments={replication} color={color} perSegment={3} bidirectional speed={0.5} lineAlpha={0.2} />
    </>
  );
};

const CloudLayer = ({ color }: { color: string }) => {
  const curve = useMemo(
    () =>
      new THREE.CatmullRomCurve3(
        [
          v(-2.4, 0.08, -1.35),
          v(0, 0.08, -1.65),
          v(2.4, 0.08, -1.35),
          v(2.65, 0.08, 0),
          v(2.4, 0.08, 1.35),
          v(0, 0.08, 1.65),
          v(-2.4, 0.08, 1.35),
          v(-2.65, 0.08, 0),
        ],
        true,
        "catmullrom",
        0.6
      ),
    []
  );
  const pathGeo = useMemo(() => new THREE.BufferGeometry().setFromPoints(curve.getPoints(200)), [curve]);
  const pathMat = useMemo(() => lineMaterial(color, 0.55), [color]);

  const CONTAINERS = 8;
  const containers = useMemo<Block[]>(
    () => Array.from({ length: CONTAINERS }, () => ({ x: 0, z: 0, w: 0.3, d: 0.3, h: 0.3 })),
    []
  );
  const stages = useMemo<Block[]>(
    () =>
      [0.0, 0.25, 0.5, 0.75].map((u) => {
        const p = curve.getPointAt(u);
        return { x: p.x, z: p.z, w: 0.12, d: 0.12, h: 0.9 };
      }),
    [curve]
  );
  // Kubernetes-style pod grid that autoscales
  const pods = useMemo<Block[]>(() => {
    const out: Block[] = [];
    for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) out.push({ x: -1.05 + c * 0.7, z: -0.55 + r * 0.55, w: 0.42, d: 0.36, h: 0.3 });
    return out;
  }, []);
  const tmp = useMemo(() => new THREE.Vector3(), []);

  return (
    <>
      <lineLoop geometry={pathGeo} material={pathMat} />
      <HoloBoxes blocks={stages} color={color} strength={1.2} />
      <HoloBoxes
        blocks={containers}
        color="#a7f3d0"
        animate={(i, _b, t, o) => {
          curve.getPointAt((t * 0.045 + i / CONTAINERS) % 1, tmp);
          containers[i].x = tmp.x;
          containers[i].z = tmp.z;
          o.y = 0.08 + Math.abs(Math.sin(t * 2 + i)) * 0.05;
        }}
      />
      <HoloBoxes
        blocks={pods}
        color={color}
        animate={(i, b, t, o) => {
          const load = 0.5 + 0.5 * Math.sin(t * 0.9 + (i % 4) * 0.8 + Math.floor(i / 4) * 1.7);
          o.h = b.h * (0.35 + load * 1.6);
        }}
      />
    </>
  );
};

/* ───────────────────────── Scene graph ───────────────────────── */

type Shared = {
  c: number;
  t: number;
  overview: number;
  focus: number[];
  appear: number[];
};

const Layer = ({
  index,
  shared,
  showLabel,
  children,
}: {
  index: number;
  showLabel: boolean;
  shared: MutableRefObject<Shared>;
  children: ReactNode;
}) => {
  const group = useRef<THREE.Group>(null);
  const label = useRef<HTMLDivElement>(null);
  const layer = STACK_LAYERS[index];

  useFrame(() => {
    const g = group.current;
    if (!g) return;
    const s = shared.current;
    const focus = s.focus[index];
    const appear = s.appear[index];
    const opacity = (0.13 + 0.87 * focus) * appear;
    g.position.y = layerY(index) - (1 - appear) * 3;
    g.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (m?.uniforms?.uOpacity) {
        m.uniforms.uOpacity.value = opacity;
        m.uniforms.uTime.value = s.t;
      }
    });
    if (label.current) label.current.style.opacity = String(clamp01(1 - s.c * 1.5) * appear);
  });

  return (
    <group ref={group} position-y={layerY(index)}>
      <Plate color={layer.color} />
      {children}
      {showLabel && (
      <Html position={[W / 2 + 0.05, 0, -D / 2]} zIndexRange={[5, 0]} style={{ pointerEvents: "none" }}>
        <div
          ref={label}
          className="flex -translate-y-1/2 items-center gap-2 whitespace-nowrap pl-3 font-mono text-[10px] uppercase tracking-[0.16em]"
          style={{ color: layer.color, opacity: 0 }}
        >
          <span className="h-px w-6" style={{ background: layer.color }} />
          <span className="text-[#64748b]">0{index + 1}</span>
          {layer.label}
        </div>
      </Html>
      )}
    </group>
  );
};

const VerticalBeams = ({ shared }: { shared: MutableRefObject<Shared> }) => {
  const group = useRef<THREE.Group>(null);
  const segments = useMemo<Seg[]>(() => {
    const anchors: [number, number][] = [
      [-1.6, 0.9],
      [0.4, -0.9],
      [2.0, 0.6],
    ];
    const out: Seg[] = [];
    for (let i = 0; i < STACK_LAYERS.length - 1; i++) {
      anchors.forEach(([x, z], k) => {
        const jitter = ((i + k) % 3) * 0.3 - 0.3;
        out.push([v(x + jitter, layerY(i) - 0.02, z), v(x + jitter, layerY(i + 1) + 0.02, z)]);
      });
    }
    return out;
  }, []);

  useFrame(() => {
    const s = shared.current;
    const vis = Math.max(s.overview, 0.35) * Math.min(...s.appear);
    group.current?.traverse((o) => {
      const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
      if (m?.uniforms?.uOpacity) {
        m.uniforms.uOpacity.value = vis;
        m.uniforms.uTime.value = s.t;
      }
    });
  });

  return (
    <group ref={group}>
      <Flow segments={segments} color="#c4b5fd" perSegment={2} bidirectional speed={0.38} lineAlpha={0.14} size={80} />
    </group>
  );
};

const Dust = ({ shared }: { shared: MutableRefObject<Shared> }) => {
  const { gl } = useThree();
  const { geo, mat } = useMemo(() => {
    const n = 700;
    const pos = new Float32Array(n * 3);
    const rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      pos.set([(Math.random() - 0.5) * 28, CENTER_Y + (Math.random() - 0.5) * 26, (Math.random() - 0.5) * 24], i * 3);
      rnd[i] = Math.random();
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aRandom", new THREE.BufferAttribute(rnd, 1));
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        uColor: { value: new THREE.Color("#a78bfa") },
        uOpacity: { value: 1 },
        uTime: { value: 0 },
        uPixelRatio: { value: Math.min(gl.getPixelRatio(), 2) },
      },
      vertexShader: /* glsl */ `
        uniform float uTime; uniform float uPixelRatio; attribute float aRandom;
        varying float vA; varying vec3 vTint;
        void main() {
          vec3 p = position;
          p.y += sin(uTime * 0.2 + aRandom * 30.0) * 0.4;
          p.x += cos(uTime * 0.15 + aRandom * 20.0) * 0.3;
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          gl_Position = projectionMatrix * mv;
          gl_PointSize = (14.0 + aRandom * 26.0) * uPixelRatio / -mv.z;
          vA = 0.15 + aRandom * 0.35;
          vTint = vec3(0.2);
        }
      `,
      fragmentShader: POINT_FRAG,
      transparent: true,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    return { geo, mat };
  }, [gl]);

  useFrame(() => {
    mat.uniforms.uTime.value = shared.current.t;
    mat.uniforms.uOpacity.value = Math.min(1, shared.current.t * 0.5 + 0.2);
  });

  return <points geometry={geo} material={mat} frustumCulled={false} />;
};

/* Camera keyframes per chapter: orbit params around a target on the stack. */
type Key = { y: number; az: number; el: number; r: number; rMobile: number; ox: number; oyMobile: number };
const KEYS: Key[] = [
  { y: CENTER_Y + 0.5, az: 0.72, el: 0.34, r: 22.5, rMobile: 44, ox: -0.2, oyMobile: -0.27 }, // overview
  { y: layerY(0) + 0.3, az: 0.5, el: 0.7, r: 8.8, rMobile: 15, ox: -0.21, oyMobile: 0.17 }, // frontend
  { y: layerY(1) + 0.3, az: -0.5, el: 0.6, r: 8.6, rMobile: 15, ox: -0.21, oyMobile: 0.17 }, // api
  { y: layerY(2) + 1.0, az: 0.3, el: 0.4, r: 7.0, rMobile: 12.5, ox: -0.21, oyMobile: 0.17 }, // ai
  { y: layerY(3) + 0.3, az: -0.45, el: 0.62, r: 8.6, rMobile: 15, ox: -0.21, oyMobile: 0.17 }, // data
  { y: layerY(4) + 0.2, az: 0.45, el: 0.82, r: 8.8, rMobile: 15, ox: -0.21, oyMobile: 0.17 }, // cloud
  { y: CENTER_Y - 0.3, az: -0.62, el: 0.3, r: 25, rMobile: 50, ox: -0.2, oyMobile: -0.08 }, // outro
];

const Rig = ({
  state,
  shared,
  isMobile,
  reducedMotion,
}: {
  state: MutableRefObject<StackState>;
  shared: MutableRefObject<Shared>;
  isMobile: boolean;
  reducedMotion: boolean;
}) => {
  const { camera, size } = useThree();
  const pointer = useRef({ x: 0, y: 0, sx: 0, sy: 0 });
  const target = useMemo(() => new THREE.Vector3(), []);
  const start = useRef<number | null>(null);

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
    const s = shared.current;
    const now = clock.getElapsedTime();
    if (start.current === null) start.current = now;
    const t = reducedMotion ? 0 : now;
    s.t = t;

    // Damped chapter value
    s.c = THREE.MathUtils.damp(s.c, state.current.chapter, 5, delta);
    const c = Math.min(Math.max(s.c, 0), KEYS.length - 1);

    // Intro: layers rise in one after another
    const intro = reducedMotion ? 1 : clamp01((now - start.current) / 2.6);
    s.appear = STACK_LAYERS.map((_, i) => smooth(intro * 1.7 - i * 0.14));

    // Focus: overview shows everything; chapters 1–5 spotlight one layer
    s.overview = clamp01(Math.max(1 - c, c - (KEYS.length - 2)));
    s.focus = STACK_LAYERS.map((_, i) => Math.max(s.overview, 1 - Math.min(Math.abs(c - (i + 1)), 1)));

    // Camera between keyframes
    const k = Math.min(Math.floor(c), KEYS.length - 2);
    const f = smooth(c - k);
    const a = KEYS[k];
    const b = KEYS[k + 1];
    const lerp = THREE.MathUtils.lerp;
    const p = pointer.current;
    p.sx = THREE.MathUtils.damp(p.sx, p.x, 2.5, delta);
    p.sy = THREE.MathUtils.damp(p.sy, p.y, 2.5, delta);

    const introPull = 1 + (1 - smooth(intro)) * 0.55;
    const az = lerp(a.az, b.az, f) + p.sx * 0.12 + Math.sin(t * 0.12) * 0.07 + (1 - smooth(intro)) * 0.6;
    const el = lerp(a.el, b.el, f) + p.sy * 0.05;
    const r = (isMobile ? lerp(a.rMobile, b.rMobile, f) : lerp(a.r, b.r, f)) * introPull;
    target.set(0, lerp(a.y, b.y, f), 0);

    camera.position.set(
      target.x + r * Math.cos(el) * Math.sin(az),
      target.y + r * Math.sin(el),
      target.z + r * Math.cos(el) * Math.cos(az)
    );
    camera.lookAt(target);

    // Shift the projected image so the 3D sits beside the copy
    const ox = isMobile ? 0 : lerp(a.ox, b.ox, f);
    const oy = isMobile ? lerp(a.oyMobile, b.oyMobile, f) : 0;
    (camera as THREE.PerspectiveCamera).setViewOffset(
      size.width,
      size.height,
      ox * size.width,
      oy * size.height,
      size.width,
      size.height
    );
  });

  return null;
};

const LAYER_COMPONENTS = [FrontendLayer, ApiLayer, AiLayer, DataLayer, CloudLayer];

type Props = {
  state: MutableRefObject<StackState>;
  active: boolean;
  isMobile: boolean;
  reducedMotion: boolean;
};

const StackScene = ({ state, active, isMobile, reducedMotion }: Props) => {
  const shared = useRef<Shared>({
    c: 0,
    t: 0,
    overview: 1,
    focus: STACK_LAYERS.map(() => 1),
    appear: STACK_LAYERS.map(() => (reducedMotion ? 1 : 0)),
  });

  return (
    <Canvas
      frameloop={active ? "always" : "never"}
      dpr={[1, isMobile ? 1.5 : 1.75]}
      camera={{ position: [12, 2, 12], fov: 40, near: 0.1, far: 120 }}
      gl={{ antialias: true, alpha: true, powerPreference: "high-performance" }}
      style={{ pointerEvents: "none" }}
    >
      <Rig state={state} shared={shared} isMobile={isMobile} reducedMotion={reducedMotion} />
      <Dust shared={shared} />
      <VerticalBeams shared={shared} />
      {LAYER_COMPONENTS.map((Comp, i) => (
        <Layer key={STACK_LAYERS[i].id} index={i} shared={shared} showLabel={!isMobile}>
          <Comp color={STACK_LAYERS[i].color} />
        </Layer>
      ))}
    </Canvas>
  );
};

export default StackScene;
