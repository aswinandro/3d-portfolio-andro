import { createContext, useContext } from "react";

/* ──────────────────────────────────────────────────────────────
   Device quality tiers. The tier is guessed up front from the
   device, then stepped down at runtime if frame rate drops.
   "off" = no WebGL / data saver: the poster image is shown instead.
   ────────────────────────────────────────────────────────────── */

export type Tier = "high" | "medium" | "low" | "off";

export type Quality = {
  tier: Exclude<Tier, "off">;
  dpr: [number, number];
  multisampling: number;
  ao: boolean;
  bloom: boolean;
  postprocessing: boolean;
  contactShadows: boolean;
  /** Repaint rate for screens in the focused room / other rooms (fps; 0 = frozen). */
  screenFps: [number, number];
  /** Canvas resolution scale for screens. */
  screenScale: number;
  /** Always use the low-detail character mesh. */
  lowPolyPeople: boolean;
  /** Screen emissive multiplier (> 1 feeds bloom). */
  screenGlow: number;
};

export const QUALITY: Record<Quality["tier"], Quality> = {
  high: {
    tier: "high",
    dpr: [1, 1.5],
    multisampling: 2,
    ao: true,
    bloom: true,
    postprocessing: true,
    contactShadows: true,
    screenFps: [10, 0],
    screenScale: 0.8,
    lowPolyPeople: false,
    screenGlow: 1.35,
  },
  medium: {
    tier: "medium",
    dpr: [1, 1.25],
    multisampling: 0,
    ao: false,
    bloom: true,
    postprocessing: true,
    contactShadows: true,
    screenFps: [7, 0],
    screenScale: 0.6,
    lowPolyPeople: false,
    screenGlow: 1.3,
  },
  low: {
    tier: "low",
    dpr: [0.75, 1],
    multisampling: 0,
    ao: false,
    bloom: false,
    postprocessing: false,
    contactShadows: false,
    screenFps: [4, 0],
    screenScale: 0.45,
    lowPolyPeople: true,
    screenGlow: 1,
  },
};

export const STEP_DOWN: Record<Quality["tier"], Quality["tier"] | null> = { high: "medium", medium: "low", low: null };

type NavigatorHints = Navigator & {
  deviceMemory?: number;
  connection?: { saveData?: boolean; effectiveType?: string };
};

function hasWebGL2() {
  try {
    const c = document.createElement("canvas");
    return !!c.getContext("webgl2");
  } catch {
    return false;
  }
}

export function detectTier(): Tier {
  if (typeof window === "undefined") return "off";
  const nav = navigator as NavigatorHints;
  if (!hasWebGL2()) return "off";
  if (nav.connection?.saveData || /(^|-)2g$/.test(nav.connection?.effectiveType ?? "")) return "off";

  const mem = nav.deviceMemory ?? 8;
  const cores = nav.hardwareConcurrency ?? 8;
  const coarse = window.matchMedia("(pointer: coarse)").matches;
  const width = Math.min(window.screen.width, window.innerWidth);

  if (mem <= 2 || cores <= 2) return "low";
  if (coarse && width < 768) return mem >= 6 && cores >= 8 ? "medium" : "low";
  if (coarse || mem <= 4 || cores <= 4 || width < 1280) return "medium";
  return "high";
}

export const QualityContext = createContext<Quality>(QUALITY.high);
export const useQuality = () => useContext(QualityContext);
