import type * as THREE from "three";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";

// One shared KTX2 (Basis) transcoder for GPU-compressed textures.
// Transcoder files live in /public/basis.
let loader: KTX2Loader | null = null;

// Typed structurally: drei hands us three-stdlib's GLTFLoader, not three's.
// The two KTX2Loader classes are runtime-compatible; only their TS types differ.
type AnyGLTFLoader = { setKTX2Loader: (l: never) => unknown };
export const withKTX2 = (gl: THREE.WebGLRenderer) => (gltf: AnyGLTFLoader) => {
  if (!loader) loader = new KTX2Loader().setTranscoderPath("/basis/").detectSupport(gl);
  gltf.setKTX2Loader(loader as never);
};
