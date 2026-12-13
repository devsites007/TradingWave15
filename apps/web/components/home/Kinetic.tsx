"use client";
import { AnimatePresence, motion, useInView, useReducedMotion } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { cn } from "@/lib/format";

const EASE = [0.22, 1, 0.36, 1] as const;

/**
 * Hero headline: per-character masked rise with blur-in, staggered across the whole sentence.
 * Pure CSS keyframes (see `.split-char` in globals.css), so it starts on first paint without waiting
 * for JavaScript and cannot cause a hydration mismatch. The accent word rises as one piece and carries
 * the shimmer sweep. Screen readers get the plain sentence once.
 */
export function SplitReveal({ lines, className, delay = 0, as: Tag = "h1", accentLast = false }: { lines: string[]; className?: string; delay?: number; as?: "h1" | "h2"; accentLast?: boolean }) {
  let c = 0;
  const base = Math.round(delay * 1000);
  return (
    <Tag className={className}>
      <span className="sr-only">{lines.join(" ")}</span>
      <span aria-hidden>
        {lines.map((line, li) => (
          <span key={li} className="block">
            {line.split(" ").map((word, wi, arr) => {
              const accent = accentLast && li === lines.length - 1 && wi === arr.length - 1;
              const gap = wi < arr.length - 1 ? "0.26em" : 0;
              if (accent) {
                const d = base + c * 28; c += word.length;
                return (
                  <span key={wi} className="split-mask" style={{ marginRight: gap }}>
                    <span className="split-word text-shimmer" style={{ ["--d" as string]: d + 120 }}>{word}</span>
                  </span>
                );
              }
              return (
                <span key={wi} className="split-mask split-word-wrap" style={{ marginRight: gap, ["--d" as string]: base + c * 28 }}>
                  {Array.from(word).map((ch, ci) => {
                    const d = base + c++ * 28;
                    return <span key={ci} className="split-char" style={{ ["--d" as string]: d }}>{ch}</span>;
                  })}
                </span>
              );
            })}
          </span>
        ))}
      </span>
    </Tag>
  );
}

/**
 * Rotating highlight word with a typewriter-style per-letter blur-in. Every word is stacked in the same
 * grid cell (invisible ones only reserve space), so the line never changes width: zero layout shift.
 */
export function RotatingWords({ words, interval = 2600, className }: { words: string[]; interval?: number; className?: string }) {
  const [i, setI] = useState(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    if (reduce) return;
    const t = setInterval(() => { if (!document.hidden) setI((n) => (n + 1) % words.length); }, interval);
    return () => clearInterval(t);
  }, [words.length, interval, reduce]);
  return (
    <span className={cn("relative inline-grid align-bottom", className)}>
      <span className="sr-only">{words.join(", ")}</span>
      {words.map((w) => <span key={w} aria-hidden className="invisible col-start-1 row-start-1 whitespace-nowrap">{w}</span>)}
      <span aria-hidden className="col-start-1 row-start-1 overflow-hidden whitespace-nowrap">
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={words[i]} className="inline-block text-gradient-accent"
            initial="in" animate="show" exit="out"
            variants={{ in: {}, show: { transition: { staggerChildren: 0.032 } }, out: { opacity: 0, y: "-60%", transition: { duration: 0.28, ease: EASE } } }}>
            {Array.from(words[i]).map((ch, k) => (
              <motion.span key={k} className="inline-block whitespace-pre" variants={{ in: { opacity: 0, y: "70%" }, show: { opacity: 1, y: "0%", transition: { duration: 0.45, ease: EASE } } }}>{ch}</motion.span>
            ))}
          </motion.span>
        </AnimatePresence>
      </span>
    </span>
  );
}

/** Rolling-digit counter for factual counts (e.g. exchanges tracked). */
export function CountUp({ to, className, suffix = "" }: { to: number; className?: string; suffix?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, { once: true, margin: "-40px" });
  const reduce = useReducedMotion();
  const [v, setV] = useState(reduce ? to : 0);
  useEffect(() => {
    if (!inView || reduce) { if (reduce) setV(to); return; }
    let raf = 0; const t0 = performance.now();
    const step = (t: number) => { const k = Math.min(1, (t - t0) / 1200); setV(Math.round(to * (1 - Math.pow(1 - k, 3)))); if (k < 1) raf = requestAnimationFrame(step); };
    raf = requestAnimationFrame(step); return () => cancelAnimationFrame(raf);
  }, [inView, to, reduce]);
  return <span ref={ref} className={cn("num", className)}>{v}{suffix}</span>;
}

export const reveal = {
  initial: { opacity: 0, y: 18, filter: "blur(6px)" },
  whileInView: { opacity: 1, y: 0, filter: "blur(0px)" },
  viewport: { once: true, margin: "-80px" },
  transition: { duration: 0.7, ease: EASE },
} as const;

/** Section heading: eyebrow line draws in, then the title rises word by word out of its own mask with a
    blur-in; the last word carries the accent shimmer. One IntersectionObserver per heading flips `data-in`;
    the motion itself is CSS (`.sh-*` in globals.css), so there are no per-word animation components. */
export function SectionHead({ eyebrow, title, sub, align = "left", action }: { eyebrow: string; title: string; sub?: string; align?: "left" | "center"; action?: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { once: true, margin: "-80px" });
  const words = title.split(" ");
  return (
    <div ref={ref} data-in={inView ? "" : undefined} className={cn("sh flex flex-col gap-5 md:flex-row md:items-end md:justify-between", align === "center" && "items-center text-center md:flex-col md:items-center")}>
      <div className={cn("max-w-3xl", align === "center" && "mx-auto")}>
        <div className="sh-fade inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent">
          <span className="sh-line h-px w-6 origin-left bg-accent" aria-hidden />{eyebrow}
        </div>
        <h2 className="mt-4 text-[clamp(1.9rem,3.6vw,3rem)] font-semibold leading-[1.06] tracking-[-0.035em]">
          <span className="sr-only">{title}</span>
          <span aria-hidden>
            {words.map((w, i) => (
              <span key={i} className="split-mask" style={{ marginRight: i < words.length - 1 ? "0.25em" : 0 }}>
                <span className={cn("sh-word inline-block", i === words.length - 1 && "text-shimmer")} style={{ ["--d" as string]: 60 + i * 50 }}>{w}</span>
              </span>
            ))}
          </span>
        </h2>
        {sub && <p className="sh-fade mt-4 max-w-2xl text-base leading-relaxed text-muted md:text-lg" style={{ ["--d" as string]: 260 }}>{sub}</p>}
      </div>
      {action}
    </div>
  );
}
