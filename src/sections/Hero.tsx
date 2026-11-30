import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { counterItems } from "../constants";
import useMediaQuery from "../hooks/useMediaQuery";
import type { OfficeState } from "../components/models/hero_models/OfficeScene";
import {
  detectTier,
  type Tier,
} from "../components/models/hero_models/office/quality";

gsap.registerPlugin(ScrollTrigger);
// Don't recalculate pins when the mobile address bar shows/hides (avoids jumps)
ScrollTrigger.config({ ignoreMobileResize: true });

const OfficeScene = lazy(
  () => import("../components/models/hero_models/OfficeScene"),
);

/** Contains any 3D/WebGL failure so it can never take down the page — the poster stays. */
class SceneBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.warn("Hero 3D disabled, showing poster instead:", error);
    this.props.onError();
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

const stats = counterItems as {
  value: number;
  suffix: string;
  label: string;
}[];

type Chapter = {
  short: string;
  name: string;
  room: string;
  color: string;
  title: [string, string];
  body: string;
  tech: string[];
};

const CHAPTERS: Chapter[] = [
  {
    short: "Frontend",
    name: "Frontend",
    room: "The studio",
    color: "#c084fc",
    title: ["Interfaces people", "actually enjoy."],
    body: "Component systems, motion and 3D for web and mobile — typed end to end and fast on every device.",
    tech: [
      "React",
      "Next.js",
      "Angular",
      "React Native",
      "TypeScript",
      "Three.js",
    ],
  },
  {
    short: "APIs",
    name: "APIs & Services",
    room: "The loft",
    color: "#a5b4fc",
    title: ["Services that hold", "under real load."],
    body: "Domain-driven microservices, gateways and event streams — secured, versioned and observable.",
    tech: ["Java", "Spring Boot", "NestJS", "FastAPI", "GraphQL", "Kafka"],
  },
  {
    short: "AI",
    name: "AI & LLMs",
    room: "The lab",
    color: "#f0abfc",
    title: ["LLMs, RAG & agents,", "in real products."],
    body: "RAG pipelines over your own data, tool-using agents, and evals that keep every answer grounded.",
    tech: [
      "LangChain",
      "LangGraph",
      "RAG",
      "AI Agents",
      "Vector Search",
      "Claude · OpenAI",
    ],
  },
  {
    short: "Data",
    name: "Data",
    room: "The archive",
    color: "#67e8f9",
    title: ["Data models that", "stay fast at scale."],
    body: "Relational, document and vector stores — modelled, indexed, cached and replicated for growth.",
    tech: [
      "PostgreSQL",
      "MongoDB",
      "DynamoDB",
      "Oracle",
      "pgvector",
      "Pinecone",
    ],
  },
  {
    short: "Cloud",
    name: "Cloud & DevOps",
    room: "The server room",
    color: "#6ee7b7",
    title: ["Shipped, observed,", "scaled on its own."],
    body: "Containerised, provisioned as code and released through CI/CD with monitoring built in.",
    tech: [
      "AWS",
      "Azure",
      "Docker",
      "Kubernetes",
      "Terraform",
      "GitHub Actions",
    ],
  },
];

// Scroll choreography (timeline units)
const LEAD = 0.4;
const MOVE = 1;
const HOLD = 0.7;
const moveStart = (k: number) => LEAD + k * (MOVE + HOLD); // camera move: chapter k → k+1

const PRIMARY_BTN =
  "group inline-flex items-center gap-2 rounded-full bg-[#fafafa] py-3.5 pl-6 pr-5 text-[15px] font-medium tracking-[-0.01em] text-[#09090b] shadow-[0_10px_40px_-10px_rgba(168,85,247,0.6)] transition-colors hover:bg-[#c084fc] focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c084fc]";
const GHOST_BTN =
  "group inline-flex items-center gap-1.5 text-[15px] font-medium tracking-[-0.01em] text-[#d4d4d8] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#c084fc]";

const Hero = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneState = useRef<OfficeState>({ chapter: 0 });
  const [sceneActive, setSceneActive] = useState(true);
  const [ready, setReady] = useState(false);
  const [progress, setProgress] = useState(0);
  const [tier] = useState<Tier>(() => detectTier());
  const [load3D, setLoad3D] = useState(false);
  const [failed, setFailed] = useState(false);
  const onFail = useCallback(() => {
    setFailed(true);
    setReady(false);
  }, []);

  const isMobile = useMediaQuery("(max-width: 767px)");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(
      ([e]) => setSceneActive(e.isIntersecting),
      { rootMargin: "100px" },
    );
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // Start the 3D only once the page is interactive and the browser is idle,
  // so first paint, fonts and scrolling are never blocked.
  useEffect(() => {
    if (tier === "off") return;
    let idle: number | undefined;
    let timer: number | undefined;
    const ric =
      window.requestIdleCallback ??
      ((cb: () => void) => window.setTimeout(cb, 200));
    const start = () => {
      timer = window.setTimeout(() => {
        idle = ric(() => setLoad3D(true), {
          timeout: 2500,
        }) as unknown as number;
      }, 300);
    };
    if (document.readyState === "complete") start();
    else window.addEventListener("load", start, { once: true });
    return () => {
      window.removeEventListener("load", start);
      if (timer) clearTimeout(timer);
      if (idle && window.cancelIdleCallback) window.cancelIdleCallback(idle);
    };
  }, [tier]);

  const onReady = useCallback(() => setReady(true), []);
  const onProgress = useCallback((p: number) => setProgress(p), []);

  const setActive = (chapter: number) => {
    const active = Math.round(chapter);
    sectionRef.current
      ?.querySelectorAll<HTMLElement>("[data-rail]")
      .forEach((el) => {
        const i = Number(el.dataset.rail);
        el.dataset.active = String(i === active);
        el.dataset.done = String(i < active);
      });
  };

  useGSAP(
    () => {
      const mm = gsap.matchMedia();
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({ defaults: { ease: "power4.out" }, delay: 0.1 })
          .from(
            ".hero-meta",
            { y: 12, opacity: 0, duration: 0.6, stagger: 0.08 },
            0.2,
          )
          .from(
            ".hero-line > span",
            { yPercent: 110, duration: 1.2, stagger: 0.12 },
            0.35,
          )
          .from(
            ".hero-fade",
            { y: 18, opacity: 0, duration: 0.9, stagger: 0.08 },
            0.8,
          )
          .from(".hero-scroll-cue", { opacity: 0, duration: 0.8 }, 1.3);
      });

      const tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: {
          trigger: stageRef.current,
          start: "top top",
          end: "+=560%",
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: () => setActive(sceneState.current.chapter),
        },
      });

      for (let k = 0; k <= CHAPTERS.length; k++) {
        tl.to(
          sceneState.current,
          { chapter: k + 1, duration: MOVE, ease: "power1.inOut" },
          moveStart(k),
        );
      }

      // Light bottom gradient while the opening shot is up; full strength for chapter text
      tl.fromTo(".hero-bottom-scrim", { opacity: 0.35 }, { opacity: 1, duration: 0.6 }, moveStart(0));

      tl.to(".hero-scroll-cue", { autoAlpha: 0, duration: 0.3 }, 0).to(
        ".hero-intro",
        { autoAlpha: 0, y: -70, duration: 0.7 },
        moveStart(0),
      );

      CHAPTERS.forEach((_, i) => {
        const sel = `[data-chapter="${i + 1}"] .ch-item`;
        tl.fromTo(
          sel,
          { autoAlpha: 0, y: 48 },
          {
            autoAlpha: 1,
            y: 0,
            duration: 0.55,
            stagger: 0.06,
            ease: "power3.out",
          },
          moveStart(i) + 0.55,
        ).to(
          sel,
          {
            autoAlpha: 0,
            y: -36,
            duration: 0.45,
            stagger: 0.03,
            ease: "power2.in",
          },
          moveStart(i + 1),
        );
      });

      tl.fromTo(
        ".hero-rail",
        { autoAlpha: 0, y: 16 },
        { autoAlpha: 1, y: 0, duration: 0.5 },
        moveStart(0) + 0.4,
      )
        .fromTo(
          ".hero-rail-fill",
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            duration: moveStart(CHAPTERS.length - 1) - moveStart(0),
          },
          moveStart(0) + MOVE,
        )
        .to(
          ".hero-rail",
          { autoAlpha: 0, y: 16, duration: 0.4 },
          moveStart(CHAPTERS.length),
        );

      const outroAt = moveStart(CHAPTERS.length) + 0.5;
      tl.fromTo(
        ".hero-outro .ch-item",
        { autoAlpha: 0, y: 48 },
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.6,
          stagger: 0.08,
          ease: "power3.out",
        },
        outroAt,
      )
        .fromTo(
          ".hero-stat-rule",
          { scaleX: 0 },
          { scaleX: 1, duration: 1 },
          outroAt + 0.2,
        )
        .fromTo(
          ".hero-stat-num",
          { innerText: 0 },
          {
            innerText: (_: number, el: HTMLElement) => Number(el.dataset.value),
            snap: { innerText: 1 },
            duration: 1,
            ease: "power1.out",
          },
          outroAt + 0.3,
        )
        .to({}, { duration: 0.6 }, outroAt + 1.3);

      return () => mm.revert();
    },
    { scope: sectionRef },
  );

  return (
    <section
      id="hero"
      ref={sectionRef}
      className="relative isolate bg-[#07070b]"
    >
      <div ref={stageRef} className="relative h-svh w-full overflow-hidden">
        {/* Poster: shows instantly (and stays on devices without WebGL), then the live 3D cross-fades in */}
        <picture
          aria-hidden
          className={`pointer-events-none absolute inset-0 -z-20 transition-opacity duration-[1400ms] ease-out ${ready ? "opacity-0" : "opacity-100"}`}
        >
          <source
            media="(max-width: 767px)"
            srcSet="/images/hero/poster-mobile.webp"
          />
          <img
            src="/images/hero/poster-desktop.webp"
            alt=""
            fetchPriority="high"
            decoding="async"
            className="h-full w-full object-cover"
          />
        </picture>

        {/* Live 3D studio */}
        {load3D && !failed && (
          <div
            aria-hidden
            className={`absolute inset-0 -z-10 transition-opacity duration-[1400ms] ease-out ${ready ? "opacity-100" : "opacity-0"}`}
          >
            <SceneBoundary onError={onFail}>
              <Suspense fallback={null}>
                <OfficeScene
                  onFail={onFail}
                  state={sceneState}
                  active={sceneActive}
                  isMobile={isMobile}
                  reducedMotion={reducedMotion}
                  initialTier={tier === "off" ? "low" : tier}
                  onReady={onReady}
                  onProgress={onProgress}
                />
              </Suspense>
            </SceneBoundary>
          </div>
        )}

        {/* Loading indicator */}
        {tier !== "off" && !failed && (
          <div
            aria-hidden
            className={`pointer-events-none absolute right-5 top-24 z-20 flex items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#71717a] transition-opacity duration-700 md:right-10 md:top-auto md:bottom-10 ${ready ? "opacity-0" : "opacity-100"}`}
          >
            <span className="relative h-px w-24 overflow-hidden bg-white/10">
              <span
                className="absolute inset-y-0 left-0 bg-[#c084fc] transition-[width] duration-300"
                style={{ width: `${progress}%` }}
              />
            </span>
            Building the studio {Math.round(progress)}%
          </div>
        )}

        {/* Readability scrims */}
        <div
          aria-hidden
          className="pointer-events-none absolute inset-y-0 left-0 -z-10 hidden w-[62%] bg-gradient-to-r from-[#07070b] via-[#07070b]/75 to-transparent md:block"
        />
        <div
          aria-hidden
          className="hero-bottom-scrim pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[52%] bg-gradient-to-t from-[#07070b] via-[#07070b]/80 to-transparent md:h-28"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-40 bg-gradient-to-b from-[#07070b]/80 to-transparent"
        />

        <div className="relative mx-auto h-full w-full max-w-7xl px-5 md:px-10">
          {/* ── Intro ─────────────────────────────────────── */}
          <div className="hero-intro flex h-full flex-col pt-28 md:pt-36">
            <div className="flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.18em] text-[#71717a]">
              <span className="hero-meta inline-flex items-center gap-2.5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                </span>
                Available for new projects
              </span>
            </div>

            <div className="flex flex-1 flex-col pt-10 md:justify-center md:pb-24 md:pt-0">
              <p className="hero-fade mb-6 text-[15px] tracking-[-0.01em] text-[#a1a1aa] md:mb-8 md:text-[17px]">
                Aswin Andro <span className="text-[#52525b]">—</span>{" "}
                Full-stack, Cloud &amp; AI Engineer
              </p>

              <h1 className="font-display text-[clamp(3.4rem,8.4vw,8.25rem)] font-[560] leading-[0.9] tracking-[-0.055em] text-[#fafafa]">
                <span className="hero-line block overflow-hidden pb-[0.05em]">
                  <span className="block">Every layer,</span>
                </span>
                <span className="hero-line block overflow-hidden pb-[0.12em]">
                  <span className="block">
                    one{" "}
                    <em className="font-serif-accent text-gradient pr-[0.06em]">
                      engineer.
                    </em>
                  </span>
                </span>
              </h1>

              <p className="hero-fade mt-8 max-w-[30rem] text-[17px] leading-[1.65] tracking-[-0.005em] text-[#a1a1aa] md:mt-10 md:text-lg">
                From the first line of code to the architecture it lives in, the
                cloud it ships to — and the AI that runs on top of it.
              </p>

              <div className="hero-fade mt-9 flex flex-wrap items-center gap-x-7 gap-y-4 md:mt-11">
                <Link to="/work" className={PRIMARY_BTN}>
                  View selected work
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                <Link to="/contact" className={GHOST_BTN}>
                  <span className="bg-[linear-gradient(currentColor,currentColor)] bg-[length:0%_1px] bg-left-bottom bg-no-repeat pb-0.5 transition-[background-size] duration-300 group-hover:bg-[length:100%_1px]">
                    Get in touch
                  </span>
                  <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
                </Link>
              </div>
            </div>
          </div>

          {/* ── Layer chapters ────────────────────────────── */}
          {CHAPTERS.map((ch, i) => (
            <div
              key={ch.name}
              data-chapter={i + 1}
              className="pointer-events-none absolute inset-x-5 bottom-24 md:inset-x-10 md:bottom-auto md:top-1/2 md:max-w-[34rem] md:-translate-y-1/2"
            >
              <p className="ch-item invisible mb-6 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.18em]">
                <span
                  className="size-1.5 rounded-full"
                  style={{
                    background: ch.color,
                    boxShadow: `0 0 14px ${ch.color}`,
                  }}
                />
                <span style={{ color: ch.color }}>Floor 0{i + 1}</span>
                <span className="h-px w-6 bg-white/15" />
                <span className="text-[#a1a1aa]">
                  {ch.name}
                  <span className="hidden sm:inline"> · {ch.room}</span>
                </span>
              </p>
              <h2 className="font-display text-[clamp(2.4rem,4.5vw,4.4rem)] font-[560] leading-[0.95] tracking-[-0.048em] text-[#fafafa]">
                <span className="ch-item invisible block">{ch.title[0]}</span>
                <em
                  className="ch-item font-serif-accent invisible block"
                  style={{ color: ch.color }}
                >
                  {ch.title[1]}
                </em>
              </h2>
              <p className="ch-item invisible mt-6 max-w-[26rem] text-[16px] leading-[1.65] text-[#a1a1aa] md:text-[17px]">
                {ch.body}
              </p>
              <ul className="ch-item invisible mt-7 flex max-w-[28rem] flex-wrap gap-2">
                {ch.tech.map((t) => (
                  <li
                    key={t}
                    className="rounded-full border px-3.5 py-1.5 font-mono text-[11.5px] tracking-[0.01em] text-[#e4e4e7] backdrop-blur-md"
                    style={{
                      borderColor: `${ch.color}45`,
                      background: `${ch.color}14`,
                    }}
                  >
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* ── Floor rail ────────────────────────────────── */}
          <div
            aria-hidden
            className="hero-rail pointer-events-none invisible absolute inset-x-5 bottom-8 md:inset-x-10 md:bottom-10"
          >
            <div className="relative mb-3.5 h-px w-full bg-white/10">
              <div className="hero-rail-fill absolute inset-0 origin-left scale-x-0 bg-gradient-to-r from-[#c084fc] via-[#f0abfc] to-[#6ee7b7]" />
            </div>
            <ol className="flex justify-between font-mono text-[10.5px] uppercase tracking-[0.18em]">
              {CHAPTERS.map((ch, i) => (
                <li
                  key={ch.short}
                  data-rail={i + 1}
                  className="group flex items-center gap-2 text-[#3f3f46] transition-colors duration-500 data-[active=true]:text-[#fafafa] data-[done=true]:text-[#71717a]"
                >
                  <span
                    className="size-1.5 rounded-full bg-[#3f3f46] transition-all duration-500 group-data-[active=true]:scale-150"
                    style={{ ["--c" as string]: ch.color }}
                    data-dot
                  />
                  <span className="hidden sm:inline">0{i + 1}</span>
                  {ch.short}
                </li>
              ))}
            </ol>
          </div>

          {/* ── Outro ─────────────────────────────────────── */}
          <div className="hero-outro pointer-events-none absolute inset-x-5 top-24 text-center md:inset-x-10 md:top-[44%] md:max-w-[36rem] md:-translate-y-1/2 md:text-left">
            <p className="ch-item invisible mb-5 font-mono text-[11px] uppercase tracking-[0.18em] text-[#71717a]">
              Five floors <span className="text-[#c084fc]">·</span> one engineer
            </p>
            <h2 className="font-display mx-auto max-w-3xl text-[clamp(2.3rem,4.6vw,4.4rem)] font-[560] leading-[0.95] tracking-[-0.048em] text-[#fafafa] md:mx-0">
              <span className="ch-item invisible block">
                From code to cloud,
              </span>
              <em className="ch-item font-serif-accent text-gradient invisible block pr-[0.06em]">
                and the AI on top.
              </em>
            </h2>
            <div className="ch-item invisible pointer-events-auto mt-8 flex flex-wrap items-center justify-center gap-x-7 gap-y-3 md:justify-start">
              <Link to="/contact" className={PRIMARY_BTN}>
                Start a project
                <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link to="/skills" className={GHOST_BTN}>
                Explore all skills
                <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          <div
            id="counter"
            className="hero-outro pointer-events-none absolute inset-x-5 bottom-6 md:inset-x-10 md:bottom-10"
          >
            <div className="ch-item invisible">
              <div className="hero-stat-rule h-px w-full origin-left bg-gradient-to-r from-[#c084fc]/60 via-white/10 to-transparent" />
              <div className="grid grid-cols-2 md:grid-cols-4 md:divide-x md:divide-white/[0.06]">
                {stats.map((item) => (
                  <div
                    key={item.label}
                    className="flex flex-col gap-1.5 py-3 md:px-7 md:py-6 md:first:pl-0"
                  >
                    <span className="font-display text-[clamp(1.9rem,3.2vw,3rem)] font-[500] leading-none tracking-[-0.04em] tabular-nums text-[#fafafa]">
                      <span className="hero-stat-num" data-value={item.value}>
                        {item.value}
                      </span>
                      <span className="text-[#c084fc]">{item.suffix}</span>
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#71717a] md:text-[11px]">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Scroll cue */}
        <div className="hero-scroll-cue pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.22em] text-[#71717a]">
          Scroll to walk in
          <span className="relative h-10 w-px overflow-hidden bg-white/10">
            <span className="hero-scroll-dot absolute left-0 top-0 h-3 w-px bg-[#c084fc]" />
          </span>
        </div>
      </div>
    </section>
  );
};

export default Hero;
