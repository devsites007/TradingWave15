"use client";
import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, CircleSlash, ExternalLink, Loader2, RefreshCw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/format";
import { API_URL } from "@/lib/api";
import { ago, fmtPrice, STATUS_LABEL } from "@/lib/market";
import { DATA_BASES, DATA_REPO, dataGet, noteHealth, useSourceHealth } from "@/lib/data-source";
import { probeLlm, LLM_CHAIN } from "@/lib/waveai-free";
import { StatusBadge } from "./Status";

interface ProviderRow { label: string; url: string; terms: string; ok: number; fail: number; tripped: boolean; last_error: string | null; last_ok: number | null; p50_ms: number | null; state: string; checked_at: number | null }
interface StatusDoc { generated_at: number; duration_s: number; providers: Record<string, ProviderRow>; counts: Record<string, number>; run: { id: string | null; url: string | null } }

export const CHAINS: { data: string; chain: string[]; cadence: string; status: string }[] = [
  { data: "NIFTY 50, SENSEX, BANK NIFTY, FINNIFTY, NIFTY IT, NIFTY Midcap 100, India VIX", chain: ["Yahoo Finance (query1)", "Yahoo Finance (query2)", "CNBC", "Moneycontrol", "NSE public JSON", "last good → STALE"], cadence: "Every 5 min, 09:00–16:25 IST Mon–Fri · every 30 min otherwise", status: "DELAYED / MARKET CLOSED" },
  { data: "All 50 NIFTY 50 stocks (+ gainers, losers, most active, volatile)", chain: ["Yahoo Finance", "CNBC", "Moneycontrol", "NSE public JSON", "last good → STALE"], cadence: "Quotes every run · 5-min bars hourly · daily bars every 3 h", status: "DELAYED / MARKET CLOSED" },
  { data: "S&P 500, Nasdaq, Dow, FTSE 100, DAX, CAC 40, STOXX 600, Nikkei 225, Hang Seng, Shanghai, KOSPI", chain: ["Yahoo Finance", "CNBC", "Stooq", "last good → STALE"], cadence: "Every run", status: "DELAYED / MARKET CLOSED" },
  { data: "Gold, silver, WTI, Brent, natural gas, copper (COMEX / NYMEX / ICE front-month futures — not MCX)", chain: ["Yahoo Finance", "CNBC", "last good → STALE"], cadence: "Every run", status: "DELAYED" },
  { data: "USD/INR, EUR/USD, GBP/USD, USD/JPY, AUD/USD, USD/CHF, USD/CAD, EUR/INR, GBP/INR", chain: ["Yahoo Finance", "CNBC", "browser: Frankfurter (ECB)", "browser: open.er-api.com"], cadence: "Every run", status: "DELAYED (DAILY REFERENCE on browser fallback)" },
  { data: "BTC, ETH, SOL, XRP", chain: ["Coinbase WebSocket (browser)", "Kraken WebSocket v2", "Coinbase REST", "Binance REST", "CoinGecko", "pipeline snapshot"], cadence: "Streaming", status: "LIVE (WebSocket) / DELAYED (REST)" },
  { data: "Chart history 5m · 15m · 30m · 1h · 4h · 1D · 1W", chain: ["Yahoo Finance chart", "CNBC charts", "Stooq (daily/weekly)", "last good → STALE"], cadence: "5m every run in session · 1h every 30 min · 1D hourly · 1W every 6 h", status: "DELAYED" },
  { data: "Market news", chain: ["Economic Times", "Mint", "Business Standard", "BusinessLine", "Google News (incl. Moneycontrol)"], cadence: "Every run (≈5–30 min), deduplicated", status: "Headline + link" },
  { data: "Economic calendar (this week)", chain: ["Forex Factory JSON", "faireconomy CDN mirror", "Forex Factory XML", "last good → STALE"], cadence: "At most hourly", status: "DELAYED" },
  { data: "WaveAI answers", chain: [...LLM_CHAIN.map((x) => x.label)], cadence: "On demand", status: "Provider named on every reply" },
];

function Dot({ state }: { state: string }) {
  const c = state === "up" ? "bg-up" : state === "degraded" ? "bg-warn" : state === "down" ? "bg-down" : "bg-subtle";
  return <span className={cn("inline-block h-2 w-2 shrink-0 rounded-full", c, state === "up" && "animate-pulse-dot")} aria-hidden />;
}

export function DataSourcesStatus() {
  const [doc, setDoc] = useState<StatusDoc | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [n, setN] = useState(0);
  const browser = useSourceHealth();
  const [probing, setProbing] = useState(false);
  const [quotes, setQuotes] = useState<Record<string, { price: number | null; provider: string | null; status: string; attempts?: string[]; short: string; decimals: number; as_of: number | null }>>({});
  const [news, setNews] = useState<{ fetched_at: number; feeds: { id: string; publisher: string; ok: boolean; items: number; error: string | null }[] } | null>(null);
  const [cal, setCal] = useState<{ fetched_at: number; status: string; events: unknown[] } | null>(null);

  useEffect(() => {
    let dead = false;
    dataGet<StatusDoc>("status.json", 0).then((d) => { if (!dead) { setDoc(d); setErr(null); } }).catch((e) => !dead && setErr(String(e)));
    dataGet<{ quotes: typeof quotes }>("snapshot.json", 0).then((d) => !dead && setQuotes(d.quotes)).catch(() => {});
    dataGet<NonNullable<typeof news>>("news.json", 0).then((d) => !dead && setNews(d)).catch(() => {});
    dataGet<NonNullable<typeof cal>>("calendar.json", 0).then((d) => !dead && setCal(d)).catch(() => {});
    return () => { dead = true; };
  }, [n]);

  const probe = async () => {
    setProbing(true);
    const t = async (id: string, label: string, url: string, init?: RequestInit) => {
      const t0 = performance.now();
      // no-cors probes resolve with an opaque response when the host answers (the API does not list this origin for CORS, so a normal fetch would be blocked and logged)
      try { const r = await fetch(url, { ...init, cache: "no-store" }); if (r.type !== "opaque" && !r.ok) throw new Error(`HTTP ${r.status}`); noteHealth(id, label, true, Math.round(performance.now() - t0)); }
      catch (e) { noteHealth(id, label, false, null, e instanceof Error ? e.message : String(e)); }
    };
    await Promise.all([
      ...DATA_BASES.map((b) => t(`cdn:${b.id}`, b.label, `${b.base}/status.json?p=${Date.now()}`)),
      t("crypto:coinbase-rest", "Coinbase Exchange REST", "https://api.exchange.coinbase.com/products/BTC-USD/ticker"),
      t("fx:frankfurter", "Frankfurter (ECB)", "https://api.frankfurter.dev/v1/latest?base=USD&symbols=INR"),
      t("fx:er-api", "open.er-api.com", "https://open.er-api.com/v6/latest/USD"),
      t("api:render", "TradingWave platform API (accounts, strategies, billing)", `${API_URL}/health`, { mode: "no-cors" }),
      probeLlm(),
    ]);
    setProbing(false);
  };
  useEffect(() => { probe(); }, []);

  const rows = useMemo(() => Object.entries(doc?.providers ?? {}), [doc]);
  const qlist = Object.values(quotes);
  const age = doc ? Date.now() / 1000 - doc.generated_at : null;
  return (
    <div className="space-y-10">
      {/* pipeline summary */}
      <div className="grid gap-4 md:grid-cols-4" data-stagger>
        <div className="card-premium p-5 md:col-span-2">
          <div className="label">Data pipeline</div>
          {doc ? (
            <>
              <div className="mt-2 flex items-center gap-2 text-lg font-semibold"><Dot state={age !== null && age < 75 * 60 ? "up" : "degraded"} /> Last run {ago(doc.generated_at)}</div>
              <p className="mt-1 text-sm text-muted">{new Date(doc.generated_at * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" })} IST · took {doc.duration_s}s ·{" "}
                {doc.run?.url ? <a className="text-accent underline" href={doc.run.url} target="_blank" rel="noopener noreferrer">GitHub Actions run</a> : "local run"}</p>
              <p className="mt-2 text-xs text-subtle">Scheduled GitHub Actions workflow in <a className="underline" href={`https://github.com/${DATA_REPO}`} target="_blank" rel="noopener noreferrer">{DATA_REPO}</a>, published to the <code>data</code> branch. GitHub may delay scheduled runs by several minutes at busy times.</p>
            </>
          ) : err ? <p className="mt-2 text-sm text-down">Status file unreachable on every mirror: {err}</p> : <Loader2 className="mt-3 animate-spin text-subtle" size={18} />}
        </div>
        <div className="card-premium p-5">
          <div className="label">Instruments</div>
          <div className="mt-2 text-3xl font-semibold num">{doc ? doc.counts.fresh : "—"}<span className="text-base text-subtle"> / {doc?.counts.instruments ?? "—"}</span></div>
          <p className="mt-1 text-xs text-muted">priced from a source on the last run{doc && doc.counts.stale ? ` · ${doc.counts.stale} stale (last good value)` : ""}{doc && doc.counts.missing ? ` · ${doc.counts.missing} unavailable` : ""}</p>
        </div>
        <div className="card-premium p-5">
          <div className="label">News · calendar</div>
          <div className="mt-2 text-sm"><span className="font-semibold">{news ? news.feeds.filter((f) => f.ok).length : "—"}</span> of {news?.feeds.length ?? "—"} feeds up · {news ? ago(news.fetched_at) : "—"}</div>
          <div className="mt-1 text-sm"><span className="font-semibold">{cal ? cal.events.length : "—"}</span> calendar events · {cal ? ago(cal.fetched_at) : "—"}</div>
        </div>
      </div>

      {/* server-side providers */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="text-lg font-semibold tracking-tight">Server-side providers (last pipeline run)</h3><p className="text-sm text-muted">A provider that rate-limits (HTTP 429/403) is tripped for the rest of the run and the next source in the chain answers.</p></div>
          <button onClick={() => setN((x) => x + 1)} className="btn-ghost h-9"><RefreshCw size={14} /> Reload</button>
        </div>
        <div className="card-premium mt-4 overflow-x-auto p-2">
          <table className="table-tw">
            <thead><tr><th>Provider</th><th>State</th><th className="text-right">OK</th><th className="text-right">Failed</th><th className="hidden text-right md:table-cell">p50</th><th className="hidden md:table-cell">Last success</th><th>Last error</th><th className="hidden lg:table-cell">Terms</th></tr></thead>
            <tbody>
              {rows.map(([k, p]) => (
                <tr key={k}>
                  <td className="font-medium">{p.url ? <a href={p.url} target="_blank" rel="noopener noreferrer" className="hover:underline">{p.label}</a> : p.label}</td>
                  <td><span className="inline-flex items-center gap-1.5 text-xs capitalize"><Dot state={p.state} />{p.state === "unused" ? "standby" : p.state}{p.tripped ? " · tripped" : ""}</span></td>
                  <td className="num text-right">{p.ok}</td><td className="num text-right">{p.fail}</td>
                  <td className="num hidden text-right text-muted md:table-cell">{p.p50_ms !== null ? `${p.p50_ms} ms` : "—"}</td>
                  <td className="hidden text-xs text-muted md:table-cell">{p.last_ok ? ago(p.last_ok) : "—"}</td>
                  <td className="max-w-[14rem] truncate text-xs text-subtle" title={p.last_error ?? ""}>{p.last_error ?? "—"}</td>
                  <td className="hidden max-w-[22rem] whitespace-normal text-[11px] text-subtle lg:table-cell">{p.terms}</td>
                </tr>
              ))}
              {!rows.length && <tr><td colSpan={8} className="py-8 text-center text-sm text-muted">{err ? "Status unavailable." : "Loading…"}</td></tr>}
            </tbody>
          </table>
        </div>
        <p className="mt-2 text-[11px] text-subtle">“Standby” means the provider was not needed on this run because an earlier source in its chain answered.</p>
      </section>

      {/* browser-side */}
      <section>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div><h3 className="text-lg font-semibold tracking-tight">From your browser, right now</h3><p className="text-sm text-muted">Live checks of the mirrors and keyless sources this page uses directly.</p></div>
          <button onClick={probe} disabled={probing} className="btn-ghost h-9">{probing ? <Loader2 size={14} className="animate-spin" /> : <RefreshCw size={14} />} Re-check</button>
        </div>
        <ul className="mt-4 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {browser.sort((a, b) => a.label.localeCompare(b.label)).map((h) => (
            <li key={h.id} className="flex items-start gap-3 rounded-xl border border-line/60 bg-surface/60 px-3.5 py-3">
              {h.state === "up" ? <CheckCircle2 size={16} className="mt-0.5 shrink-0 text-up" /> : h.state === "down" ? <TriangleAlert size={16} className="mt-0.5 shrink-0 text-down" /> : <CircleSlash size={16} className="mt-0.5 shrink-0 text-subtle" />}
              <div className="min-w-0">
                <div className="text-sm font-medium">{h.label}</div>
                <div className="text-[11px] text-subtle">{h.state === "up" ? `OK${h.last_ms !== null ? ` · ${h.last_ms} ms` : ""}` : h.state === "down" ? `Unreachable · ${h.last_error ?? ""}` : "Not checked"}{h.id === "api:render" && h.state !== "up" ? " — optional; the site works without it" : ""}</div>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {/* chains */}
      <section>
        <h3 className="text-lg font-semibold tracking-tight">Failover chains and refresh cadence</h3>
        <div className="card-premium mt-4 overflow-x-auto p-2">
          <table className="table-tw">
            <thead><tr><th>Data</th><th>Chain (first source that answers wins)</th><th className="hidden md:table-cell">Refresh</th><th>Label</th></tr></thead>
            <tbody>{CHAINS.map((c) => (
              <tr key={c.data}>
                <td className="max-w-[18rem] whitespace-normal text-sm font-medium">{c.data}</td>
                <td className="whitespace-normal"><div className="flex flex-wrap items-center gap-1">{c.chain.map((s, i) => <span key={s} className="inline-flex items-center gap-1 text-xs">{i > 0 && <span className="text-subtle">→</span>}<span className="rounded-md border border-line/70 bg-bg/40 px-1.5 py-0.5">{s}</span></span>)}</div></td>
                <td className="hidden max-w-[14rem] whitespace-normal text-xs text-muted md:table-cell">{c.cadence}</td>
                <td className="text-[11px] text-subtle">{c.status}</td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </section>

      {/* per instrument */}
      <section>
        <h3 className="text-lg font-semibold tracking-tight">Every instrument, as published</h3>
        <p className="text-sm text-muted">Which source answered on the last run, and what was tried first.</p>
        <details className="card-premium mt-4 p-2">
          <summary className="cursor-pointer px-3 py-2 text-sm font-medium">Show {qlist.length} instruments</summary>
          <div className="overflow-x-auto">
            <table className="table-tw">
              <thead><tr><th>Instrument</th><th className="text-right">Value</th><th>Status</th><th>Answered by</th><th className="hidden md:table-cell">Attempts</th></tr></thead>
              <tbody>{qlist.map((q) => (
                <tr key={q.short + q.provider}>
                  <td className="font-medium">{q.short}</td><td className="num text-right">{fmtPrice(q.price, q.decimals)}</td>
                  <td><StatusBadge status={(q.status as never) ?? "offline"} compact /> <span className="text-[11px] text-subtle">{STATUS_LABEL[q.status] ?? q.status}</span></td>
                  <td className="text-xs">{q.provider ?? "—"}</td><td className="hidden text-[11px] text-subtle md:table-cell">{(q.attempts ?? []).join(" → ")}</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </details>
      </section>
      <p className="flex items-center gap-1.5 text-[11px] text-subtle"><ExternalLink size={11} /> Yahoo Finance, CNBC, Moneycontrol, Stooq and NSE endpoints are unofficial and undocumented; they can change or stop without notice, which is why every dataset has a chain and an honest STALE state.</p>
    </div>
  );
}
