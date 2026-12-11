"use client";
import { memo, useMemo, useState } from "react";
import { ArrowDownUp, LineChart, Search } from "lucide-react";
import { cn } from "@/lib/format";
import { fmtChange, fmtPct, fmtPrice, fmtVolume, provenance, useMarketSubscription, useQuote, useQuotes, type QuoteItem } from "@/lib/market";
import { NIFTY50 } from "@/lib/nifty50";
import { FlashNumber, SourceLine, StatusBadge } from "./Status";

const IDS = NIFTY50.map(([s]) => `NSE:${s}`);
type SortKey = "name" | "price" | "change_pct" | "volume" | "range";
export const openChart = (id: string) => window.dispatchEvent(new CustomEvent("tw:chart", { detail: id }));

const Row = memo(function Row({ id, name, industry, i }: { id: string; name: string; industry: string; i: number }) {
  const q = useQuote(id);
  const up = (q?.change ?? 0) > 0, down = (q?.change ?? 0) < 0;
  const range = q && q.high !== null && q.low !== null && q.price !== null && q.high > q.low ? ((q.price - q.low) / (q.high - q.low)) * 100 : null;
  return (
    <tr className="group hover:bg-raised/50" title={provenance(q)}>
      <td className="num text-subtle">{i + 1}</td>
      <td className="max-w-[16rem]"><span className="block truncate font-medium">{name}</span><span className="block truncate text-[11px] text-subtle sm:hidden">{industry}</span></td>
      <td><button onClick={() => openChart(id)} className="num inline-flex items-center gap-1 rounded-md border border-line/70 px-1.5 py-0.5 text-xs text-accent hover:border-accent/60" title="Open chart"><LineChart size={11} aria-hidden />{id.slice(4)}</button></td>
      <td className="hidden text-muted md:table-cell">{industry}</td>
      <td className="text-right">{q && q.price !== null ? <FlashNumber value={q.price} text={fmtPrice(q.price, q.decimals)} className="text-fg" /> : <span className="text-subtle">—</span>}</td>
      <td className={cn("num hidden text-right sm:table-cell", up && "text-up", down && "text-down")}>{fmtChange(q?.change, q?.decimals)}</td>
      <td className="text-right"><span className={cn("num inline-block min-w-[4.5rem] rounded-md px-1.5 py-0.5 text-right text-xs font-medium", up && "bg-up/10 text-up", down && "bg-down/10 text-down")}>{fmtPct(q?.change_pct)}</span></td>
      <td className="hidden lg:table-cell">
        {range !== null ? (
          <div className="flex items-center gap-2 text-[10px] text-subtle" aria-label={`Day range ${fmtPrice(q!.low)} to ${fmtPrice(q!.high)}`}>
            <span className="num">{fmtPrice(q!.low, q!.decimals)}</span>
            <span className="relative h-1 w-20 rounded-full bg-line"><span className="absolute top-1/2 h-2.5 w-1 -translate-y-1/2 rounded bg-accent" style={{ left: `calc(${range}% - 2px)` }} /></span>
            <span className="num">{fmtPrice(q!.high, q!.decimals)}</span>
          </div>
        ) : <span className="text-subtle">—</span>}
      </td>
      <td className="num hidden text-right text-muted md:table-cell">{fmtVolume(q?.volume)}</td>
      <td className="hidden text-right xl:table-cell">{q && <StatusBadge status={q.status} compact />}</td>
    </tr>
  );
});

function Sorter({ k, cur, set, children, className }: { k: SortKey; cur: [SortKey, 1 | -1]; set: (s: [SortKey, 1 | -1]) => void; children: React.ReactNode; className?: string }) {
  return (
    <th className={className} aria-sort={cur[0] === k ? (cur[1] > 0 ? "ascending" : "descending") : "none"}>
      <button onClick={() => set([k, cur[0] === k ? (cur[1] === 1 ? -1 : 1) : -1])} className="inline-flex items-center gap-1 hover:text-fg">{children}<ArrowDownUp size={10} aria-hidden className={cur[0] === k ? "text-accent" : "opacity-40"} /></button>
    </th>
  );
}

/** NIFTY 50 constituents with real delayed quotes (Yahoo Finance → CNBC → Moneycontrol → NSE), sortable and searchable. */
export function StocksTable() {
  useMarketSubscription(IDS);
  const [q, setQ] = useState("");
  const [ind, setInd] = useState("");
  const [sort, setSort] = useState<[SortKey, 1 | -1]>(["change_pct", -1]);
  // read quotes for sorting without subscribing every row twice
  const vals = useQuotes(IDS);
  const snap = useMemo(() => IDS.map((id, k) => [id, vals[k]] as const), [vals]);
  const industries = useMemo(() => [...new Set(NIFTY50.map((r) => r[2]))].sort(), []);
  const rows = useMemo(() => {
    const val = (x: QuoteItem | undefined, name: string): number | string => {
      if (sort[0] === "name") return name;
      if (!x) return -Infinity;
      if (sort[0] === "range") return x.prev_close && x.high !== null && x.low !== null ? (x.high - x.low) / x.prev_close : -Infinity;
      return (x[sort[0]] as number | null) ?? -Infinity;
    };
    return NIFTY50.map(([s, n, i], k) => ({ id: `NSE:${s}`, s, n, i, q: snap[k][1] }))
      .filter((r) => (!q || `${r.s} ${r.n}`.toLowerCase().includes(q.toLowerCase())) && (!ind || r.i === ind))
      .sort((a, b) => { const x = val(a.q, a.n), y = val(b.q, b.n); return (x < y ? -1 : x > y ? 1 : 0) * sort[1]; });
  }, [q, ind, sort, snap]);
  const first = snap.find(([, v]) => v)?.[1];
  const adv = snap.filter(([, v]) => (v?.change ?? 0) > 0).length, dec = snap.filter(([, v]) => (v?.change ?? 0) < 0).length;
  return (
    <div className="card-premium overflow-hidden">
      <div className="flex flex-wrap items-center gap-2 border-b border-line/60 p-3">
        <label className="relative flex-1 sm:max-w-xs">
          <span className="sr-only">Search NIFTY 50 stocks</span>
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-subtle" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search company or symbol" className="input h-9 pl-8" />
        </label>
        <label className="sr-only" htmlFor="ind">Industry</label>
        <select id="ind" value={ind} onChange={(e) => setInd(e.target.value)} className="h-9 rounded-lg border border-line bg-bg/60 px-2.5 text-xs text-fg">
          <option value="">All industries</option>{industries.map((x) => <option key={x}>{x}</option>)}
        </select>
        {first && <span className="ml-auto text-xs text-muted"><span className="text-up">{adv} advancing</span> · <span className="text-down">{dec} declining</span> · {50 - adv - dec} unchanged</span>}
      </div>
      <div className="overflow-x-auto p-2">
        <table className="table-tw">
          <caption className="sr-only">NIFTY 50 constituents with delayed quotes</caption>
          <thead><tr>
            <th>#</th><Sorter k="name" cur={sort} set={setSort}>Company</Sorter><th>Symbol</th><th className="hidden md:table-cell">Industry</th>
            <Sorter k="price" cur={sort} set={setSort} className="text-right">LTP</Sorter><th className="hidden text-right sm:table-cell">Change</th>
            <Sorter k="change_pct" cur={sort} set={setSort} className="text-right">% Chg</Sorter><Sorter k="range" cur={sort} set={setSort} className="hidden lg:table-cell">Day range</Sorter>
            <Sorter k="volume" cur={sort} set={setSort} className="hidden text-right md:table-cell">Volume</Sorter><th className="hidden xl:table-cell"><span className="sr-only">Status</span></th>
          </tr></thead>
          <tbody>{rows.map((r, i) => <Row key={r.id} id={r.id} name={r.n} industry={r.i} i={i} />)}</tbody>
        </table>
      </div>
      <div className="border-t border-line/60 px-4 py-2.5">
        <SourceLine status={first?.status ?? "connecting"} source={first?.source ?? null} url={first?.source_url} asOf={first?.fetched_at ?? null} extra={<span>· failover: Yahoo Finance → CNBC → Moneycontrol → NSE → last good (stale)</span>} />
      </div>
    </div>
  );
}
