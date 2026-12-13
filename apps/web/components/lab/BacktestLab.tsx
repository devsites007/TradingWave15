"use client";
import { useEffect, useMemo, useState } from "react";
import { Database, FlaskConical, Hash, Loader2, Play } from "lucide-react";
import type { StrategyDSL } from "@/lib/api";
import { cn, d, inr, num } from "@/lib/format";
import { mget, type BarsResponse, type CatalogItem } from "@/lib/market";
import { runBacktest, TEMPLATES, type BacktestOut, type ChargesModel } from "@/lib/engine";
import { Badge, Card, ErrorBox, Field, Stat } from "@/components/ui";
import { DrawdownChart, EquityChart } from "@/components/charts/SeriesCharts";
import { SourceLine } from "@/components/market/Status";

const TF_LABEL: Record<string, string> = { "5m": "5 minutes · last 5 sessions", "15m": "15 minutes · last 5 sessions", "1h": "1 hour · last month", "1d": "Daily · last year", "1w": "Weekly · last 5 years" };
const CHARGES: { v: ChargesModel; l: string }[] = [
  { v: "india_equity_delivery", l: "NSE equity — delivery" }, { v: "india_equity_intraday", l: "NSE equity — intraday" },
  { v: "india_fno_futures", l: "NSE F&O — futures" }, { v: "none", l: "No charges (non-Indian instruments)" },
];

/** Backtests a strategy in the browser on REAL historical bars from the TradingWave data pipeline. */
export function BacktestLab({ strategies }: { strategies?: { id: string; name: string; dsl: StrategyDSL }[] }) {
  const [cat, setCat] = useState<CatalogItem[]>([]);
  const [tpl, setTpl] = useState(strategies?.length ? `s:${strategies[0].id}` : TEMPLATES[0].key);
  const [params, setParams] = useState<Record<string, number>>({});
  const [inst, setInst] = useState("NIFTY50");
  const [tf, setTf] = useState("1d");
  const [capital, setCapital] = useState(500000);
  const [slip, setSlip] = useState(5);
  const [chg, setChg] = useState<ChargesModel>("india_equity_delivery");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [res, setRes] = useState<{ out: BacktestOut; bars: BarsResponse; dsl: StrategyDSL } | null>(null);

  useEffect(() => { mget<{ instruments: CatalogItem[] }>("/market/catalog").then((c) => setCat(c.instruments.filter((i) => i.feed))).catch((e) => setErr(`Instrument list unavailable: ${e.message}`)); }, []);
  const t = TEMPLATES.find((x) => x.key === tpl);
  const saved = strategies?.find((s) => `s:${s.id}` === tpl);
  useEffect(() => { if (t) setParams(Object.fromEntries(t.params.map((p) => [p.k, p.v]))); }, [t]);
  const current = cat.find((c) => c.id === inst);
  const tfs = useMemo(() => (current?.timeframes ?? ["1d"]).filter((x) => TF_LABEL[x]), [current]);
  useEffect(() => { if (tfs.length && !tfs.includes(tf)) setTf(tfs.includes("1d") ? "1d" : tfs[0]); }, [tfs, tf]);
  useEffect(() => {
    if (!current) return;
    const indian = current.exchange === "NSE" || current.exchange === "BSE";
    setChg((c) => (indian ? (c === "none" ? "india_equity_delivery" : c) : "none"));
  }, [current]);

  const run = async () => {
    setBusy(true); setErr(null);
    try {
      const dsl = saved ? saved.dsl : t!.make(params);
      const bars = await mget<BarsResponse>(`/market/bars?id=${encodeURIComponent(inst)}&tf=${tf}&limit=1500`);
      if (!bars.bars.length) throw new Error("No historical bars are available for this instrument and timeframe.");
      const out = await runBacktest({ ...dsl, timeframe: tf, instruments: [inst] }, bars.bars, { capital, slippage_bps: slip, charges: chg, tz: bars.market?.tz ?? "Asia/Kolkata", intraday: tf !== "1d" && tf !== "1w" && chg === "india_equity_intraday" });
      setRes({ out, bars, dsl });
    } catch (e) { setErr(e instanceof Error ? e.message : String(e)); setRes(null); }
    finally { setBusy(false); }
  };

  const m = res?.out.metrics;
  const groups = useMemo(() => {
    const g: Record<string, CatalogItem[]> = {};
    for (const c of cat) (g[c.group] ??= []).push(c);
    return g;
  }, [cat]);
  const GL: Record<string, string> = { india: "India indices", stocks: "NIFTY 50 stocks", us: "US indices", europe: "Europe", asia: "Asia", commodity: "Global futures", fx: "Forex", crypto: "Crypto" };

  return (
    <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
      <Card title={<span className="inline-flex items-center gap-2"><FlaskConical size={15} className="text-accent" /> Configure</span>}>
        <div className="space-y-4">
          <Field label="Strategy" htmlFor="bt-s">
            <select id="bt-s" className="input" value={tpl} onChange={(e) => setTpl(e.target.value)}>
              {strategies?.length ? <optgroup label="Your strategies">{strategies.map((s) => <option key={s.id} value={`s:${s.id}`}>{s.name}</option>)}</optgroup> : null}
              <optgroup label="Example rules (education, not recommendations)">{TEMPLATES.map((x) => <option key={x.key} value={x.key}>{x.name}</option>)}</optgroup>
            </select>
          </Field>
          {t && <p className="text-xs text-muted">{t.desc}</p>}
          {t && <div className="grid grid-cols-2 gap-3">{t.params.map((p) => (
            <Field key={p.k} label={p.label} htmlFor={`p-${p.k}`}><input id={`p-${p.k}`} type="number" className="input num" min={p.min} max={p.max} step={p.step ?? 1} value={params[p.k] ?? p.v}
              onChange={(e) => setParams((s) => ({ ...s, [p.k]: Math.max(p.min, Math.min(p.max, Number(e.target.value))) }))} /></Field>
          ))}</div>}
          <Field label="Instrument" htmlFor="bt-i">
            <select id="bt-i" className="input" value={inst} onChange={(e) => setInst(e.target.value)} disabled={!cat.length}>
              {!cat.length && <option>Loading instruments…</option>}
              {Object.entries(groups).map(([g, items]) => <optgroup key={g} label={GL[g] ?? g}>{items.map((i) => <option key={i.id} value={i.id}>{i.short} — {i.name}</option>)}</optgroup>)}
            </select>
          </Field>
          <Field label="Timeframe & history" htmlFor="bt-tf">
            <select id="bt-tf" className="input" value={tf} onChange={(e) => setTf(e.target.value)}>{tfs.map((x) => <option key={x} value={x}>{TF_LABEL[x]}</option>)}</select>
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Capital (₹)" htmlFor="bt-c"><input id="bt-c" type="number" min={10000} step={10000} className="input num" value={capital} onChange={(e) => setCapital(Math.max(10000, Number(e.target.value)))} /></Field>
            <Field label="Slippage (bps)" htmlFor="bt-sl"><input id="bt-sl" type="number" min={0} max={100} className="input num" value={slip} onChange={(e) => setSlip(Math.max(0, Number(e.target.value)))} /></Field>
          </div>
          <Field label="Charges model" htmlFor="bt-ch" hint="Indian reference charges (STT, exchange, SEBI, stamp duty, GST) — schedule IN-2026.04; verify with your broker.">
            <select id="bt-ch" className="input" value={chg} onChange={(e) => setChg(e.target.value as ChargesModel)}>{CHARGES.map((c) => <option key={c.v} value={c.v}>{c.l}</option>)}</select>
          </Field>
          <button onClick={run} disabled={busy || !cat.length} className="btn-primary h-11 w-full">{busy ? <Loader2 size={16} className="animate-spin" /> : <Play size={16} />} Run backtest on real data</button>
          <p className="text-[11px] leading-relaxed text-subtle">Runs entirely in your browser. Signals on a bar&apos;s close fill at the next bar&apos;s open plus slippage; stops are checked pessimistically. Simulated results do not guarantee future returns and are not investment advice.</p>
        </div>
      </Card>

      <div className="min-w-0 space-y-5">
        {err && <ErrorBox message={err} />}
        {!res && !err && (
          <div className="panel grid min-h-[420px] place-items-center p-8 text-center">
            <div className="max-w-md">
              <Database className="mx-auto text-accent" />
              <h3 className="mt-3 text-lg font-semibold">Backtest on real market history</h3>
              <p className="mt-2 text-sm text-muted">Daily bars cover the last year, weekly bars five years, and intraday bars the last five sessions — fetched from Yahoo Finance with CNBC and Stooq as fallbacks. Every bar is a real exchange print from the named source.</p>
            </div>
          </div>
        )}
        {res && m && (
          <>
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="up">Real historical data</Badge><Badge tone="accent">Browser engine</Badge>
              <span className="num inline-flex items-center gap-1 text-[11px] text-subtle"><Hash size={11} /> {res.out.hash.slice(0, 16)}</span>
            </div>
            <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
              <Stat label="Total return" value={`${num(m.total_return_pct)}%`} tone={(m.total_return_pct ?? 0) >= 0 ? "up" : "down"} sub={`Buy & hold ${num(m.buy_hold_return_pct)}%`} />
              <Stat label="Max drawdown" value={`${num(m.max_drawdown_pct)}%`} tone="down" sub={m.cagr_pct !== null ? `CAGR ${num(m.cagr_pct)}%` : "CAGR needs ≥ 3 months"} />
              <Stat label="Trades" value={m.trades ?? 0} sub={m.win_rate_pct !== null ? `Win rate ${num(m.win_rate_pct)}%` : "—"} />
              <Stat label="Sharpe" value={m.sharpe ?? "—"} sub={`Sortino ${m.sortino ?? "—"} · PF ${m.profit_factor ?? "—"}`} />
            </div>
            <Card title="Equity curve" action={<span className="text-xs text-muted">Final {inr(m.final_equity)} · charges {inr(m.total_charges)} · exposure {num(m.exposure_pct)}%</span>}>
              <EquityChart data={res.out.equity.map((e) => ({ ts: new Date(e.t * 1000).toISOString(), equity: e.equity }))} />
            </Card>
            <Card title="Drawdown"><DrawdownChart data={res.out.drawdown.map((e) => ({ ts: new Date(e.t * 1000).toISOString(), dd: e.dd }))} /></Card>
            <Card title={`Trade ledger (${res.out.trades.length})`}>
              {res.out.trades.length ? (
                <div className="max-h-[420px] overflow-auto">
                  <table className="table-tw">
                    <thead><tr><th>#</th><th>Entry</th><th className="text-right">Price</th><th>Exit</th><th className="text-right">Price</th><th className="text-right">Qty</th><th className="text-right">P&amp;L</th><th className="text-right">%</th><th>Reason</th></tr></thead>
                    <tbody>{res.out.trades.map((x) => (
                      <tr key={x.n}><td className="num text-subtle">{x.n}</td><td className="text-xs">{d(x.entry_t)}</td><td className="num text-right">{num(x.entry)}</td><td className="text-xs">{d(x.exit_t)}</td><td className="num text-right">{num(x.exit)}</td>
                        <td className="num text-right">{x.qty}</td><td className={cn("num text-right", x.pnl >= 0 ? "text-up" : "text-down")}>{inr(x.pnl)}</td><td className={cn("num text-right", x.pnl >= 0 ? "text-up" : "text-down")}>{num(x.pnl_pct)}%</td><td className="text-xs text-muted">{x.reason.replace(/_/g, " ")}</td></tr>
                    ))}</tbody>
                  </table>
                </div>
              ) : <p className="text-sm text-muted">No trades: the entry rule never fired on this history. Try another instrument, timeframe or parameter.</p>}
            </Card>
            <div className="panel p-4">
              <SourceLine status={res.bars.status} source={res.bars.source} url={res.bars.source_url} asOf={res.bars.as_of}
                extra={<span>· {res.bars.bars.length} bars {d(res.bars.bars[0].t)} → {d(res.bars.bars[res.bars.bars.length - 1].t)} · {res.bars.short} {res.bars.tf}</span>} />
              {res.bars.note && <p className="mt-1 text-[11px] text-subtle">{res.bars.note}</p>}
              {res.out.notes.slice(0, 3).map((n) => <p key={n} className="mt-1 text-[11px] text-subtle">{n}</p>)}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
