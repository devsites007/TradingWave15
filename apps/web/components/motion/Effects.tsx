"use client";
import { useEffect } from "react";
import { usePathname } from "next/navigation";

/**
 * One delegated pointer listener drives every pointer effect on the site, so cards and buttons carry
 * no per-element hooks or re-renders:
 *  - spotlight: `.panel`, `.card-premium`, `.glass`, `[data-spotlight]` get --mx/--my (CSS paints the glow)
 *  - tilt:      `[data-tilt]` gets --rx/--ry (CSS applies a subtle 3D rotate)
 *  - magnetic:  `[data-magnetic]` gets --tx/--ty (CSS `translate`, so it never fights `transform`)
 * Everything is off for touch/coarse pointers and for prefers-reduced-motion.
 */
const SPOT = ".panel, .card-premium, .glass, [data-spotlight]";

function usePointerEffects() {
  useEffect(() => {
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)");
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)");
    if (!fine.matches) return;
    let raf = 0;
    let last: PointerEvent | null = null;
    let spot: HTMLElement | null = null, tilt: HTMLElement | null = null, mag: HTMLElement | null = null;
    const clear = (el: HTMLElement | null, keys: string[]) => { if (el) for (const k of keys) el.style.removeProperty(k); };
    const frame = () => {
      raf = 0;
      const e = last; if (!e) return;
      const t = e.target instanceof Element ? e.target : null;
      const s = (t?.closest(SPOT) as HTMLElement | null) ?? null;
      if (s !== spot) { clear(spot, ["--mx", "--my"]); spot = s; }
      if (s) { const r = s.getBoundingClientRect(); s.style.setProperty("--mx", `${e.clientX - r.left}px`); s.style.setProperty("--my", `${e.clientY - r.top}px`); }
      if (reduce.matches) return;
      const ti = (t?.closest("[data-tilt]") as HTMLElement | null) ?? null;
      if (ti !== tilt) { clear(tilt, ["--rx", "--ry"]); tilt = ti; }
      if (ti) { const r = ti.getBoundingClientRect(); const x = (e.clientX - r.left) / r.width - 0.5, y = (e.clientY - r.top) / r.height - 0.5;
        ti.style.setProperty("--rx", `${(-y * 5).toFixed(2)}deg`); ti.style.setProperty("--ry", `${(x * 6).toFixed(2)}deg`); }
      const m = (t?.closest("[data-magnetic]") as HTMLElement | null) ?? null;
      if (m !== mag) { clear(mag, ["--tx", "--ty"]); mag = m; }
      if (m) { const r = m.getBoundingClientRect(); const x = e.clientX - (r.left + r.width / 2), y = e.clientY - (r.top + r.height / 2);
        m.style.setProperty("--tx", `${(x * 0.22).toFixed(1)}px`); m.style.setProperty("--ty", `${(y * 0.3).toFixed(1)}px`); }
    };
    const onMove = (e: PointerEvent) => { if (e.pointerType !== "mouse") return; last = e; if (!raf) raf = requestAnimationFrame(frame); };
    const onLeave = () => { clear(spot, ["--mx", "--my"]); clear(tilt, ["--rx", "--ry"]); clear(mag, ["--tx", "--ty"]); spot = tilt = mag = null; };
    document.addEventListener("pointermove", onMove, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    return () => { cancelAnimationFrame(raf); document.removeEventListener("pointermove", onMove); document.documentElement.removeEventListener("pointerleave", onLeave); onLeave(); };
  }, []);
}

/** Lenis smooth wheel scrolling on the marketing pages only (never in the app/admin workspaces, never for
    touch, never with reduced motion). Keyboard, find-in-page, anchors and assistive tech keep native scrolling. */
function useSmoothScroll(enabled: boolean) {
  useEffect(() => {
    if (!enabled) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!fine || reduce) return;
    let lenis: { raf: (t: number) => void; destroy: () => void } | null = null;
    let raf = 0, dead = false;
    import("lenis").then(({ default: Lenis }) => {
      if (dead) return;
      lenis = new Lenis({ duration: 1.05, smoothWheel: true, syncTouch: false, anchors: true, allowNestedScroll: true,
        prevent: (node: HTMLElement) => !!node.closest?.("[data-lenis-prevent], dialog, [role=dialog], #mobile-nav") });
      const loop = (t: number) => { lenis?.raf(t); raf = requestAnimationFrame(loop); };
      raf = requestAnimationFrame(loop);
    }).catch(() => {});
    return () => { dead = true; cancelAnimationFrame(raf); lenis?.destroy(); };
  }, [enabled]);
}

export function MotionEffects() {
  const pathname = usePathname() || "/";
  usePointerEffects();
  const workspace = /^\/(app|admin)(\/|$)/.test(pathname.replace(/^\/TradingWave15/, ""));
  useSmoothScroll(!workspace);
  return null;
}
