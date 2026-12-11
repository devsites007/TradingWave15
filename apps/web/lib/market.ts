"use client";
/* Market data client (v15). No backend required:
   - quotes, bars, movers, news and calendar come from JSON snapshots that the "Market data" GitHub Actions workflow
     publishes to the repository's `data` branch (raw.githubusercontent.com -> jsDelivr failover), fetched server-side
     from Yahoo Finance -> CNBC -> Moneycontrol -> Stooq -> NSE, with the last good value kept and marked STALE;
   - crypto streams live in the browser (Coinbase WebSocket -> Kraken WebSocket -> REST fallbacks);
   - FX falls back to Frankfurter (ECB) -> open.er-api.com when the snapshot is unreachable;
   - the TradingWave API on Render is only an optional extra source, used when the static sources fail.
   Quotes live in a tiny external store keyed by instrument id, so a tick re-renders only the rows that show it. */
import { useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import { API_URL } from "./api";
import { dataGet, fileId, noteHealth } from "./data-source";
import { allSessions, sessionStatus, type SessionRow as SessRow } from "./sessions";
import { computeSpecs } from "./indicators";
import { CRYPTO, coinbaseCandles, onCryptoTick, type CryptoTick } from "./live-crypto";

export type FeedStatus = "live" | "delayed" | "daily_reference" | "stale" | "market_closed" | "awaiting_feed" | "offline" | "connecting";

export interface MarketInfo { state: string; next_change: number | null; tz: string; hours: string; holiday: string | null; holidays_verified: boolean; mode?: string }
export interface QuoteItem {
  id: string; name: string; short: string; group: string; kind: string; currency: string; decimals: number; exchange: string;
  price: number | null; change: number | null; change_pct: number | null; prev_close: number | null;
  open: number | null; high: number | null; low: number | null; volume: number | null;
  as_of: number | null; fetched_at: number | null; status: FeedStatus; source: string | null; source_url: string | null;
  change_basis: string | null; note: string | null; market: MarketInfo; age_seconds: number | null;
  /* every price names its provider, exchange, last update, status and instrument */
  provider: string | null; venue: string | null; exchange_name: string; instrument_id: string; last_update: number | null;
  industry?: string | null; attempts?: string[];
}
export interface BarRow { t: number; o: number; h: number; l: number; c: number; v: number }
export interface BarsResponse {
  id: string; tf: string; status: FeedStatus; source: string | null; source_url: string | null; as_of: number | null; provider: string | null; venue: string | null;
  bars: BarRow[]; note: string | null; indicators: Record<string, Record<string, (number | null)[]>>; name: string; short: string; decimals: number;
  market: MarketInfo & { name: string; local_time: string };
}
export interface MoverRow { id: string; symbol: string; name: string; price: number | null; change: number | null; change_pct: number | null; volume: number | null; market_cap: number | null; decimals: number; status: FeedStatus; as_of: number | null }
export interface MoversResponse { market: string; kind: string; status: FeedStatus; rows: MoverRow[]; universe: string; source: string | null; as_of: number | null; note: string | null; change_basis?: string | null; market_state: { state: string; name: string } }
export interface NewsItem { id: string; title: string; url: string; source: string; published_at: number; category: string; region: string; tags: string[]; summary: string | null; image: string | null; provider: string; publisher_feed?: string }
export interface NewsResponse { status: "ok" | "offline" | "stale"; items: NewsItem[]; feeds: { id: string; publisher: string; ok: boolean; items?: number; terms: string; error?: string | null }[]; licensed_feed: boolean; as_of: number; note: string | null }
export interface CalendarEvent { id: string; title: string; country: string; currency?: string; time: number; importance: "low" | "medium" | "high"; actual: string | null; forecast: string | null; previous: string | null; unit: string | null; provider: string }
export interface CalendarResponse { status: FeedStatus; events: CalendarEvent[]; source: string | null; source_url?: string | null; as_of: number | null; note: string | null }
export type SessionRow = SessRow;
export interface CatalogItem { id: string; name: string; short: string; group: string; kind: string; exchange: string; exchange_name: string; currency: string; decimals: number; feed: boolean; sources: string[]; providers: string[]; status: FeedStatus; venues: string[]; timeframes: string[]; industry?: string | null }
/** A live 1-minute candle built by the gateway from one exchange's trades. */
export interface LiveBar extends BarRow { id: string; tf: "1m"; provider: string; venue: string }

/* ------------------------------------------------------------------ connection state */
export type Conn = "connecting" | "online" | "waking" | "offline";
let conn: Conn = "connecting";
const connListeners = new Set<() => void>();
function setConn(c: Conn) { if (c !== conn) { conn = c; connListeners.forEach((l) => l()); } }
export function useConnection(): Conn {
  return useSyncExternalStore((l) => { connListeners.add(l); return () => { connListeners.delete(l); }; }, () => conn, () => "connecting");
}

export class MarketApiError extends Error {}

/* ------------------------------------------------------------------ raw snapshot shapes (data branch) */
interface RawQuote {
  id: string; name: string; short: string; group: string; kind: string; currency: string; decimals: number; exchange: string; exchange_name: string;
  industry?: string | null; price: number | null; change: number | null; change_pct: number | null; prev_close: number | null; open: number | null;
  high: number | null; low: number | null; volume: number | null; as_of: number | null; fetched_at: number | null; status: string;
  provider: string | null; source: string | null; source_url: string | null; change_basis: string | null; attempts?: string[];
}
export interface Snapshot { schema: number; generated_at: number; counts: Record<string, number>; run?: { id: string | null; url: string | null }; quotes: Record<string, RawQuote> }
interface RawCatalog { instruments: { id: string; name: string; short: string; group: string; kind: string; session: string; exchange_name: string; currency: string; decimals: number; industry?: string | null; sources: string[]; charted: boolean }[] }
interface RawBars { id: string; tf: string; name: string; short: string; decimals: number; provider: string; source: string; source_url: string | null; fetched_at: number; as_of: number | null; stale: boolean; derived_from: string | null; session: string; bars: BarRow[] }

const SRC_LABEL: Record<string, string> = { yahoo: "Yahoo Finance", cnbc: "CNBC", mc: "Moneycontrol", mc_stock: "Moneycontrol", stooq: "Stooq", nse: "NSE", coinbase: "Coinbase Exchange", kraken: "Kraken" };
const CHART_TF = ["5m", "15m", "30m", "1h", "4h", "1d", "1w"];
const CRYPTO_TF = ["1m", "3m", "5m", "15m", "30m", "1h", "4h", "1d", "1w"];
const STOCK_TF = ["5m", "15m", "1d"];
const nowS = () => Date.now() / 1000;

function marketInfo(sess: string): MarketInfo {
  const s = sessionStatus(sess in SESSION_IDS ? sess : "NSE");
  return { state: s.state, next_change: s.next_change, tz: s.tz, hours: s.hours, holiday: s.holiday, holidays_verified: s.holidays_verified, mode: s.mode };
}
const SESSION_IDS: Record<string, true> = Object.fromEntries(allSessions().map((s) => [s.id, true]));

/** Honest status: LIVE only for a websocket stream; otherwise DELAYED, MARKET CLOSED or STALE by session and age. */
function statusOf(kind: string, sess: string, price: number | null, ref: number | null, pipelineStale: boolean): FeedStatus {
  if (price === null) return "offline";
  if (pipelineStale) return "stale";
  if (kind === "crypto") return "delayed";
  const st = marketInfo(sess).state;
  if (st !== "open") return "market_closed";
  if (ref && nowS() - ref > 45 * 60) return "stale";
  return "delayed";
}

function toQuote(r: RawQuote): QuoteItem {
  const ref = r.as_of ?? r.fetched_at;
  const status = statusOf(r.kind, r.exchange, r.price, ref, r.status === "stale");
  return {
    id: r.id, name: r.name, short: r.short, group: r.group, kind: r.kind, currency: r.currency, decimals: r.decimals, exchange: r.exchange,
    price: r.price, change: r.change, change_pct: r.change_pct, prev_close: r.prev_close, open: r.open, high: r.high, low: r.low, volume: r.volume,
    as_of: r.as_of, fetched_at: r.fetched_at, status, source: r.source, source_url: r.source_url, change_basis: r.change_basis,
    note: status === "stale" ? "Every source in the chain failed on the last run: showing the last good value." : null,
    market: marketInfo(r.exchange), age_seconds: ref ? Math.round(nowS() - ref) : null, provider: r.provider, venue: null,
    exchange_name: r.exchange_name, instrument_id: r.id, last_update: r.as_of ?? r.fetched_at, industry: r.industry ?? null, attempts: r.attempts,
  };
}

/* ------------------------------------------------------------------ optional extra source: TradingWave API (Render) */
async function apiGet<T>(path: string, timeoutMs = 20000): Promise<T> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const r = await fetch(`${API_URL}${path}`, { signal: ctl.signal, headers: { Accept: "application/json" } });
    if (!r.ok) throw new MarketApiError(`HTTP ${r.status}`);
    const d = (await r.json()) as T;
    noteHealth("api:render", "TradingWave API (Render, optional)", true, Math.round(performance.now() - t0));
    return d;
  } catch (e) {
    noteHealth("api:render", "TradingWave API (Render, optional)", false, null, e instanceof Error ? e.message : String(e));
    throw e instanceof MarketApiError ? e : new MarketApiError("unreachable");
  } finally { clearTimeout(t); }
}

/* ------------------------------------------------------------------ FX fallback (browser, keyless) */
const FX_IDS: Record<string, [string, string]> = { USDINR: ["USD", "INR"], EURUSD: ["EUR", "USD"], GBPUSD: ["GBP", "USD"], USDJPY: ["USD", "JPY"], AUDUSD: ["AUD", "USD"], USDCHF: ["USD", "CHF"], USDCAD: ["USD", "CAD"], EURINR: ["EUR", "INR"], GBPINR: ["GBP", "INR"] };
async function fxFallback(): Promise<QuoteItem[]> {
  let rates: Record<string, number> | null = null, prov = "", url = "", asOf = nowS();
  try {
    const d = await (await fetch("https://api.frankfurter.dev/v1/latest?base=USD")).json();
    rates = { ...d.rates, USD: 1 }; prov = "Frankfurter (ECB reference)"; url = "https://frankfurter.dev"; asOf = Date.parse(d.date + "T14:00:00Z") / 1000;
    noteHealth("fx:frankfurter", "Frankfurter (ECB)", true, null);
  } catch (e) {
    noteHealth("fx:frankfurter", "Frankfurter (ECB)", false, null, String(e));
    try {
      const d = await (await fetch("https://open.er-api.com/v6/latest/USD")).json();
      rates = { ...d.rates, USD: 1 }; prov = "ExchangeRate-API (open.er-api.com)"; url = "https://www.exchangerate-api.com"; asOf = d.time_last_update_unix;
      noteHealth("fx:er-api", "open.er-api.com", true, null);
    } catch (e2) { noteHealth("fx:er-api", "open.er-api.com", false, null, String(e2)); }
  }
  if (!rates) return [];
  return Object.entries(FX_IDS).filter(([, [b, q]]) => rates![b] && rates![q]).map(([id, [b, q]]) => {
    const price = rates![q] / rates![b];
    return { id, name: `${b}/${q}`, short: `${b}/${q}`, group: "fx", kind: "fx", currency: q, decimals: q === "JPY" || q === "INR" ? 3 : 5, exchange: "FX", price, change: null, change_pct: null,
      prev_close: null, open: null, high: null, low: null, volume: null, as_of: asOf, fetched_at: nowS(), status: "daily_reference" as FeedStatus, source: prov, source_url: url,
      change_basis: null, note: "Daily reference rate (fallback while the delayed snapshot is unreachable)", market: marketInfo("FX"), age_seconds: Math.round(nowS() - asOf),
      provider: prov, venue: null, exchange_name: "Reference rate", instrument_id: id, last_update: asOf };
  });
}

/* ------------------------------------------------------------------ snapshot */
let snapAt = 0;
export async function loadSnapshot(force = false): Promise<Snapshot> {
  try {
    const s = await dataGet<Snapshot>("snapshot.json", force ? 0 : 55000);
    setConn("online");
    snapAt = s.generated_at;
    return s;
  } catch (e) { setConn("offline"); throw e; }
}
export const snapshotTime = () => snapAt;

async function quotesFor(ids: string[]): Promise<QuoteItem[]> {
  try {
    const s = await loadSnapshot();
    const out = ids.map((id) => s.quotes[id.split("@")[0]]).filter(Boolean).map(toQuote);
    // pinned-venue ids (BTCUSD@COINBASE) mirror their base quote
    ids.filter((id) => id.includes("@")).forEach((id) => { const q = s.quotes[id.split("@")[0]]; if (q) out.push({ ...toQuote(q), id }); });
    return out;
  } catch {
    const out: QuoteItem[] = [];
    if (ids.some((i) => FX_IDS[i])) out.push(...(await fxFallback()).filter((q) => ids.includes(q.id)));
    try { const r = await apiGet<{ items: QuoteItem[] }>(`/market/snapshot?ids=${encodeURIComponent(ids.filter((i) => !FX_IDS[i]).join(","))}`); out.push(...r.items.filter((q) => q.price !== null)); } catch { /* optional */ }
    return out;
  }
}

/* ------------------------------------------------------------------ local "API" (same paths the components already use) */
function qs(path: string) { const [p, q] = path.split("?"); return { p, q: new URLSearchParams(q ?? "") }; }

async function catalog(): Promise<{ instruments: CatalogItem[] }> {
  const [c, s] = await Promise.all([dataGet<RawCatalog>("catalog.json", 30 * 60000), loadSnapshot().catch(() => null)]);
  return {
    instruments: c.instruments.map((i) => {
      const q = s?.quotes[i.id];
      const status: FeedStatus = q ? toQuote(q).status : "offline";
      return { id: i.id, name: i.name, short: i.short, group: i.group === "india_stock" ? "stocks" : i.group, kind: i.kind, exchange: i.session, exchange_name: i.exchange_name,
        currency: i.currency, decimals: i.decimals, feed: !!q && q.price !== null, sources: i.sources.map((x) => SRC_LABEL[x] ?? x).filter((v, k, a) => a.indexOf(v) === k),
        providers: i.sources, status: i.kind === "crypto" && status === "delayed" ? "live" : status, venues: [],
        timeframes: i.kind === "crypto" ? CRYPTO_TF : i.charted ? CHART_TF : STOCK_TF, industry: i.industry ?? null };
    }),
  };
}

function agg(bars: BarRow[], sec: number, off = 0): BarRow[] {
  const out: BarRow[] = [];
  for (const b of bars) {
    const k = Math.floor((b.t + off) / sec) * sec - off;
    const o = out[out.length - 1];
    if (o && o.t === k) { o.h = Math.max(o.h, b.h); o.l = Math.min(o.l, b.l); o.c = b.c; o.v += b.v; }
    else out.push({ ...b, t: k });
  }
  return out;
}

async function bars(q: URLSearchParams): Promise<BarsResponse> {
  const id = (q.get("id") ?? "").split("@")[0], tf = q.get("tf") ?? "1d", limit = Math.min(1500, +(q.get("limit") ?? 300) || 300);
  const specs = (q.get("indicators") ?? "").split(",").filter(Boolean);
  let rows: BarRow[] = [], provider = "", source = "", url: string | null = null, asOf: number | null = null, status: FeedStatus = "delayed", note: string | null = null;
  let name = id, short = id, decimals = 2, sess = "NSE";
  if (CRYPTO[id]) {
    sess = "CRYPTO";
    const G: Record<string, [number, number]> = { "1m": [60, 0], "3m": [60, 180], "5m": [300, 0], "15m": [900, 0], "30m": [900, 1800], "1h": [3600, 0], "4h": [3600, 14400], "1d": [86400, 0], "1w": [86400, 604800] };
    const [g, a] = G[tf] ?? [3600, 0];
    try {
      rows = await coinbaseCandles(id, g);
      if (a) rows = agg(rows, a, a === 604800 ? 3 * 86400 : 0);
      provider = "coinbase"; source = "Coinbase Exchange"; url = "https://exchange.coinbase.com"; status = "live"; asOf = nowS();
      note = a ? `${tf} candles built from Coinbase ${g / 60}-minute candles.` : null;
    } catch {
      const f = await dataGet<RawBars>(`bars/${fileId(id)}_${CHART_TF.includes(tf) ? tf : "5m"}.json`, 60000);
      rows = f.bars; provider = f.provider; source = f.source; url = f.source_url; asOf = f.fetched_at; status = "delayed";
      note = "Coinbase REST unreachable from this browser: showing the pipeline's latest snapshot.";
    }
    const s = (await loadSnapshot().catch(() => null))?.quotes[id];
    name = s?.name ?? id; short = s?.short ?? id; decimals = s?.decimals ?? 2;
  } else {
    const f = await dataGet<RawBars>(`bars/${fileId(id)}_${tf}.json`, 60000);
    rows = f.bars; provider = f.provider; source = f.source; url = f.source_url; asOf = f.fetched_at; name = f.name; short = f.short; decimals = f.decimals; sess = f.session;
    status = statusOf("x", sess, rows.length ? rows[rows.length - 1].c : null, f.fetched_at, f.stale);
    if (status === "stale" && !f.stale) status = "delayed";   // bars refresh on their own cadence; staleness of the quote is shown separately
    note = f.stale ? "Every source failed on the last refresh: showing the last good candles." : f.derived_from ? `${tf} candles aggregated from the source's ${f.derived_from} bars.` : null;
  }
  rows = rows.slice(-limit);
  const mi = marketInfo(sess);
  return { id: q.get("id") ?? id, tf, status, source, source_url: url, as_of: asOf, provider, venue: null, bars: rows, note,
    indicators: computeSpecs(rows, specs, mi.tz === "UTC" ? "UTC" : mi.tz), name, short, decimals,
    market: { ...mi, name: sessionStatus(sess).name, local_time: sessionStatus(sess).local_time } };
}

async function movers(q: URLSearchParams): Promise<MoversResponse> {
  const market = q.get("market") ?? "nse", kind = q.get("kind") ?? "gainers", limit = +(q.get("limit") ?? 10) || 10;
  const s = await loadSnapshot();
  const all = Object.values(s.quotes).map(toQuote).filter((x) => (market === "crypto" ? x.kind === "crypto" : x.group === "india_stock") && x.price !== null);
  const live = market === "crypto" ? all.map((x) => quotes.get(x.id) ?? x) : all;
  const key: Record<string, (x: QuoteItem) => number> = {
    gainers: (x) => -(x.change_pct ?? -1e9), losers: (x) => x.change_pct ?? 1e9, active: (x) => -((x.price ?? 0) * (x.volume ?? 0)),
    volume: (x) => -(x.volume ?? 0), volatile: (x) => -(x.prev_close && x.high !== null && x.low !== null ? (x.high - x.low) / x.prev_close : 0),
  };
  let rows = [...live].sort((a, b) => (key[kind] ?? key.gainers)(a) - (key[kind] ?? key.gainers)(b));
  if (kind === "gainers") rows = rows.filter((x) => (x.change_pct ?? 0) > 0);
  if (kind === "losers") rows = rows.filter((x) => (x.change_pct ?? 0) < 0);
  const provs = [...new Set(all.map((x) => x.source).filter(Boolean))] as string[];
  const st = all[0]?.status ?? "offline";
  return {
    market, kind, status: st, rows: rows.slice(0, limit).map((x) => ({ id: x.id, symbol: x.short, name: x.name, price: x.price, change: x.change, change_pct: x.change_pct, volume: x.volume, market_cap: null, decimals: x.decimals, status: x.status, as_of: x.as_of })),
    universe: market === "crypto" ? "BTC, ETH, SOL and XRP spot (USD)" : `NIFTY 50 constituents (${all.length} of 50 priced)`, source: provs.join(", ") || null,
    as_of: Math.max(0, ...all.map((x) => x.as_of ?? 0)) || null, note: rows.length ? null : kind === "gainers" ? "No constituent is up on the day." : kind === "losers" ? "No constituent is down on the day." : null,
    change_basis: market === "crypto" ? "over 24 hours" : "vs previous close", market_state: { state: marketInfo(market === "crypto" ? "CRYPTO" : "NSE").state, name: market === "crypto" ? "Crypto" : "NSE" },
  };
}

async function news(q: URLSearchParams): Promise<NewsResponse> {
  const d = await dataGet<{ status: string; fetched_at: number; items: NewsItem[]; feeds: NewsResponse["feeds"]; note: string }>("news.json", 5 * 60000);
  const tags = (q.get("tags") ?? "").split(",").filter(Boolean);
  const items = d.items.filter((n) => !tags.length || tags.some((t) => n.tags.includes(t) || (t === "central-banks" && /\b(rbi|fed|ecb|central bank|repo rate)/i.test(n.title))));
  return { status: d.status === "offline" ? "offline" : d.status === "stale" ? "stale" : "ok", items: items.slice(0, +(q.get("limit") ?? 100) || 100), feeds: d.feeds, licensed_feed: false, as_of: d.fetched_at, note: d.note };
}

async function calendar(q: URLSearchParams): Promise<CalendarResponse> {
  const d = await dataGet<{ status: string; events: CalendarEvent[]; fetched_at: number; source: string | null; source_url?: string; note?: string; stale?: boolean }>("calendar.json", 10 * 60000);
  const cs = (q.get("countries") ?? "").split(",").filter(Boolean), imp = q.get("importance") ?? "";
  const events = d.events.filter((e) => (!cs.length || cs.includes(e.country)) && (!imp || e.importance === imp));
  return { status: d.stale || d.status === "stale" ? "stale" : d.status === "offline" ? "offline" : "delayed", events, source: d.source, source_url: d.source_url ?? null, as_of: d.fetched_at, note: d.note ?? null };
}

/** GET a market path. Served from the static data branch (and live browser sources); the API is only a fallback. */
export async function mget<T>(path: string, _timeoutMs = 45000): Promise<T> {
  void _timeoutMs;
  const { p, q } = qs(path);
  try {
    let r: unknown;
    if (p === "/market/catalog") r = await catalog();
    else if (p === "/market/snapshot") r = { items: await quotesFor((q.get("ids") ?? "").split(",").filter(Boolean)) };
    else if (p === "/market/bars") r = await bars(q);
    else if (p === "/market/movers") r = await movers(q);
    else if (p === "/market/sessions") r = { server_time: nowS(), exchanges: allSessions() };
    else if (p === "/news") r = await news(q);
    else if (p === "/calendar") r = await calendar(q);
    else if (p === "/status") r = await dataGet("status.json", 30000);
    else return await apiGet<T>(path);
    return r as T;
  } catch (e) {
    if (p === "/market/sessions") throw e;
    try { return await apiGet<T>(path); } catch { throw e instanceof Error ? new MarketApiError(e.message) : new MarketApiError("unavailable"); }
  }
}

/* ------------------------------------------------------------------ quote store */
const quotes = new Map<string, QuoteItem>();
const idListeners = new Map<string, Set<() => void>>();
const refCount = new Map<string, number>();
let lastUpdate = 0;

let qver = 0;
function emit(id: string) { qver++; idListeners.get(id)?.forEach((l) => l()); }

/* live 1-minute candles (kept for API compatibility; charts tick from live quotes) */
const barListeners = new Map<string, Set<(b: LiveBar) => void>>();
/** Call ``fn`` for every live 1-minute candle of ``id`` (the component must also be subscribed to the id). */
export function useLiveBars(id: string | null, fn: (b: LiveBar) => void) {
  const ref = useRef(fn);
  useEffect(() => { ref.current = fn; }, [fn]);
  useEffect(() => {
    if (!id) return;
    const l = (b: LiveBar) => ref.current(b);
    let s = barListeners.get(id); if (!s) { s = new Set(); barListeners.set(id, s); }
    s.add(l);
    return () => { s!.delete(l); };
  }, [id]);
}
export function putQuotes(items: QuoteItem[]) {
  lastUpdate = Date.now();
  for (const it of items) {
    const cur = quotes.get(it.id);
    // a live websocket tick is never overwritten by an older snapshot value
    if (cur && cur.status === "live" && it.status !== "live" && (cur.as_of ?? 0) >= (it.as_of ?? 0) - 1) continue;
    quotes.set(it.id, it); emit(it.id);
  }
}
export function useQuote(id: string): QuoteItem | undefined {
  return useSyncExternalStore(
    (l) => { let s = idListeners.get(id); if (!s) { s = new Set(); idListeners.set(id, s); } s.add(l); return () => { s!.delete(l); }; },
    () => quotes.get(id), () => undefined,
  );
}

/** Read many quotes at once (one subscription per id; re-renders when any of them changes). */
export function useQuotes(ids: string[]): (QuoteItem | undefined)[] {
  const key = ids.join(",");
  const v = useSyncExternalStore(
    (l) => {
      const list = key ? key.split(",") : [];
      list.forEach((id) => { let s = idListeners.get(id); if (!s) { s = new Set(); idListeners.set(id, s); } s.add(l); });
      return () => list.forEach((id) => idListeners.get(id)?.delete(l));
    },
    () => qver, () => 0,
  );
  // eslint-disable-next-line react-hooks/exhaustive-deps
  return useMemo(() => (key ? key.split(",") : []).map((id) => quotes.get(id)), [key, v]);
}

function onTick(t: CryptoTick) {
  for (const id of [t.id, `${t.id}@${t.venue}`]) {
    if (!refCount.get(id)) continue;
    const base = quotes.get(id) ?? quotes.get(t.id);
    const chg = t.open24 ? t.price - t.open24 : null;
    quotes.set(id, {
      ...(base ?? { id, name: t.id, short: t.id.replace("USD", "/USD"), group: "crypto", kind: "crypto", currency: "USD", decimals: 2, exchange: "CRYPTO", prev_close: null, open: null, change_basis: null, note: null, fetched_at: null, industry: null }),
      id, price: t.price, change: chg, change_pct: chg !== null && t.open24 ? (chg / t.open24) * 100 : null, high: t.high, low: t.low, volume: t.volume, as_of: t.ts,
      last_update: t.ts, status: t.live ? "live" : "delayed", source: t.live ? `${t.provider} WebSocket` : t.provider, provider: t.provider, venue: t.venue,
      exchange_name: t.provider, source_url: t.venue === "KRAKEN" ? "https://www.kraken.com" : "https://exchange.coinbase.com", change_basis: "vs 24h ago",
      market: marketInfo("CRYPTO"), age_seconds: 0, instrument_id: id,
    } as QuoteItem);
    lastUpdate = Date.now(); emit(id);
  }
}

/* ------------------------------------------------------------------ subscription: snapshot poll + live crypto */
let pollTimer: ReturnType<typeof setInterval> | null = null;
let cryptoOff: (() => void) | null = null;
const subscribedIds = () => [...refCount.entries()].filter(([, n]) => n > 0).map(([k]) => k);

async function pollOnce() {
  const ids = subscribedIds();
  if (!ids.length) return;
  try { putQuotes(await quotesFor(ids)); } catch { /* connection state already updated */ }
}
function startPolling() { if (!pollTimer) pollTimer = setInterval(() => { if (document.visibilityState === "visible") pollOnce(); }, 60000); }
function stopPolling() { if (pollTimer) { clearInterval(pollTimer); pollTimer = null; } }

function subscribe(ids: string[]) {
  const fresh: string[] = [];
  for (const id of ids) { const n = refCount.get(id) || 0; refCount.set(id, n + 1); if (n === 0) fresh.push(id); }
  if (!fresh.length) return;
  quotesFor(fresh).then(putQuotes).catch(() => {});
  startPolling();
  if (!cryptoOff && fresh.some((id) => CRYPTO[id.split("@")[0]])) cryptoOff = onCryptoTick(onTick);
}
function unsubscribe(ids: string[]) {
  for (const id of ids) { const n = (refCount.get(id) || 1) - 1; if (n <= 0) refCount.delete(id); else refCount.set(id, n); }
  if (!subscribedIds().length) stopPolling();
}

/** Subscribe a component to a set of instrument ids for its lifetime. */
export function useMarketSubscription(ids: string[]) {
  const key = ids.join(",");
  useEffect(() => {
    const list = key ? key.split(",") : [];
    subscribe(list);
    return () => unsubscribe(list);
  }, [key]);
}

export function retryConnection() { setConn("connecting"); loadSnapshot(true).then(() => pollOnce()).catch(() => {}); }
export const lastQuoteUpdate = () => lastUpdate;

/* ------------------------------------------------------------------ generic fetch hook with refresh */
export function useMarketFetch<T>(path: string | null, refreshMs = 0) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(!!path);
  const [nonce, setNonce] = useState(0);
  const alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);
  useEffect(() => {
    if (!path) return;
    let cancelled = false;
    const load = () => mget<T>(path).then((d) => { if (!cancelled) { setData(d); setError(null); } }).catch((e: Error) => { if (!cancelled) setError(e.message); }).finally(() => { if (!cancelled) setLoading(false); });
    setLoading(true);
    load();
    const t = refreshMs ? setInterval(() => { if (document.visibilityState === "visible") load(); }, refreshMs) : null;
    return () => { cancelled = true; if (t) clearInterval(t); };
  }, [path, refreshMs, nonce]);
  return useMemo(() => ({ data, error, loading, reload: () => setNonce((n) => n + 1) }), [data, error, loading]);
}

/* ------------------------------------------------------------------ formatting */
export function fmtPrice(v: number | null | undefined, decimals = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return new Intl.NumberFormat("en-IN", { minimumFractionDigits: decimals, maximumFractionDigits: decimals }).format(v);
}
export function fmtChange(v: number | null | undefined, decimals = 2) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${fmtPrice(Math.abs(v), decimals)}`;
}
export function fmtPct(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(v)) return "—";
  return `${v > 0 ? "+" : v < 0 ? "−" : ""}${Math.abs(v).toFixed(2)}%`;
}
export function fmtVolume(v: number | null | undefined) {
  if (v === null || v === undefined || Number.isNaN(v) || v === 0) return "—";
  return new Intl.NumberFormat("en-IN", { notation: "compact", maximumFractionDigits: 2 }).format(v);
}
export function fmtTime(ts: number | null | undefined, tz?: string, withDate = false) {
  if (!ts) return "—";
  return new Date(ts * 1000).toLocaleString("en-IN", { timeZone: tz, hour: "2-digit", minute: "2-digit", ...(withDate ? { day: "2-digit", month: "short" } : {}), hour12: false });
}
export function ago(ts: number | null | undefined) {
  if (!ts) return "—";
  const s = Math.max(0, Date.now() / 1000 - ts);
  if (s < 60) return `${Math.round(s)}s ago`;
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
}
/** One-line provenance for a price: provider · exchange · updated · status · id. */
export function provenance(q: Pick<QuoteItem, "source" | "exchange_name" | "last_update" | "status" | "instrument_id"> | undefined, tz?: string) {
  if (!q) return "";
  return [`Provider: ${q.source ?? "none"}`, `Exchange: ${q.exchange_name}`, `Updated: ${q.last_update ? fmtTime(q.last_update, tz, true) : "—"}`,
    `Status: ${STATUS_LABEL[q.status] ?? q.status}`, `ID: ${q.instrument_id}`].join(" · ");
}
export const STATUS_LABEL: Record<string, string> = {
  live: "LIVE", delayed: "DELAYED", daily_reference: "DAILY REFERENCE", stale: "STALE", market_closed: "MARKET CLOSED",
  awaiting_feed: "UNAVAILABLE", offline: "OFFLINE", connecting: "CONNECTING",
};
export const STATE_LABEL: Record<string, string> = {
  open: "Open", closed: "Closed", pre_open: "Pre-open", pre_market: "Pre-market", break: "Lunch break", holiday: "Holiday", weekend: "Weekend",
};
