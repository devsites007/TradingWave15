"use client";
import { useEffect, useState } from "react";
import { useMounted } from "@/lib/use-mounted";
import Link from "next/link";
import { ArrowRight, FlaskConical, Plus, Sparkles, Wallet, Workflow } from "lucide-react";
import { api } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { useAsync } from "@/lib/useAsync";
import { dt, inr, signClass } from "@/lib/format";
import { Card, Empty, ErrorBox, PageHeader, Skeleton, Stat } from "@/components/ui";

/** The browser paper account (components/lab/PaperLab.tsx keeps it in localStorage under this key). */
interface PaperBook { cash: number; realised: number; positions: { id: string; qty: number }[]; orders: { status: string }[] }
function readPaper(): PaperBook | null {
  try { const a = JSON.parse(localStorage.getItem("tw.paperlab.v1") || "null"); return a && Array.isArray(a.positions) ? a : null; } catch { return null; }
}

export default function Dashboard() {
  const { user } = useAuth();
  const strategies = useAsync(() => api.strategies.list());
  const [paper, setPaper] = useState<PaperBook | null | undefined>(undefined);
  useEffect(() => { setPaper(readPaper()); }, []);
  const mounted = useMounted();
  const greeting = !mounted ? "Welcome back" : (() => { const h = new Date().getHours(); return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening"; })();
  const filled = paper?.orders.filter((o) => o.status === "filled").length ?? 0;

  return (
    <>
      <PageHeader eyebrow="Dashboard" title={`${greeting}${user?.full_name ? `, ${user.full_name.split(" ")[0]}` : ""}`}
        subtitle="Your strategies, and the paper account kept in this browser."
        actions={<>
          <Link href="/app/waveai" className="btn-ghost"><Sparkles size={15} /> Ask WaveAI</Link>
          <Link href="/app/strategies/edit" className="btn-primary"><Plus size={15} /> New strategy</Link>
        </>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {strategies.loading ? <Skeleton className="h-[92px] rounded-2xl" /> : <Stat label="Strategies" value={strategies.error ? "—" : strategies.data?.length ?? 0} sub="in your library" />}
        {paper === undefined ? <Skeleton className="h-[92px] rounded-2xl" /> : <Stat label="Paper cash" value={paper ? inr(paper.cash) : "—"} sub={paper ? "virtual, this browser" : "no paper trades yet"} />}
        {paper === undefined ? <Skeleton className="h-[92px] rounded-2xl" /> : <Stat label="Realised paper P&L" value={paper ? inr(paper.realised) : "—"} tone={paper && paper.realised > 0 ? "up" : paper && paper.realised < 0 ? "down" : "neutral"} sub="after charges" />}
        {paper === undefined ? <Skeleton className="h-[92px] rounded-2xl" /> : <Stat label="Paper orders filled" value={filled} sub={`${paper?.positions.length ?? 0} open position(s)`} />}
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[1.6fr_1fr]">
        <Card title="Strategies" action={<Link href="/app/strategies" className="text-xs text-accent hover:underline">View all</Link>}>
          {strategies.loading ? <Skeleton className="h-24" />
            : strategies.error ? <ErrorBox message={strategies.error} onRetry={strategies.reload} />
            : !strategies.data?.length ? <Empty icon={<Workflow size={18} />} title="No strategies yet" hint="Build one visually, in plain English or in code, then backtest it on real history." action={<Link href="/app/strategies/edit" className="btn-primary">Create strategy</Link>} />
            : (
              <ul className="space-y-1">
                {strategies.data.slice(0, 8).map((s) => (
                  <li key={s.id}>
                    <Link href={`/app/strategies/edit?id=${encodeURIComponent(s.id)}`} className="flex items-center justify-between rounded-lg px-2 py-2 hover:bg-raised">
                      <span className="truncate text-sm">{s.name}</span>
                      <span className="flex items-center gap-2 text-xs text-subtle">v{s.latest_version} · {dt(s.updated_at)} <ArrowRight size={12} /></span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
        </Card>

        <div className="space-y-6">
          <Card title="Backtest lab" action={<Link href="/app/backtest" className="text-xs text-accent hover:underline">Open</Link>}>
            <div className="flex items-start gap-3 text-sm text-muted"><FlaskConical size={18} className="mt-0.5 shrink-0 text-accent" />Run your saved strategies on real historical candles — NIFTY 50 stocks, indices, futures, FX and crypto — with Indian charges and slippage.</div>
          </Card>
          <Card title="Paper account" action={<Link href="/app/paper" className="text-xs text-accent hover:underline">Trade</Link>}>
            {paper === undefined ? <Skeleton className="h-16" /> : !paper ? (
              <Empty icon={<Wallet size={18} />} title="No paper trades yet" hint="₹10,00,000 of virtual cash, filled at real delayed prices while markets are open." action={<Link href="/app/paper" className="btn-ghost">Place a paper order</Link>} />
            ) : (
              <dl className="grid grid-cols-2 gap-y-2 text-sm">
                <dt className="text-muted">Cash</dt><dd className="num text-right">{inr(paper.cash)}</dd>
                <dt className="text-muted">Realised P&amp;L</dt><dd className={`num text-right ${signClass(paper.realised)}`}>{inr(paper.realised)}</dd>
                <dt className="text-muted">Open positions</dt><dd className="num text-right">{paper.positions.length}</dd>
              </dl>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}
