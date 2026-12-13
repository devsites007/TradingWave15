"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { RotateCcw, Send, Wallet } from "lucide-react";
import { cn, dt, inr, num } from "@/lib/format";
import { fmtPrice, mget, useMarketSubscription, useQuotes, type CatalogItem, type QuoteItem } from "@/lib/market";
import { charges, type ChargesModel } from "@/lib/engine";
import { sessionStatus } from "@/lib/sessions";
import { Badge, Card, Field, Stat } from "@/components/ui";
import { StatusBadge } from "@/components/market/Status";

const KEY = "tw.paperlab.v1";
const START = 1000000;
interface Pos { id: string; qty: number; avg: number; avgInr?: number }   // avg in the instrument's currency; avgInr = average cost per unit in ₹ at the fill-time FX rate

/** FX quotes needed to value each quote currency in rupees (all real, from the same delayed feed). */
const FX_IDS = ["USDINR", "EURINR", "GBPINR", "USDJPY", "USDCHF", "USDCAD"];
function inrPerUnit(cur: string | undefined, fx: Map<string, QuoteItem | undefined>): number | null {
  const p = (k: string) => { const v = fx.get(k)?.price; return v !== null && v !== undefined && v > 0 ? v : null; };
  const usd = p("USDINR");
  switch (cur) {
    case undefined: case "INR": return 1;
    case "USD": return usd;
    case "EUR": return p("EURINR");
    case "GBP": return p("GBPINR");
    case "JPY": { const j = p("USDJPY"); return usd && j ? usd / j : null; }
    case "CHF": { const c = p("USDCHF"); return usd && c ? usd / c : null; }
    case "CAD": { const c = p("USDCAD"); return usd && c ? usd / c : null; }
    default: return null;   // no free live cross for this currency
  }
}
interface Ord { n: number; t: number; id: string; side: "buy" | "sell"; qty: number; type: "market" | "limit"; limit: number | null; status: "filled" | "open" | "rejected" | "cancelled"; price: number | null; charges: number; note: string; source: string | null; quoteAsOf: number | null; fx?: number | null }
interface Acct { cash: number; positions: Pos[]; orders: Ord[]; realised: number; created: number }
const fresh = (): Acct => ({ cash: START, positions: [], orders: [], realised: 0, created: Date.now() });
function load(): Acct { try { const a = JSON.parse(localStorage.getItem(KEY) || "null"); return a?.positions ? a : fresh(); } catch { return fresh(); } }

/** Paper trading in the browser: virtual money, fills at REAL delayed prices, only while the instrument's market is open. */
export function PaperLab() {
  const [acct, setAcct] = useState<Acct | null>(null);
  const [cat, setCat] = useState<CatalogItem[]>([]);
  const [id, setId] = useState("NSE:RELIANCE");
  const [side, setSide] = useState<"buy" | "sell">("buy");
  const [qty, setQty] = useState(10);
  const [type, setType] = useState<"market" | "limit">("market");
  const [limit, setLimit] = useState<number>(0);
  const [model, setModel] = useState<ChargesModel>("india_equity_delivery");
  const [msg, setMsg] = useState<string | null>(null);
  useEffect(() => { setAcct(load()); mget<{ instruments: CatalogItem[] }>("/market/catalog").then((c) => setCat(c.instruments.filter((i) => i.feed))).catch(() => {}); }, []);
  const save = useCallback((a: Acct) => { setAcct(a); try { localStorage.setItem(KEY, JSON.stringify(a)); } catch { /* ignore */ } }, []);
  const ids = useMemo(() => [...new Set([id, ...FX_IDS, ...(acct?.positions.map((p) => p.id) ?? []), ...(acct?.orders.filter((o) => o.status === "open").map((o) => o.id) ?? [])])], [id, acct]);
  useMarketSubscription(ids);
  const qs = useQuotes(ids);
  const qmap = useMemo(() => new Map(ids.map((x, i) => [x, qs[i]])), [ids, qs]);
  const q = qmap.get(id);
  const inst = cat.find((c) => c.id === id);
  const curOf = useCallback((x: string) => cat.find((c) => c.id === x)?.currency, [cat]);
  const fxOf = useCallback((x: string) => inrPerUnit(curOf(x), qmap), [curOf, qmap]);

  const exec = useCallback((a: Acct, o: Ord, quote: QuoteItem, px: number, fx: number): Acct => {
    // cash, P&L and charges are booked in ₹: native price × live FX rate at fill time
    const pxi = px * fx;
    const ch = (quote.exchange === "NSE" || quote.exchange === "BSE") ? charges(model, o.side, o.qty, px) : 0;
    const pos = a.positions.find((p) => p.id === o.id);
    let realised = a.realised, cash = a.cash;
    let positions = a.positions.filter((p) => p.id !== o.id);
    const signed = o.side === "buy" ? o.qty : -o.qty;
    const cur = pos?.qty ?? 0, nq = cur + signed;
    if (cur !== 0 && Math.sign(cur) !== Math.sign(signed)) {
      const closed = Math.min(Math.abs(cur), Math.abs(signed));
      realised += (pxi - (pos!.avgInr ?? pos!.avg)) * closed * Math.sign(cur);
    }
    cash += -signed * pxi - ch;
    const grow = Math.sign(nq) === Math.sign(cur) && Math.abs(nq) > Math.abs(cur);
    const avg = nq === 0 ? 0 : grow ? ((pos?.avg ?? 0) * Math.abs(cur) + px * Math.abs(signed)) / Math.abs(nq) : Math.sign(nq) !== Math.sign(cur) ? px : pos!.avg;
    const avgInr = nq === 0 ? 0 : grow ? (((pos?.avgInr ?? pos?.avg) ?? 0) * Math.abs(cur) + pxi * Math.abs(signed)) / Math.abs(nq) : Math.sign(nq) !== Math.sign(cur) ? pxi : (pos!.avgInr ?? pos!.avg);
    if (nq !== 0) positions = [...positions, { id: o.id, qty: nq, avg, avgInr }];
    return { ...a, cash, realised: realised - ch, positions, orders: a.orders.map((x) => (x.n === o.n ? { ...x, status: "filled", price: px, fx, charges: ch, source: quote.source, quoteAsOf: quote.as_of } : x)) };
  }, [model]);

  // open limit orders: fill when a fresh quote crosses the limit during the session
  useEffect(() => {
    if (!acct) return;
    let a = acct, changed = false;
    for (const o of acct.orders.filter((x) => x.status === "open")) {
      const qq = qmap.get(o.id);
      if (!qq || qq.price === null || qq.status === "stale" || sessionStatus(qq.exchange).state !== "open" || (qq.as_of ?? 0) * 1000 < o.t) continue;
      if ((o.side === "buy" && qq.price <= (o.limit ?? 0)) || (o.side === "sell" && qq.price >= (o.limit ?? Infinity))) { const f = fxOf(o.id); if (f) { a = exec(a, o, qq, o.limit!, f); changed = true; } }
    }
    if (changed) save(a);
  }, [qmap, acct, exec, save, fxOf]);

  if (!acct) return null;
  // value of a position in ₹ at the latest price and FX rate (falls back to cost when either is missing)
  const ltpInr = (p: Pos) => { const x = qmap.get(p.id), f = fxOf(p.id); return x?.price !== null && x?.price !== undefined && f ? x.price * f : null; };
  const mtm = acct.positions.reduce((s, p) => s + p.qty * (ltpInr(p) ?? p.avgInr ?? p.avg), 0);
  const equity = acct.cash + mtm;
  const unreal = acct.positions.reduce((s, p) => { const v = ltpInr(p); return s + (v !== null ? (v - (p.avgInr ?? p.avg)) * p.qty : 0); }, 0);
  const open = q ? sessionStatus(q.exchange).state === "open" : false;

  const place = () => {
    setMsg(null);
    if (!q || q.price === null) { setMsg("No price is available for this instrument right now."); return; }
    if (qty < 1) { setMsg("Quantity must be at least 1."); return; }
    const n = (acct.orders[0]?.n ?? 0) + 1;
    const o: Ord = { n, t: Date.now(), id, side, qty, type, limit: type === "limit" ? limit : null, status: "open", price: null, charges: 0, note: "", source: null, quoteAsOf: null };
    const pos = acct.positions.find((p) => p.id === id);
    if (side === "sell" && model === "india_equity_delivery" && (pos?.qty ?? 0) < qty) { save({ ...acct, orders: [{ ...o, status: "rejected", note: "No short selling in delivery: you can only sell shares you hold." }, ...acct.orders] }); return; }
    const fx = fxOf(id);
    if (!fx) { setMsg(`No live ${inst?.currency ?? ""}→INR rate is available to value this instrument in rupees, so it cannot be paper-traded right now.`); return; }
    if (side === "buy" && q.price * fx * qty > acct.cash) { save({ ...acct, orders: [{ ...o, status: "rejected", note: "Insufficient virtual cash." }, ...acct.orders] }); return; }
    if (type === "limit") { save({ ...acct, orders: [{ ...o, note: "Waiting for the delayed price to cross the limit during market hours." }, ...acct.orders] }); setMsg("Limit order placed."); return; }
    if (!open) { save({ ...acct, orders: [{ ...o, status: "rejected", note: `Market closed (${sessionStatus(q.exchange).name}). Market orders fill only during the session.` }, ...acct.orders] }); return; }
    if (q.status === "stale") { save({ ...acct, orders: [{ ...o, status: "rejected", note: "Latest price is stale; order not filled." }, ...acct.orders] }); return; }
    const px = q.price * (1 + (side === "buy" ? 1 : -1) * 0.0005);
    save(exec({ ...acct, orders: [o, ...acct.orders] }, o, q, px, fx));
    setMsg(`Filled ${side} ${qty} ${q.short} at ${fmtPrice(px, q.decimals)}${inst?.currency && inst.currency !== "INR" ? ` ${inst.currency} (= ${inr(px * fx)} at ${fx.toFixed(fx < 10 ? 4 : 2)} ₹/${inst.currency})` : ""} (delayed price + 5 bps slippage).`);
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted">
        <Badge tone="accent">Virtual money</Badge><Badge tone="up">Real delayed prices</Badge><span>Saved in this browser only · no order ever reaches a broker</span>
        <button className="btn-ghost ml-auto h-8 px-3 text-xs" onClick={() => { if (confirm("Reset the paper account to ₹10,00,000?")) save(fresh()); }}><RotateCcw size={13} /> Reset</button>
      </div>
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <Stat label="Equity" value={inr(equity)} tone={equity >= START ? "up" : "down"} sub={`${num(((equity / START) - 1) * 100)}% since start`} />
        <Stat label="Cash" value={inr(acct.cash)} />
        <Stat label="Unrealised P&L" value={inr(unreal)} tone={unreal >= 0 ? "up" : "down"} />
        <Stat label="Realised P&L (net of charges)" value={inr(acct.realised)} tone={acct.realised >= 0 ? "up" : "down"} />
      </div>
      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <Card title={<span className="inline-flex items-center gap-2"><Wallet size={15} className="text-accent" /> Order ticket</span>}>
          <div className="space-y-3.5">
            <Field label="Instrument" htmlFor="pl-i">
              <select id="pl-i" className="input" value={id} onChange={(e) => setId(e.target.value)}>
                {!cat.length && <option value={id}>{id}</option>}
                {cat.map((c) => <option key={c.id} value={c.id}>{c.short} — {c.name}</option>)}
              </select>
            </Field>
            <div className="flex items-center justify-between rounded-lg border border-line/70 bg-bg/40 px-3 py-2 text-sm">
              <span className="num font-medium">{q?.price !== undefined && q?.price !== null ? fmtPrice(q.price, q.decimals) : "—"} <span className="text-xs text-subtle">{inst?.currency}</span></span>
              {q && <StatusBadge status={q.status} />}
            </div>
            {inst?.currency && inst.currency !== "INR" && <p className="-mt-2 text-[11px] text-subtle">{fxOf(id) ? `Booked in ₹ at the live ${inst.currency}/INR rate ${fxOf(id)!.toFixed(fxOf(id)! < 10 ? 4 : 2)}` : `No live ${inst.currency}/INR rate: this instrument cannot be valued in ₹ right now`}</p>}
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Side">
              {(["buy", "sell"] as const).map((s) => <button key={s} role="radio" aria-checked={side === s} onClick={() => setSide(s)} className={cn("h-10 rounded-lg border text-sm font-semibold capitalize", side === s ? (s === "buy" ? "border-up/60 bg-up/15 text-up" : "border-down/60 bg-down/15 text-down") : "border-line text-muted")}>{s}</button>)}
            </div>
            <div className="grid grid-cols-2 gap-2">
              <Field label="Quantity" htmlFor="pl-q"><input id="pl-q" type="number" min={1} className="input num" value={qty} onChange={(e) => setQty(Math.max(1, Math.floor(Number(e.target.value))))} /></Field>
              <Field label="Type" htmlFor="pl-t"><select id="pl-t" className="input" value={type} onChange={(e) => { setType(e.target.value as "market" | "limit"); if (q?.price) setLimit(q.price); }}><option value="market">Market</option><option value="limit">Limit</option></select></Field>
            </div>
            {type === "limit" && <Field label="Limit price" htmlFor="pl-l"><input id="pl-l" type="number" step="0.05" className="input num" value={limit} onChange={(e) => setLimit(Number(e.target.value))} /></Field>}
            <Field label="Charges" htmlFor="pl-c"><select id="pl-c" className="input" value={model} onChange={(e) => setModel(e.target.value as ChargesModel)}><option value="india_equity_delivery">Delivery (CNC)</option><option value="india_equity_intraday">Intraday (MIS)</option></select></Field>
            <button onClick={place} className="btn-primary h-11 w-full"><Send size={15} /> Place paper order</button>
            {msg && <p role="status" className="text-xs text-muted">{msg}</p>}
            <p className="text-[11px] leading-relaxed text-subtle">Fills use the latest delayed quote (~15 min behind the exchange) plus 5 bps slippage and Indian reference charges, only while the instrument&apos;s market is open. Practice only — not investment advice.</p>
          </div>
        </Card>
        <div className="min-w-0 space-y-5">
          <Card title={`Positions (${acct.positions.length})`}>
            {acct.positions.length ? (
              <div className="overflow-x-auto"><table className="table-tw">
                <thead><tr><th>Instrument</th><th className="text-right">Qty</th><th className="text-right">Avg</th><th className="text-right">LTP</th><th className="text-right">P&amp;L</th><th></th></tr></thead>
                <tbody>{acct.positions.map((p) => { const x = qmap.get(p.id); const v = ltpInr(p); const pnl = v !== null ? (v - (p.avgInr ?? p.avg)) * p.qty : null; return (
                  <tr key={p.id}><td className="font-medium">{x?.short ?? p.id}</td><td className="num text-right">{p.qty}</td><td className="num text-right">{num(p.avg)}</td><td className="num text-right">{fmtPrice(x?.price, x?.decimals)}</td>
                    <td className={cn("num text-right", (pnl ?? 0) >= 0 ? "text-up" : "text-down")}>{pnl === null ? "—" : inr(pnl)}</td><td>{x && <StatusBadge status={x.status} compact />}</td></tr>
                ); })}</tbody>
              </table></div>
            ) : <p className="text-sm text-muted">No open positions. Place an order to start practising.</p>}
          </Card>
          <Card title={`Orders (${acct.orders.length})`}>
            {acct.orders.length ? (
              <div className="max-h-[360px] overflow-auto"><table className="table-tw">
                <thead><tr><th>Time</th><th>Instrument</th><th>Side</th><th className="text-right">Qty</th><th className="text-right">Price</th><th>Status</th><th className="hidden md:table-cell">Note</th><th></th></tr></thead>
                <tbody>{acct.orders.map((o) => (
                  <tr key={o.n}><td className="text-xs">{dt(o.t)}</td><td className="text-xs font-medium">{o.id.replace("NSE:", "")}</td><td><Badge tone={o.side === "buy" ? "up" : "down"}>{o.side}</Badge></td><td className="num text-right">{o.qty}</td>
                    <td className="num text-right">{o.price !== null ? num(o.price) : o.limit !== null ? `≤ ${num(o.limit)}` : "—"}</td><td className="text-xs capitalize">{o.status}</td>
                    <td className="hidden max-w-[18rem] truncate text-[11px] text-subtle md:table-cell" title={o.note || (o.source ? `Price source: ${o.source}` : "")}>{o.note || (o.source ? `${o.source} · charges ₹${num(o.charges)}` : "")}</td>
                    <td>{o.status === "open" && <button className="text-xs text-accent hover:underline" onClick={() => save({ ...acct, orders: acct.orders.map((x) => (x.n === o.n ? { ...x, status: "cancelled" } : x)) })}>Cancel</button>}</td></tr>
                ))}</tbody>
              </table></div>
            ) : <p className="text-sm text-muted">No orders yet.</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
