import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { counterItems } from "../constants";
import useMediaQuery from "../hooks/useMediaQuery";
import type { StackState } from "../components/models/hero_models/StackScene";

gsap.registerPlugin(ScrollTrigger);

const StackScene = lazy(() => import("../components/models/hero_models/StackScene"));

const stats = counterItems as { value: number; suffix: string; label: string }[];

type Chapter = {
  short: string;
  name: string;
  color: string;
  title: [string, string];
  body: string;
  tech: string[];
};

const CHAPTERS: Chapter[] = [
  {
    short: "Frontend",
    name: "Frontend",
    color: "#a855f7",
    title: ["Interfaces people", "actually enjoy using."],
    body: "Component systems, motion and 3D for web and mobile — typed end to end and fast on every device.",
    tech: ["React", "Next.js", "Angular", "React Native", "TypeScript", "Three.js"],
  },
  {
    short: "APIs",
    name: "APIs & Services",
    color: "#818cf8",
    title: ["Services that hold up", "under real load."],
    body: "Domain-driven microservices, gateways and event streams — secured, versioned and observable.",
    tech: ["Java", "Spring Boot", "NestJS", "FastAPI", "GraphQL", "Kafka"],
  },
  {
    short: "AI",
    name: "AI & LLMs",
    color: "#e879f9",
    title: ["LLMs, RAG and agents,", "wired into real products."],
    body: "RAG pipelines over your own data, tool-using agents, and evals that keep answers grounded.",
    tech: ["LangChain", "LangGraph", "RAG", "AI Agents", "Vector Search", "Claude · OpenAI"],
  },
  {
    short: "Data",
    name: "Data",
    color: "#22d3ee",
    title: ["Data models that stay", "fast as they grow."],
    body: "Relational, document and vector stores — modelled, indexed, cached and replicated for scale.",
    tech: ["PostgreSQL", "MongoDB", "DynamoDB", "Oracle", "pgvector", "Pinecone"],
  },
  {
    short: "Cloud",
    name: "Cloud & DevOps",
    color: "#34d399",
    title: ["Shipped, observed", "and scaled automatically."],
    body: "Containerised, provisioned as code and released through CI/CD with monitoring built in.",
    tech: ["AWS", "Azure", "Docker", "Kubernetes", "Terraform", "GitHub Actions"],
  },
];

// Scroll choreography (timeline units)
const LEAD = 0.4;
const MOVE = 1;
const HOLD = 0.75;
const moveStart = (k: number) => LEAD + k * (MOVE + HOLD); // camera move: chapter k → k+1

const Hero = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const sceneState = useRef<StackState>({ chapter: 0 });
  const [sceneActive, setSceneActive] = useState(true);

  const isMobile = useMediaQuery("(max-width: 767px)");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  // Stop rendering WebGL once the hero is off screen
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setSceneActive(e.isIntersecting), { rootMargin: "100px" });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  const setActive = (chapter: number) => {
    const active = Math.round(chapter);
    sectionRef.current?.querySelectorAll<HTMLElement>("[data-rail]").forEach((el) => {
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
          .from(".hero-canvas", { opacity: 0, duration: 1.6, ease: "power2.out" })
          .from(".hero-meta", { y: 12, opacity: 0, duration: 0.6, stagger: 0.08 }, 0.3)
          .from(".hero-line > span", { yPercent: 110, duration: 1.1, stagger: 0.1 }, 0.45)
          .from(".hero-fade", { y: 16, opacity: 0, duration: 0.8, stagger: 0.08 }, 0.8)
          .from(".hero-scroll-cue", { opacity: 0, duration: 0.8 }, 1.3);
      });

      const tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: {
          trigger: stageRef.current,
          start: "top top",
          end: "+=650%",
          pin: true,
          scrub: 1,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: () => setActive(sceneState.current.chapter),
        },
      });

      // Camera flight: overview → 5 layers → outro
      for (let k = 0; k <= CHAPTERS.length; k++) {
        tl.to(sceneState.current, { chapter: k + 1, duration: MOVE, ease: "power1.inOut" }, moveStart(k));
      }

      // Intro out
      tl.to(".hero-scroll-cue", { autoAlpha: 0, duration: 0.3 }, 0).to(
        ".hero-intro",
        { autoAlpha: 0, y: -70, duration: 0.7 },
        moveStart(0)
      );

      // Layer chapters
      CHAPTERS.forEach((_, i) => {
        const sel = `[data-chapter="${i + 1}"] .ch-item`;
        tl.fromTo(
          sel,
          { autoAlpha: 0, y: 44 },
          { autoAlpha: 1, y: 0, duration: 0.55, stagger: 0.06, ease: "power3.out" },
          moveStart(i) + 0.5
        ).to(sel, { autoAlpha: 0, y: -36, duration: 0.45, stagger: 0.03, ease: "power2.in" }, moveStart(i + 1));
      });

      // Layer rail
      tl.fromTo(".hero-rail", { autoAlpha: 0, y: 16 }, { autoAlpha: 1, y: 0, duration: 0.5 }, moveStart(0) + 0.4)
        .fromTo(
          ".hero-rail-fill",
          { scaleX: 0 },
          { scaleX: 1, ease: "none", duration: moveStart(CHAPTERS.length - 1) - moveStart(0) },
          moveStart(0) + MOVE
        )
        .to(".hero-rail", { autoAlpha: 0, y: 16, duration: 0.4 }, moveStart(CHAPTERS.length));

      // Outro
      const outroAt = moveStart(CHAPTERS.length) + 0.5;
      tl.fromTo(
        ".hero-outro .ch-item",
        { autoAlpha: 0, y: 44 },
        { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.08, ease: "power3.out" },
        outroAt
      )
        .fromTo(".hero-stat-rule", { scaleX: 0 }, { scaleX: 1, duration: 1 }, outroAt + 0.2)
        .fromTo(
          ".hero-stat-num",
          { innerText: 0 },
          {
            innerText: (_: number, el: HTMLElement) => Number(el.dataset.value),
            snap: { innerText: 1 },
            duration: 1,
            ease: "power1.out",
          },
          outroAt + 0.3
        )
        .to({}, { duration: 0.6 }, outroAt + 1.3);

      return () => mm.revert();
    },
    { scope: sectionRef }
  );

  return (
    <section id="hero" ref={sectionRef} className="relative isolate bg-[#07070b]">
      <div ref={stageRef} className="relative h-svh w-full overflow-hidden">
        {/* Atmosphere */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-20">
          <div className="absolute left-[62%] top-[45%] h-[90vmax] w-[90vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(124,58,237,0.16)_0%,rgba(79,70,229,0.06)_30%,transparent_60%)]" />
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,transparent_40%,rgba(0,0,0,0.6)_100%)]" />
        </div>

        <div aria-hidden className="hero-canvas absolute inset-0 -z-10">
          <Suspense fallback={null}>
            <StackScene state={sceneState} active={sceneActive} isMobile={isMobile} reducedMotion={reducedMotion} />
          </Suspense>
        </div>

        {/* Readability scrims */}
        <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 -z-10 hidden w-[55%] bg-gradient-to-r from-[#07070b]/85 via-[#07070b]/40 to-transparent md:block" />
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-[45%] bg-gradient-to-t from-[#07070b] via-[#07070b]/70 to-transparent md:h-40" />

        <div className="relative mx-auto h-full w-full max-w-7xl px-5 md:px-10">
          {/* ── Intro ─────────────────────────────────────── */}
          <div className="hero-intro flex h-full flex-col pt-28 md:pt-36">
            <div className="flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748b]">
              <span className="hero-meta inline-flex items-center gap-2.5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                </span>
                Available for new projects
              </span>
              <span className="hero-meta hidden items-center gap-2 sm:flex">
                Code <span className="text-[#a855f7]">→</span> Architecture <span className="text-[#a855f7]">→</span>{" "}
                Deployment
              </span>
            </div>

            <div className="flex flex-1 flex-col pt-10 md:justify-center md:pb-20 md:pt-0">
              <p className="hero-fade mb-5 text-sm text-[#94a3b8] md:mb-7 md:text-base">
                Aswin Andro <span className="text-[#475569]">— Full-stack, Cloud & AI Engineer</span>
              </p>

              <h1 className="text-[clamp(3rem,7.6vw,7rem)] font-semibold leading-[0.95] tracking-[-0.045em] text-[#f8fafc]">
                <span className="hero-line block overflow-hidden pb-[0.06em]">
                  <span className="block">Every layer,</span>
                </span>
                <span className="hero-line block overflow-hidden pb-[0.08em]">
                  <span className="block text-gradient">one engineer.</span>
                </span>
              </h1>

              <p className="hero-fade mt-7 max-w-md text-base leading-relaxed text-[#94a3b8] md:mt-9 md:text-lg">
                From the first line of code to the architecture it lives in, the cloud it ships to — and the AI
                that runs on top of it.
              </p>

              <div className="hero-fade mt-8 flex flex-wrap items-center gap-x-6 gap-y-4 md:mt-10">
                <Link
                  to="/work"
                  className="group inline-flex items-center gap-2 rounded-full bg-[#f8fafc] py-3 pl-6 pr-5 text-sm font-semibold text-[#0a0a0f] transition-colors hover:bg-[#a855f7] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a855f7]"
                >
                  View selected work
                  <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
                </Link>
                <Link
                  to="/contact"
                  className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#cbd5e1] transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a855f7]"
                >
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
              className="pointer-events-none absolute inset-x-5 bottom-24 md:inset-x-10 md:bottom-auto md:top-1/2 md:max-w-xl md:-translate-y-1/2"
            >
              <p className="ch-item invisible mb-5 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em]">
                <span className="size-1.5 rounded-full" style={{ background: ch.color, boxShadow: `0 0 12px ${ch.color}` }} />
                <span style={{ color: ch.color }}>Layer 0{i + 1}</span>
                <span className="h-px w-6 bg-white/15" />
                <span className="text-[#94a3b8]">{ch.name}</span>
              </p>
              <h2 className="text-[clamp(2rem,3.6vw,3.25rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[#f8fafc]">
                <span className="ch-item invisible block">{ch.title[0]}</span>
                <span className="ch-item invisible block" style={{ color: ch.color }}>
                  {ch.title[1]}
                </span>
              </h2>
              <p className="ch-item invisible mt-5 max-w-sm text-[15px] leading-relaxed text-[#94a3b8] md:text-base">
                {ch.body}
              </p>
              <ul className="ch-item invisible mt-6 flex max-w-sm flex-wrap gap-2">
                {ch.tech.map((t) => (
                  <li
                    key={t}
                    className="rounded-full border px-3 py-1 font-mono text-[11px] tracking-wide text-[#e2e8f0] backdrop-blur-sm"
                    style={{ borderColor: `${ch.color}40`, background: `${ch.color}12` }}
                  >
                    {t}
                  </li>
                ))}
              </ul>
            </div>
          ))}

          {/* ── Layer rail ────────────────────────────────── */}
          <div aria-hidden className="hero-rail pointer-events-none invisible absolute inset-x-5 bottom-8 md:inset-x-10 md:bottom-10">
            <div className="relative mb-3 h-px w-full bg-white/10">
              <div className="hero-rail-fill absolute inset-0 origin-left scale-x-0 bg-gradient-to-r from-[#a855f7] via-[#e879f9] to-[#34d399]" />
            </div>
            <ol className="flex justify-between font-mono text-[10px] uppercase tracking-[0.16em]">
              {CHAPTERS.map((ch, i) => (
                <li
                  key={ch.short}
                  data-rail={i + 1}
                  className="group flex items-center gap-2 text-[#334155] transition-colors duration-500 data-[active=true]:text-[#f8fafc] data-[done=true]:text-[#64748b]"
                >
                  <span
                    className="size-1.5 rounded-full bg-[#334155] transition-all duration-500 group-data-[active=true]:scale-150"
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
          <div className="hero-outro pointer-events-none absolute inset-x-5 top-24 text-center md:inset-x-10 md:top-[44%] md:max-w-xl md:-translate-y-1/2 md:text-left">
            <p className="ch-item invisible mb-4 font-mono text-[11px] uppercase tracking-[0.18em] text-[#64748b]">
              The full stack <span className="text-[#a855f7]">·</span> end to end
            </p>
            <h2 className="mx-auto max-w-3xl text-[clamp(1.9rem,4vw,3.4rem)] md:mx-0 font-semibold leading-[1.02] tracking-[-0.035em] text-[#f8fafc]">
              <span className="ch-item invisible block">From code to architecture,</span>
              <span className="ch-item invisible block text-gradient">deployment &amp; AI.</span>
            </h2>
            <div className="ch-item invisible pointer-events-auto mt-7 flex flex-wrap items-center justify-center gap-x-6 gap-y-3 md:justify-start">
              <Link
                to="/contact"
                className="group inline-flex items-center gap-2 rounded-full bg-[#f8fafc] py-3 pl-6 pr-5 text-sm font-semibold text-[#0a0a0f] transition-colors hover:bg-[#a855f7] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a855f7]"
              >
                Start a project
                <ArrowRight className="size-4 transition-transform duration-300 group-hover:translate-x-1" />
              </Link>
              <Link
                to="/skills"
                className="group inline-flex items-center gap-1.5 text-sm font-medium text-[#cbd5e1] hover:text-white focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#a855f7]"
              >
                Explore all skills
                <ArrowUpRight className="size-4 transition-transform duration-300 group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
              </Link>
            </div>
          </div>

          <div id="counter" className="hero-outro pointer-events-none absolute inset-x-5 bottom-6 md:inset-x-10 md:bottom-10">
            <div className="ch-item invisible">
              <div className="hero-stat-rule h-px w-full origin-left bg-gradient-to-r from-[#a855f7]/60 via-white/10 to-transparent" />
              <div className="grid grid-cols-2 md:grid-cols-4 md:divide-x md:divide-white/[0.06]">
                {stats.map((item) => (
                  <div key={item.label} className="flex flex-col gap-1 py-3 md:gap-1.5 md:px-6 md:py-5 md:first:pl-0">
                    <span className="text-2xl font-medium tabular-nums tracking-tight text-[#f8fafc] md:text-4xl">
                      <span className="hero-stat-num" data-value={item.value}>
                        {item.value}
                      </span>
                      <span className="text-[#a855f7]">{item.suffix}</span>
                    </span>
                    <span className="font-mono text-[10px] uppercase tracking-[0.12em] text-[#64748b] md:text-[11px]">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Scroll cue */}
        <div className="hero-scroll-cue pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#64748b]">
          Scroll to dive in
          <span className="relative h-10 w-px overflow-hidden bg-white/10">
            <span className="hero-scroll-dot absolute left-0 top-0 h-3 w-px bg-[#a855f7]" />
          </span>
        </div>
      </div>
    </section>
  );
};

export default Hero;
