"use client";
import { motion } from "framer-motion";
import { Logo } from "@/components/Logo";
import { ThemeToggle } from "@/components/ThemeToggle";
import { ServerStatus } from "@/components/ServerStatus";
import { Aurora } from "@/components/motion/Aurora";

export function AuthShell({ title, subtitle, children, footer }: { title: string; subtitle?: string; children: React.ReactNode; footer?: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <div className="grid flex-1 lg:grid-cols-[1fr_1.1fr]">
        <div className="flex flex-col px-6 py-6 md:px-12">
          <div className="flex items-center justify-between"><Logo /><ThemeToggle /></div>
          <main id="main" className="flex flex-1 items-center justify-center py-10">
            <motion.div initial={{ opacity: 0, y: 14, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }} className="w-full max-w-sm">
              <h1 className="text-2xl font-semibold tracking-tight">
                <span className="sr-only">{title}</span>
                <span aria-hidden>{title.split(" ").map((w, i, a) => <span key={i} className="split-mask" style={{ marginRight: i < a.length - 1 ? "0.25em" : 0 }}><span className={i === a.length - 1 ? "word-rise text-shimmer" : "word-rise"} style={{ ["--d" as string]: 120 + i * 60 }}>{w}</span></span>)}</span>
              </h1>
              {subtitle && <p className="enter-blur mt-2 text-sm text-muted" style={{ ["--d" as string]: 300 }}>{subtitle}</p>}
              <ServerStatus className="mt-6" />
              <div className="mt-6">{children}</div>
              {footer && <div className="mt-6 text-sm text-muted">{footer}</div>}
            </motion.div>
          </main>
          <p className="text-xs text-subtle">Live trading is subject to SEBI regulations and broker approval.</p>
        </div>
        <aside className="relative hidden overflow-hidden border-l border-line/60 bg-surface lg:block" aria-hidden>
          <div className="grid-bg absolute inset-0" />
          <div className="absolute inset-0 bg-[radial-gradient(50%_50%_at_60%_40%,rgb(var(--accent)/0.18),transparent_70%)]" />
          <Aurora />
          <div className="relative flex h-full flex-col justify-end p-12">
            <blockquote className="max-w-md">
              <p className="enter-blur text-2xl font-medium leading-snug tracking-tight" style={{ ["--d" as string]: 300 }}>&ldquo;Every rule written down. Every run reproducible. Every order <span className="text-shimmer">accounted for.</span>&rdquo;</p>
              <footer className="mt-4 text-sm text-muted">The TradingWave operating principle</footer>
            </blockquote>
            <div className="mt-10 grid grid-cols-3 gap-3">
              {["Deterministic", "Auditable", "Risk-first"].map((t, i) => (
                <div key={t} className="glass enter-up px-3 py-3 text-xs text-muted" style={{ ["--d" as string]: 500 + i * 90 }}>{t}</div>
              ))}
            </div>
          </div>
        </aside>
      </div>
    </div>
  );
}
