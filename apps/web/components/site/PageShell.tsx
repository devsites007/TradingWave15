import { SiteFooter, SiteHeader } from "@/components/marketing/SiteChrome";
import { Aurora } from "@/components/motion/Aurora";
import { RouteFade } from "@/components/motion/RouteFade";

export function PageShell({ children }: { children: React.ReactNode }) {
  return (<><SiteHeader /><main id="main"><RouteFade>{children}</RouteFade></main><SiteFooter /></>);
}

/** Server-rendered word-by-word masked rise; the last word carries the accent shimmer. CSS only. */
export function RiseTitle({ text, start = 0, step = 55, accentLast = true }: { text: string; start?: number; step?: number; accentLast?: boolean }) {
  const words = text.split(" ");
  return (<>
    <span className="sr-only">{text}</span>
    <span aria-hidden>
      {words.map((w, i) => (
        <span key={i} className="split-mask" style={{ marginRight: i < words.length - 1 ? "0.25em" : 0 }}>
          <span className={accentLast && i === words.length - 1 && words.length > 1 ? "word-rise text-shimmer" : "word-rise"} style={{ ["--d" as string]: start + i * step }}>{w}</span>
        </span>
      ))}
    </span>
  </>);
}

export function PageHero({ eyebrow, title, sub, children }: { eyebrow: string; title: string; sub?: string; children?: React.ReactNode }) {
  return (
    <section className="relative isolate overflow-hidden border-b border-line/50">
      <div className="absolute inset-0 -z-10 bg-[radial-gradient(70%_80%_at_50%_-20%,rgb(var(--accent-2)/0.14),transparent_60%)]" aria-hidden />
      <Aurora className="-z-10 opacity-70" />
      <div className="grid-bg absolute inset-0 -z-10 [mask-image:radial-gradient(70%_70%_at_50%_0%,black,transparent)]" aria-hidden />
      <div className="mx-auto max-w-[1440px] px-5 pb-12 pt-14 md:px-8 md:pb-16 md:pt-20">
        <div className="enter-up inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-accent"><span className="h-px w-6 bg-accent" />{eyebrow}</div>
        <h1 className="mt-4 max-w-4xl text-[clamp(2.2rem,5vw,3.8rem)] font-semibold leading-[1.04] tracking-[-0.04em]"><RiseTitle text={title} start={60} /></h1>
        {sub && <p className="enter-blur mt-5 max-w-2xl text-base leading-relaxed text-muted md:text-lg" style={{ ["--d" as string]: 260 }}>{sub}</p>}
        {children && <div className="enter-up mt-8" style={{ ["--d" as string]: 380 }}>{children}</div>}
      </div>
    </section>
  );
}

export function Block({ eyebrow, title, sub, children, id }: { eyebrow?: string; title: string; sub?: string; children: React.ReactNode; id?: string }) {
  return (
    <section id={id} className="scroll-mt-20 border-b border-line/40 py-14 md:py-20">
      <div className="mx-auto max-w-[1440px] px-5 md:px-8">
        <div data-reveal>
          {eyebrow && <div className="label">{eyebrow}</div>}
          <h2 className="mt-2 text-2xl font-semibold tracking-tight md:text-3xl">{title}</h2>
          {sub && <p className="mt-2 max-w-3xl text-sm leading-relaxed text-muted md:text-base">{sub}</p>}
        </div>
        <div className="mt-8">{children}</div>
      </div>
    </section>
  );
}
