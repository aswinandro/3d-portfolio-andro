import { Suspense, lazy, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ArrowRight, ArrowUpRight } from "lucide-react";

import { counterItems } from "../constants";
import useMediaQuery from "../hooks/useMediaQuery";
import type { HeroScrollState } from "../components/models/hero_models/HeroParticles";

gsap.registerPlugin(ScrollTrigger);

const HeroParticles = lazy(() => import("../components/models/hero_models/HeroParticles"));

const ROTATING_WORDS = ["scales.", "ships.", "lasts.", "performs."];
const DISCIPLINES = ["Fullstack", "Cloud", "DevOps", "APIs"];
const CHAPTERS = ["Intro", "Architecture", "Infrastructure"];
const stats = counterItems as { value: number; suffix: string; label: string }[];

/** Cycles through words, stacked in one grid cell so the width never jumps. */
const WordRotator = ({ words, interval = 2600 }: { words: string[]; interval?: number }) => {
  const [index, setIndex] = useState(0);

  useEffect(() => {
    const id = setInterval(() => setIndex((i) => (i + 1) % words.length), interval);
    return () => clearInterval(id);
  }, [words.length, interval]);

  return (
    <span className="relative inline-grid overflow-hidden align-bottom pb-[0.08em]" aria-live="polite">
      {words.map((word, i) => {
        const state = i === index ? "active" : i === (index - 1 + words.length) % words.length ? "leaving" : "idle";
        return (
          <span
            key={word}
            aria-hidden={state !== "active"}
            className="hero-rotator-word col-start-1 row-start-1 text-gradient"
            data-state={state}
          >
            {word}
          </span>
        );
      })}
    </span>
  );
};

const ChapterLabel = ({ n, children }: { n: string; children: string }) => (
  <p className="mb-5 flex items-center gap-3 font-mono text-[11px] uppercase tracking-[0.16em] text-[#a855f7]">
    <span>{n}</span>
    <span className="h-px w-8 bg-[#a855f7]/50" />
    <span className="text-[#64748b]">{children}</span>
  </p>
);

const Hero = () => {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const scrollState = useRef<HeroScrollState>({ morph: 0 });
  const [sceneActive, setSceneActive] = useState(true);

  const setChapter = (i: number) => {
    sectionRef.current?.querySelectorAll<HTMLElement>("[data-chapter]").forEach((el) => {
      el.dataset.active = String(Number(el.dataset.chapter) <= i);
    });
  };

  const isMobile = useMediaQuery("(max-width: 767px)");
  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)");

  // Stop rendering WebGL once the hero has scrolled away
  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;
    const io = new IntersectionObserver(([entry]) => setSceneActive(entry.isIntersecting), {
      rootMargin: "100px",
    });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useGSAP(
    () => {
      const mm = gsap.matchMedia();

      // Load-in animation
      mm.add("(prefers-reduced-motion: no-preference)", () => {
        gsap
          .timeline({ defaults: { ease: "power4.out" }, delay: 0.15 })
          .from(".hero-canvas", { opacity: 0, duration: 2.2, ease: "power2.out" })
          .from(".hero-meta", { y: 12, opacity: 0, duration: 0.6, stagger: 0.08 }, 0.2)
          .from(".hero-line > span", { yPercent: 110, duration: 1.1, stagger: 0.1 }, 0.35)
          .from(".hero-fade", { y: 16, opacity: 0, duration: 0.8, stagger: 0.08 }, 0.7)
          .from(".hero-scroll-cue", { opacity: 0, duration: 0.8 }, 1.2);
      });

      // Scroll-driven chapters: the stage is pinned while the timeline scrubs
      const tl = gsap.timeline({
        defaults: { ease: "power2.inOut" },
        scrollTrigger: {
          trigger: stageRef.current,
          start: "top top",
          end: "+=220%",
          pin: true,
          scrub: 0.8,
          anticipatePin: 1,
          invalidateOnRefresh: true,
          onUpdate: (self) => setChapter(self.progress < 0.22 ? 0 : self.progress < 0.64 ? 1 : 2),
        },
      });

      tl.to(scrollState.current, { morph: 1, duration: 4, ease: "none" }, 0)
        .to(scrollState.current, { morph: 2, duration: 4, ease: "none" }, 5)
        .to(".hero-progress-fill", { scaleY: 1, duration: 10, ease: "none" }, 0)

        // Chapter 0 out
        .to(".hero-scroll-cue", { autoAlpha: 0, duration: 0.5 }, 0)
        .to(".hero-phase-0", { autoAlpha: 0, y: -90, duration: 1.6 }, 0.3)

        // Chapter 1
        .fromTo(".hero-phase-1 > *", { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 1.4, stagger: 0.15 }, 2)
        .to(".hero-phase-1 > *", { autoAlpha: 0, y: -60, duration: 1.2, stagger: 0.08 }, 4.8)

        // Chapter 2
        .fromTo(".hero-phase-2-head > *", { autoAlpha: 0, y: 60 }, { autoAlpha: 1, y: 0, duration: 1.4, stagger: 0.15 }, 6.4)
        .fromTo(".hero-phase-2-stats", { autoAlpha: 0, y: 40 }, { autoAlpha: 1, y: 0, duration: 1.2 }, 7.2)
        .fromTo(".hero-stat-rule", { scaleX: 0 }, { scaleX: 1, duration: 1.6 }, 7.2)
        .fromTo(
          ".hero-stat-num",
          { innerText: 0 },
          {
            innerText: (_: number, el: HTMLElement) => Number(el.dataset.value),
            snap: { innerText: 1 },
            duration: 1.8,
            ease: "power1.out",
          },
          7.4
        )
        .to({}, { duration: 0.6 }, 9.4); // brief hold before unpinning

      return () => mm.revert();
    },
    { scope: sectionRef }
  );

  return (
    <section id="hero" ref={sectionRef} className="relative isolate bg-[#0a0a0f]">
      <div ref={stageRef} className="relative h-svh w-full overflow-hidden">
        {/* Background */}
        <div aria-hidden className="pointer-events-none absolute inset-0 -z-20">
          <div
            className="absolute inset-0 opacity-30"
            style={{
              backgroundImage:
                "linear-gradient(rgba(255,255,255,0.04) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.04) 1px, transparent 1px)",
              backgroundSize: "72px 72px",
              maskImage: "radial-gradient(ellipse 60% 55% at 50% 45%, black 10%, transparent 75%)",
              WebkitMaskImage: "radial-gradient(ellipse 60% 55% at 50% 45%, black 10%, transparent 75%)",
            }}
          />
          <div className="absolute left-1/2 top-1/2 h-[80vmax] w-[80vmax] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[radial-gradient(circle,rgba(168,85,247,0.12)_0%,transparent_55%)]" />
        </div>

        {/* WebGL particles */}
        <div aria-hidden className="hero-canvas absolute inset-0 -z-10">
          <Suspense fallback={null}>
            <HeroParticles
              state={scrollState}
              active={sceneActive}
              isMobile={isMobile}
              reducedMotion={reducedMotion}
            />
          </Suspense>
        </div>
        <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-0 -z-10 h-64 bg-gradient-to-b from-transparent via-[#0a0a0f]/70 to-[#0a0a0f]" />

        {/* Chapter rail (wide screens, left margin — the right edge holds the site scroll progress) */}
        <div aria-hidden className="absolute left-6 top-1/2 z-20 hidden -translate-y-1/2 items-stretch gap-3 2xl:left-10 xl:flex">
          <div className="relative w-px bg-white/10">
            <div className="hero-progress-fill absolute inset-0 origin-top scale-y-0 bg-gradient-to-b from-[#a855f7] to-[#6366f1]" />
          </div>
          <ol className="flex flex-col gap-14 py-0.5 font-mono text-[10px] tracking-[0.16em]">
            {CHAPTERS.map((c, i) => (
              <li
                key={c}
                data-chapter={i}
                data-active={i === 0}
                title={c}
                className="text-[#334155] transition-colors duration-500 data-[active=true]:text-[#a855f7]"
              >
                0{i}
              </li>
            ))}
          </ol>
        </div>

        <div className="relative mx-auto h-full w-full max-w-7xl px-5 md:px-10">
          {/* ── Chapter 0: Intro ─────────────────────────── */}
          <div className="hero-phase-0 flex h-full flex-col pt-28 md:pt-36">
            <div className="flex items-center justify-between gap-4 font-mono text-[11px] uppercase tracking-[0.14em] text-[#64748b]">
              <span className="hero-meta inline-flex items-center gap-2.5">
                <span className="relative flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-emerald-400 opacity-60" />
                  <span className="relative inline-flex size-2 rounded-full bg-emerald-400" />
                </span>
                Available for new projects
              </span>
              <span className="hero-meta hidden items-center gap-3 sm:flex">
                {DISCIPLINES.map((d, i) => (
                  <span key={d} className="flex items-center gap-3">
                    {i > 0 && <span className="h-px w-3 bg-[#334155]" />}
                    {d}
                  </span>
                ))}
              </span>
            </div>

            <div className="flex flex-1 flex-col justify-center pb-24">
              <p className="hero-fade mb-6 text-sm text-[#94a3b8] md:mb-8 md:text-base">
                Aswin Andro <span className="text-[#475569]">— Software Engineer</span>
              </p>

              <h1 className="text-[clamp(2.75rem,8.5vw,7.5rem)] font-semibold leading-[0.95] tracking-[-0.045em] text-[#f8fafc]">
                <span className="hero-line block overflow-hidden pb-[0.06em]">
                  <span className="block">Building software</span>
                </span>
                <span className="hero-line block overflow-hidden pb-[0.06em]">
                  <span className="block">
                    <span className="text-[#475569]">that</span> <WordRotator words={ROTATING_WORDS} />
                  </span>
                </span>
              </h1>

              <p className="hero-fade mt-8 max-w-md text-base leading-relaxed text-[#94a3b8] md:mt-10 md:text-lg">
                Fullstack developer with 6+ years designing APIs, cloud infrastructure and the
                interfaces on top of them. Clean architecture, measured in production.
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

          {/* ── Chapter 1: Architecture ──────────────────── */}
          <div className="hero-phase-1 pointer-events-none absolute inset-x-5 bottom-16 md:inset-x-10 md:bottom-auto md:left-1/2 md:top-1/2 md:max-w-lg md:-translate-y-1/2 lg:pr-0">
            <ChapterLabel n="01">Architecture</ChapterLabel>
            <h2 className="text-[clamp(2rem,4.2vw,3.5rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[#f8fafc]">
              Untangling complexity into <span className="text-gradient">clean systems.</span>
            </h2>
            <p className="mt-5 max-w-sm text-base leading-relaxed text-[#94a3b8]">
              Domain-driven backends, well-shaped APIs and data models that stay readable long
              after launch.
            </p>
          </div>

          {/* ── Chapter 2: Infrastructure ────────────────── */}
          <div className="pointer-events-none absolute inset-x-5 top-24 text-center md:inset-x-10 md:top-32">
            <div className="hero-phase-2-head mx-auto max-w-3xl">
              <div className="flex justify-center">
                <ChapterLabel n="02">Infrastructure</ChapterLabel>
              </div>
              <h2 className="text-[clamp(2rem,4.6vw,3.75rem)] font-semibold leading-[1.02] tracking-[-0.035em] text-[#f8fafc]">
                Shipped on infrastructure <span className="text-gradient">built to scale.</span>
              </h2>
            </div>
          </div>

          <div id="counter" className="hero-phase-2-stats absolute inset-x-5 bottom-8 md:inset-x-10 md:bottom-12">
            <div className="hero-stat-rule h-px w-full origin-left bg-gradient-to-r from-[#a855f7]/60 via-white/10 to-transparent" />
            <div className="grid grid-cols-2 md:grid-cols-4 md:divide-x md:divide-white/[0.06]">
              {stats.map((item) => (
                <div key={item.label} className="flex flex-col gap-1.5 py-4 md:px-6 md:py-6 md:first:pl-0">
                  <span className="text-3xl font-medium tabular-nums tracking-tight text-[#f8fafc] md:text-4xl">
                    <span className="hero-stat-num" data-value={item.value}>
                      {item.value}
                    </span>
                    <span className="text-[#a855f7]">{item.suffix}</span>
                  </span>
                  <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-[#64748b]">
                    {item.label}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Scroll cue */}
        <div className="hero-scroll-cue pointer-events-none absolute bottom-8 left-1/2 flex -translate-x-1/2 flex-col items-center gap-3 font-mono text-[10px] uppercase tracking-[0.2em] text-[#64748b]">
          Scroll
          <span className="relative h-10 w-px overflow-hidden bg-white/10">
            <span className="hero-scroll-dot absolute left-0 top-0 h-3 w-px bg-[#a855f7]" />
          </span>
        </div>
      </div>
    </section>
  );
};

export default Hero;
