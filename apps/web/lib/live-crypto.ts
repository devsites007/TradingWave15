"use client";
/* Browser-side live crypto. Chain (automatic failover):
   Coinbase Exchange WebSocket -> Kraken WebSocket v2 -> Coinbase REST poll -> Binance REST -> CoinGecko REST.
   Only a websocket tick is labelled LIVE; REST polls are labelled DELAYED. */
import { noteHealth } from "./data-source";

export interface CryptoTick {
  id: string; price: number; open24: number | null; high: number | null; low: number | null; volume: number | null;
  ts: number; provider: string; venue: string; live: boolean;
}
export const CRYPTO: Record<string, { cb: string; kr: string; bn: string; cg: string }> = {
  BTCUSD: { cb: "BTC-USD", kr: "BTC/USD", bn: "BTCUSDT", cg: "bitcoin" },
  ETHUSD: { cb: "ETH-USD", kr: "ETH/USD", bn: "ETHUSDT", cg: "ethereum" },
  SOLUSD: { cb: "SOL-USD", kr: "SOL/USD", bn: "SOLUSDT", cg: "solana" },
  XRPUSD: { cb: "XRP-USD", kr: "XRP/USD", bn: "XRPUSDT", cg: "ripple" },
};
const byCb = Object.fromEntries(Object.entries(CRYPTO).map(([k, v]) => [v.cb, k]));
const byKr = Object.fromEntries(Object.entries(CRYPTO).map(([k, v]) => [v.kr, k]));
const byBn = Object.fromEntries(Object.entries(CRYPTO).map(([k, v]) => [v.bn, k]));

type Listener = (t: CryptoTick) => void;
const listeners = new Set<Listener>();
export function onCryptoTick(l: Listener) { listeners.add(l); ensure(); return () => { listeners.delete(l); }; }
const emit = (t: CryptoTick) => listeners.forEach((l) => l(t));

export type CryptoMode = "idle" | "coinbase-ws" | "kraken-ws" | "rest";
let mode: CryptoMode = "idle";
export const cryptoMode = () => mode;
let ws: WebSocket | null = null;
let stage = 0;              // 0 = coinbase ws, 1 = kraken ws, 2 = rest
let failures = 0;
let lastMsg = 0;
let watchdog: ReturnType<typeof setInterval> | null = null;
let poll: ReturnType<typeof setInterval> | null = null;
let started = false;

function ensure() {
  if (started || typeof window === "undefined") return;
  started = true;
  connect();
  watchdog = setInterval(() => {
    // silent socket for 30 s -> tear down and move on; REST stage retries the sockets every 2 minutes
    if (ws && Date.now() - lastMsg > 30000) { try { ws.close(); } catch { /* ignore */ } }
    if (stage === 2 && Date.now() - lastMsg > 120000) { stage = 0; stopPoll(); connect(); }
  }, 10000);
  void watchdog;
}

function next(reason: string) {
  noteHealth(stage === 0 ? "crypto:coinbase-ws" : "crypto:kraken-ws", stage === 0 ? "Coinbase Exchange WebSocket" : "Kraken WebSocket v2", false, null, reason);
  failures++;
  if (failures >= 2) { failures = 0; stage = Math.min(2, stage + 1); }
  setTimeout(connect, 1500 * (failures + 1));
}

function connect() {
  ws = null;
  if (stage === 2) { mode = "rest"; startPoll(); return; }
  const ids = Object.values(CRYPTO);
  try {
    if (stage === 0) {
      const s = new WebSocket("wss://ws-feed.exchange.coinbase.com");
      ws = s;
      s.onopen = () => { s.send(JSON.stringify({ type: "subscribe", product_ids: ids.map((x) => x.cb), channels: ["ticker", "heartbeat"] })); lastMsg = Date.now(); };
      s.onmessage = (e) => {
        lastMsg = Date.now();
        try {
          const m = JSON.parse(e.data as string);
          if (m.type !== "ticker" || !byCb[m.product_id]) return;
          mode = "coinbase-ws"; failures = 0;
          noteHealth("crypto:coinbase-ws", "Coinbase Exchange WebSocket", true, null);
          emit({ id: byCb[m.product_id], price: +m.price, open24: +m.open_24h || null, high: +m.high_24h || null, low: +m.low_24h || null, volume: +m.volume_24h || null,
            ts: m.time ? Date.parse(m.time) / 1000 : Date.now() / 1000, provider: "Coinbase Exchange", venue: "COINBASE", live: true });
        } catch { /* ignore */ }
      };
      s.onclose = () => { if (ws === s) next("socket closed"); };
      s.onerror = () => { /* onclose follows */ };
    } else {
      const s = new WebSocket("wss://ws.kraken.com/v2");
      ws = s;
      s.onopen = () => { s.send(JSON.stringify({ method: "subscribe", params: { channel: "ticker", symbol: ids.map((x) => x.kr) } })); lastMsg = Date.now(); };
      s.onmessage = (e) => {
        lastMsg = Date.now();
        try {
          const m = JSON.parse(e.data as string);
          if (m.channel !== "ticker" || !Array.isArray(m.data)) return;
          mode = "kraken-ws"; failures = 0;
          noteHealth("crypto:kraken-ws", "Kraken WebSocket v2", true, null);
          for (const d of m.data) {
            const id = byKr[d.symbol]; if (!id) continue;
            const open = d.change != null ? d.last - d.change : null;   // Kraken v2 change is over 24h
            emit({ id, price: +d.last, open24: open, high: +d.high || null, low: +d.low || null, volume: +d.volume || null, ts: Date.now() / 1000, provider: "Kraken", venue: "KRAKEN", live: true });
          }
        } catch { /* ignore */ }
      };
      s.onclose = () => { if (ws === s) next("socket closed"); };
      s.onerror = () => { /* onclose follows */ };
    }
  } catch (e) { next(e instanceof Error ? e.message : "socket error"); }
}

async function j(url: string, ms = 8000) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { const r = await fetch(url, { signal: ctl.signal }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.json(); } finally { clearTimeout(t); }
}
async function restOnce() {
  const t0 = performance.now();
  try {
    await Promise.all(Object.entries(CRYPTO).map(async ([id, s]) => {
      const st = await j(`https://api.exchange.coinbase.com/products/${s.cb}/stats`);
      emit({ id, price: +st.last, open24: +st.open || null, high: +st.high || null, low: +st.low || null, volume: +st.volume || null, ts: Date.now() / 1000, provider: "Coinbase Exchange REST", venue: "COINBASE", live: false });
    }));
    lastMsg = Date.now() - 100000; noteHealth("crypto:coinbase-rest", "Coinbase Exchange REST", true, Math.round(performance.now() - t0)); return;
  } catch (e) { noteHealth("crypto:coinbase-rest", "Coinbase Exchange REST", false, null, String(e)); }
  try {
    const rows = await j(`https://api.binance.com/api/v3/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(Object.values(CRYPTO).map((x) => x.bn)))}`);
    for (const r of rows) { const id = byBn[r.symbol]; if (id) emit({ id, price: +r.lastPrice, open24: +r.openPrice, high: +r.highPrice, low: +r.lowPrice, volume: +r.volume, ts: r.closeTime / 1000, provider: "Binance REST (USDT)", venue: "BINANCE", live: false }); }
    noteHealth("crypto:binance-rest", "Binance REST", true, null); return;
  } catch (e) { noteHealth("crypto:binance-rest", "Binance REST", false, null, String(e)); }
  try {
    const d = await j(`https://api.coingecko.com/api/v3/simple/price?ids=${Object.values(CRYPTO).map((x) => x.cg).join(",")}&vs_currencies=usd&include_24hr_change=true&include_24hr_vol=true&include_last_updated_at=true`);
    for (const [id, s] of Object.entries(CRYPTO)) { const r = d[s.cg]; if (r) emit({ id, price: r.usd, open24: r.usd_24h_change != null ? r.usd / (1 + r.usd_24h_change / 100) : null, high: null, low: null, volume: r.usd_24h_vol ?? null, ts: r.last_updated_at ?? Date.now() / 1000, provider: "CoinGecko", venue: "AGGREGATE", live: false }); }
    noteHealth("crypto:coingecko", "CoinGecko REST", true, null);
  } catch (e) { noteHealth("crypto:coingecko", "CoinGecko REST", false, null, String(e)); }
}
function startPoll() { if (!poll) { restOnce(); poll = setInterval(() => { if (document.visibilityState === "visible") restOnce(); }, 15000); } }
function stopPoll() { if (poll) { clearInterval(poll); poll = null; } }

/** Coinbase REST candles (CORS-enabled). granularity in seconds: 60, 300, 900, 3600, 21600, 86400. */
export async function coinbaseCandles(id: string, gran: number) {
  const s = CRYPTO[id]; if (!s) throw new Error("not crypto");
  const t0 = performance.now();
  try {
    const rows: number[][] = await j(`https://api.exchange.coinbase.com/products/${s.cb}/candles?granularity=${gran}`, 10000);
    noteHealth("crypto:coinbase-rest", "Coinbase Exchange REST", true, Math.round(performance.now() - t0));
    return rows.map((r) => ({ t: r[0], o: r[3], h: r[2], l: r[1], c: r[4], v: r[5] })).sort((a, b) => a.t - b.t);
  } catch (e) { noteHealth("crypto:coinbase-rest", "Coinbase Exchange REST", false, null, String(e)); throw e; }
}
