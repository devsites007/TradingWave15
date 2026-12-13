# 13 · Motion system (v15.3)

CSS-first, GPU-cheap motion layer. Free/open-source only: CSS keyframes + scroll-driven animations,
framer-motion (MIT, already a dependency) and Lenis (MIT, lazy-loaded chunk).

## Where it lives
- `apps/web/app/globals.css` — "Motion system v15.3" section: split-text keyframes, shimmer, entrance helpers,
  scroll-driven reveals (`data-reveal`, `data-stagger`), scroll-progress hairline, table-row stagger, skeleton shimmer,
  cursor spotlight, animated conic border (`border-flow`, `border-flow-hover`), aurora, tilt/magnetic, button sheen,
  tab/nav/toast/drawer micro-interactions, mobile and reduced-motion overrides.
- `components/motion/Effects.tsx` — one delegated `pointermove` listener (rAF-throttled) that writes CSS vars for
  spotlight (`.panel`, `.card-premium`, `.glass`, `[data-spotlight]`), tilt (`[data-tilt]`) and magnetic buttons
  (`[data-magnetic]`); Lenis smooth wheel scroll on marketing routes only. Fine pointers only.
- `components/motion/Aurora.tsx` — decorative aurora (transform-only drift; static on ≤1023px / touch).
- `components/motion/RouteFade.tsx` — CSS page transition on client navigations, skipped on first load.
- `components/home/Kinetic.tsx` — hero `SplitReveal` (per-char masked rise + blur-in, CSS), `RotatingWords`
  (fixed-width stacked grid, per-letter rise), `SectionHead` (per-word scroll reveal + accent shimmer).
- `components/site/PageShell.tsx` — `RiseTitle` (server-rendered per-word rise) for every PageHero; `Block` headings reveal on scroll.
- `components/market/Status.tsx` — `FlashNumber`: tween between the previous and new real feed value (550 ms) with green/red flash.

## Rules
- Never decorative data: no fake tickers, numbers or charts. Number tweens only run between two real feed values.
- `prefers-reduced-motion: reduce` → every animation/transition off, content fully visible, no tilt/magnetic/Lenis.
- Touch / ≤1023px → no tilt, spotlight, magnetic, Lenis, aurora drift, border spin, shimmer loop or blur.
- Animate only transform / opacity / (one-shot) filter. Hover lift uses the `translate` property so `transform` stays free for tilt.
