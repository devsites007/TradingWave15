/* Browser backtest engine (TypeScript port of wave-core's StrategyEngine semantics), run on REAL historical bars.
   Fill model: signal on bar close, fill at the next bar's open ± slippage. Stops/targets are checked intrabar on later
   bars, pessimistically (if a bar touches both, the stop is assumed first). Charges: TradingWave's Indian charge model
   IN-2026.04 (reference rates — verify before relying on them). Deterministic: same inputs, same result hash. */
import type { Condition, Operand, StrategyDSL } from "./api";
import * as I from "./indicators";
import type { OHLCV, S } from "./indicators";

export type ChargesModel = "india_equity_intraday" | "india_equity_delivery" | "india_fno_futures" | "none";
export interface EngineConfig { capital: number; slippage_bps: number; charges: ChargesModel; exchange?: "NSE" | "BSE"; tz?: string; intraday?: boolean }
export interface Fill { t: number; side: "buy" | "sell"; qty: number; price: number; reason: string; charges: number }
export interface TradeRow { n: number; side: "long" | "short"; entry_t: number; entry: number; exit_t: number; exit: number; qty: number; pnl: number; pnl_pct: number; charges: number; reason: string; bars: number }
export interface BacktestOut {
  metrics: Record<string, number | null>; equity: { t: number; equity: number }[]; drawdown: { t: number; dd: number }[];
  trades: TradeRow[]; fills: Fill[]; notes: string[]; hash: string;
}

/* ---------------------------------------------------------------- charges (IN-2026.04 reference schedule) */
const RATES = {
  india_equity_intraday: { bp: 0.03, cap: 20, sttB: 0, sttS: 0.025, ex: { NSE: 0.00307, BSE: 0.00375 }, stamp: 0.003, stampCap: null as number | null, dp: 0 },
  india_equity_delivery: { bp: 0, cap: 0, sttB: 0.1, sttS: 0.1, ex: { NSE: 0.00307, BSE: 0.00375 }, stamp: 0.015, stampCap: 1500, dp: 13.5 },
  india_fno_futures: { bp: 0.03, cap: 20, sttB: 0, sttS: 0.05, ex: { NSE: 0.00183, BSE: 0.00183 }, stamp: 0.002, stampCap: null, dp: 0 },
};
export function charges(model: ChargesModel, side: "buy" | "sell", qty: number, price: number, exch: "NSE" | "BSE" = "NSE") {
  if (model === "none") return 0;
  const r = RATES[model], to = qty * price, pct = 0.01;
  const brokerage = r.cap > 0 ? Math.min(r.cap, to * r.bp * pct) : 0;
  const stt = to * (side === "buy" ? r.sttB : r.sttS) * pct;
  const ex = to * r.ex[exch] * pct;
  const sebi = (to * 10) / 1e7;
  let stamp = side === "buy" ? to * r.stamp * pct : 0;
  if (r.stampCap !== null) stamp = Math.min(stamp, r.stampCap);
  const dp = side === "sell" ? r.dp : 0;
  const gst = (brokerage + ex + sebi + dp) * 0.18;
  return Math.round((brokerage + stt + ex + sebi + stamp + gst + dp) * 100) / 100;
}

/* ---------------------------------------------------------------- operands */
type Ctx = { o: number[]; h: number[]; l: number[]; c: number[]; v: number[]; day: string[]; cache: Map<string, S> };
const num = (p: Record<string, number | string> | undefined, k: string, d: number) => { const x = Number(p?.[k]); return Number.isFinite(x) && x > 0 ? x : d; };
function src(ctx: Ctx, s: unknown): S {
  switch (s) { case "open": return ctx.o; case "high": return ctx.h; case "low": return ctx.l; case "hl2": return ctx.h.map((h, i) => (h + ctx.l[i]) / 2);
    case "hlc3": return ctx.h.map((h, i) => (h + ctx.l[i] + ctx.c[i]) / 3); default: return ctx.c; }
}
export const SUPPORTED = ["sma", "ema", "wma", "rsi", "macd", "bollinger", "atr", "supertrend", "vwap", "stochastic", "adx", "donchian", "roc", "highest", "lowest"];
function series(ctx: Ctx, op: Operand): S {
  if ("value" in op) return new Array(ctx.c.length).fill(op.value);
  if ("price" in op) return src(ctx, op.price);
  const key = JSON.stringify(op);
  const hit = ctx.cache.get(key); if (hit) return hit;
  const p = op.params ?? {}, out = op.output;
  const per = num(p, "period", 14);
  let r: S;
  switch (op.ind) {
    case "sma": r = I.sma(src(ctx, p.source), num(p, "period", 20)); break;
    case "ema": r = I.ema(src(ctx, p.source), num(p, "period", 20)); break;
    case "wma": r = I.wma(src(ctx, p.source), num(p, "period", 20)); break;
    case "rsi": r = I.rsi(src(ctx, p.source), per); break;
    case "roc": r = I.roc(src(ctx, p.source), num(p, "period", 12)); break;
    case "atr": r = I.atr(ctx.h, ctx.l, ctx.c, per); break;
    case "vwap": r = I.vwap(ctx.h, ctx.l, ctx.c, ctx.v, ctx.day); break;
    case "macd": { const m = I.macd(src(ctx, p.source), num(p, "fast", 12), num(p, "slow", 26), num(p, "signal", 9)); r = m[(out as keyof typeof m) ?? "macd"] ?? m.macd; break; }
    case "bollinger": case "bb": { const b = I.bollinger(src(ctx, p.source), num(p, "period", 20), num(p, "std", 2)); r = b[(out as keyof typeof b) ?? "middle"] ?? b.middle; break; }
    case "supertrend": { const s = I.supertrend(ctx.h, ctx.l, ctx.c, num(p, "period", 10), num(p, "multiplier", 3)); r = out === "direction" ? s.direction : s.value; break; }
    case "stochastic": { const s = I.stochastic(ctx.h, ctx.l, ctx.c, num(p, "k", 14), num(p, "d", 3), num(p, "smooth", 3)); r = out === "d" ? s.d : s.k; break; }
    case "adx": { const a = I.adx(ctx.h, ctx.l, ctx.c, per); r = a[(out as keyof typeof a) ?? "adx"] ?? a.adx; break; }
    case "donchian": { const d = I.donchian(ctx.h, ctx.l, num(p, "period", 20)); r = d[(out as keyof typeof d) ?? "middle"] ?? d.middle; break; }
    case "highest": { const s = src(ctx, p.source ?? "high"), n = num(p, "period", 20); r = s.map((_, i) => (i < n - 1 ? null : Math.max(...(s.slice(i - n + 1, i + 1) as number[])))); break; }
    case "lowest": { const s = src(ctx, p.source ?? "low"), n = num(p, "period", 20); r = s.map((_, i) => (i < n - 1 ? null : Math.min(...(s.slice(i - n + 1, i + 1) as number[])))); break; }
    default: throw new Error(`Indicator "${op.ind}" is not supported by the browser engine (supported: ${SUPPORTED.join(", ")}).`);
  }
  ctx.cache.set(key, r);
  return r;
}
function cond(ctx: Ctx, c: Condition, i: number): boolean {
  const a = series(ctx, c.left), b = series(ctx, c.right);
  const x = a[i], y = b[i];
  if (x === null || y === null || x === undefined || y === undefined) return false;
  switch (c.op) {
    case ">": return x > y; case "<": return x < y; case ">=": return x >= y; case "<=": return x <= y;
    case "crosses_above": { const px = a[i - 1], py = b[i - 1]; return i > 0 && px !== null && py !== null && px <= py && x > y; }
    case "crosses_below": { const px = a[i - 1], py = b[i - 1]; return i > 0 && px !== null && py !== null && px >= py && x < y; }
  }
  return false;
}
function group(ctx: Ctx, g: { logic: "AND" | "OR"; conditions: Condition[] }, i: number) {
  if (!g.conditions.length) return false;
  return g.logic === "OR" ? g.conditions.some((c) => cond(ctx, c, i)) : g.conditions.every((c) => cond(ctx, c, i));
}

async function sha256(s: string) {
  try { const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)); return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join(""); }
  catch { let h = 0; for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0; return `fnv-${(h >>> 0).toString(16)}`; }
}

/* ---------------------------------------------------------------- run */
export async function runBacktest(dsl: StrategyDSL, bars: OHLCV[], cfg: EngineConfig): Promise<BacktestOut> {
  if (bars.length < 3) throw new Error("Not enough bars to backtest.");
  if (cfg.charges === "india_equity_delivery" && dsl.entry.side === "short") throw new Error("Short selling is not possible with delivery charges (no short delivery in India).");
  const tz = cfg.tz ?? "Asia/Kolkata";
  const dayF = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  const hmF = new Intl.DateTimeFormat("en-GB", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
  const ctx: Ctx = { o: bars.map((b) => b.o), h: bars.map((b) => b.h), l: bars.map((b) => b.l), c: bars.map((b) => b.c), v: bars.map((b) => b.v), day: bars.map((b) => dayF.format(new Date(b.t * 1000))), cache: new Map() };
  const intraday = cfg.intraday ?? (bars.length > 1 && bars[1].t - bars[0].t < 86400);
  const hm = (i: number) => hmF.format(new Date(bars[i].t * 1000));
  const sess = dsl.session ?? { start: "09:15", end: "15:30", square_off: "15:20" };
  const slip = cfg.slippage_bps / 10000;
  const notes: string[] = [];
  const exch = cfg.exchange ?? "NSE";
  const side = dsl.entry.side;
  const sgn = side === "long" ? 1 : -1;
  const risk = dsl.risk ?? { stop_loss_pct: null, target_pct: null, trailing_sl_pct: null, partial_booking: [] };
  let cash = cfg.capital, totalCharges = 0;
  let pos: { qty: number; qty0: number; entry: number; t: number; i: number; best: number; stop: number | null; target: number | null; charges: number; booked: number[]; realised: number } | null = null;
  let pendingEntry = false, pendingExit: string | null = null;
  const fills: Fill[] = [], trades: TradeRow[] = [], equity: { t: number; equity: number }[] = [];
  const fill = (i: number, s: "buy" | "sell", qty: number, px: number, reason: string, t?: number) => {
    const ch = charges(cfg.charges, s, qty, px, exch);
    totalCharges += ch;
    fills.push({ t: t ?? bars[i].t, side: s, qty, price: Math.round(px * 100) / 100, reason, charges: ch });
    return ch;
  };
  const close = (i: number, px: number, reason: string, qty?: number) => {
    if (!pos) return;
    const q = qty ?? pos.qty;
    const ch = fill(i, sgn > 0 ? "sell" : "buy", q, px, reason);
    const gross = (px - pos.entry) * q * sgn;
    cash += sgn > 0 ? q * px - ch : -q * px - ch;
    pos.charges += ch; pos.realised += gross;
    pos.qty -= q;
    if (pos.qty <= 0) {
      const tradeCh = pos.charges;
      const pnl = pos.realised - tradeCh;
      const qty0 = pos.qty0;
      trades.push({ n: trades.length + 1, side, entry_t: pos.t, entry: pos.entry, exit_t: bars[i].t, exit: Math.round(px * 100) / 100, qty: qty0, pnl: Math.round(pnl * 100) / 100,
        pnl_pct: Math.round((pnl / (pos.entry * qty0)) * 10000) / 100, charges: Math.round(tradeCh * 100) / 100, reason, bars: i - pos.i });
      pos = null;
    }
  };
  const inSession = (i: number) => !intraday || (hm(i) >= sess.start && hm(i) <= sess.end);
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i];
    // 1) pending orders fill at this bar's open
    if (pendingExit && pos) { close(i, b.o * (1 - sgn * slip), pendingExit); pendingExit = null; }
    if (pendingEntry && !pos) {
      pendingEntry = false;
      const px = b.o * (1 + sgn * slip);
      const eq = cash;
      const sz = dsl.sizing ?? { mode: "pct_capital", value: 100 };
      let qty = sz.mode === "fixed_qty" ? Math.floor(sz.value) : sz.mode === "fixed_amount" ? Math.floor(sz.value / px) : Math.floor((eq * Math.min(100, sz.value) / 100) / px);
      qty = Math.min(qty, Math.floor((cash * 0.999) / px));
      if (qty >= 1) {
        const ch = fill(i, sgn > 0 ? "buy" : "sell", qty, px, "entry");
        cash += sgn > 0 ? -qty * px - ch : qty * px - ch;
        pos = { qty, qty0: qty, entry: px, t: b.t, i, best: px, stop: risk.stop_loss_pct ? px * (1 - sgn * risk.stop_loss_pct / 100) : null, target: risk.target_pct ? px * (1 + sgn * risk.target_pct / 100) : null, charges: ch, booked: [], realised: 0 };
      } else notes.push(`Signal at ${new Date(b.t * 1000).toISOString()} skipped: capital too small for one unit.`);
    }
    // 2) intrabar stop / target / trailing (pessimistic: stop first), then partial booking
    if (pos && i > pos.i - 1) {
      const lo = b.l, hi = b.h;
      if (risk.trailing_sl_pct) {
        pos.best = sgn > 0 ? Math.max(pos.best, hi) : Math.min(pos.best, lo);
        const tr = pos.best * (1 - sgn * risk.trailing_sl_pct / 100);
        pos.stop = pos.stop === null ? tr : sgn > 0 ? Math.max(pos.stop, tr) : Math.min(pos.stop, tr);
      }
      const hitStop = pos.stop !== null && (sgn > 0 ? lo <= pos.stop : hi >= pos.stop);
      const hitTgt = pos.target !== null && (sgn > 0 ? hi >= pos.target : lo <= pos.target);
      if (hitStop) { const px = sgn > 0 ? Math.min(b.o, pos.stop!) : Math.max(b.o, pos.stop!); close(i, px * (1 - sgn * slip), risk.trailing_sl_pct ? "trailing_stop" : "stop_loss"); }
      else if (hitTgt) { const px = sgn > 0 ? Math.max(b.o, pos.target!) : Math.min(b.o, pos.target!); close(i, px * (1 - sgn * slip), "target"); }
      else if (risk.partial_booking?.length) {
        risk.partial_booking.forEach((pb, k) => {
          if (!pos || pos.booked.includes(k)) return;
          const lvl = pos.entry * (1 + sgn * pb.at_pct / 100);
          if (sgn > 0 ? hi >= lvl : lo <= lvl) { const q = Math.floor(pos.qty * pb.qty_pct / 100); pos.booked.push(k); if (q >= 1 && q < pos.qty) close(i, lvl * (1 - sgn * slip), `partial_${pb.at_pct}%`, q); }
        });
      }
    }
    // 3) intraday square-off
    if (pos && intraday && hm(i) >= sess.square_off) close(i, b.c * (1 - sgn * slip), "square_off");
    else if (pos && intraday && i + 1 < bars.length && ctx.day[i + 1] !== ctx.day[i]) close(i, b.c * (1 - sgn * slip), "square_off");
    // 4) signals on close
    if (pos && !pendingExit && group(ctx, dsl.exit, i)) pendingExit = "exit_signal";
    if (!pos && !pendingEntry && inSession(i) && (!intraday || hm(i) < sess.square_off) && group(ctx, dsl.entry, i)) pendingEntry = true;
    // 5) mark to market
    const mtm = pos ? (sgn > 0 ? cash + pos.qty * b.c : cash - pos.qty * b.c) : cash;
    equity.push({ t: b.t, equity: Math.round(mtm * 100) / 100 });
  }
  if (pos) { close(bars.length - 1, bars[bars.length - 1].c, "end_of_data"); equity[equity.length - 1].equity = Math.round(cash * 100) / 100; }
  if (pendingEntry) notes.push("The last entry signal had no further bar to fill on.");

  // metrics
  const final = equity[equity.length - 1].equity;
  let peak = cfg.capital, mdd = 0;
  const dd = equity.map((e) => { peak = Math.max(peak, e.equity); const d = peak ? (e.equity - peak) / peak : 0; mdd = Math.min(mdd, d); return { t: e.t, dd: Math.round(d * 1e6) / 1e6 }; });
  const daily = new Map<string, number>();
  equity.forEach((e, i) => daily.set(ctx.day[i], e.equity));
  const dv = [cfg.capital, ...daily.values()];
  const rets = dv.slice(1).map((v, i) => (dv[i] ? v / dv[i] - 1 : 0));
  const mean = rets.reduce((a, b) => a + b, 0) / (rets.length || 1);
  const sd = Math.sqrt(rets.reduce((a, b) => a + (b - mean) ** 2, 0) / (rets.length > 1 ? rets.length - 1 : 1));
  const dsd = Math.sqrt(rets.reduce((a, b) => a + Math.min(0, b) ** 2, 0) / (rets.length || 1));
  const years = Math.max(1 / 365, (bars[bars.length - 1].t - bars[0].t) / (365.25 * 86400));
  const wins = trades.filter((t) => t.pnl > 0), losses = trades.filter((t) => t.pnl <= 0);
  const gp = wins.reduce((a, t) => a + t.pnl, 0), gl = -losses.reduce((a, t) => a + t.pnl, 0);
  const inMkt = trades.reduce((a, t) => a + t.bars, 0);
  const metrics: Record<string, number | null> = {
    final_equity: Math.round(final * 100) / 100, total_return_pct: Math.round(((final / cfg.capital - 1) * 100) * 100) / 100,
    cagr_pct: years >= 0.25 ? Math.round(((final / cfg.capital) ** (1 / years) - 1) * 10000) / 100 : null,
    max_drawdown_pct: Math.round(mdd * 10000) / 100, sharpe: sd > 0 ? Math.round((mean / sd) * Math.sqrt(252) * 100) / 100 : null,
    sortino: dsd > 0 ? Math.round((mean / dsd) * Math.sqrt(252) * 100) / 100 : null, trades: trades.length,
    win_rate_pct: trades.length ? Math.round((wins.length / trades.length) * 10000) / 100 : null, profit_factor: gl > 0 ? Math.round((gp / gl) * 100) / 100 : wins.length ? null : null,
    avg_trade: trades.length ? Math.round(((gp - gl) / trades.length) * 100) / 100 : null, total_charges: Math.round(totalCharges * 100) / 100,
    exposure_pct: Math.round((inMkt / bars.length) * 10000) / 100,
    buy_hold_return_pct: Math.round(((bars[bars.length - 1].c / bars[0].o - 1) * 100) * 100) / 100,
  };
  const hash = await sha256(JSON.stringify({ dsl, cfg, n: bars.length, first: bars[0].t, last: bars[bars.length - 1].t, metrics, trades }));
  return { metrics, equity, drawdown: dd, trades, fills, notes, hash };
}

/* ---------------------------------------------------------------- templates (education examples, not recommendations) */
export interface Template { key: string; name: string; desc: string; make: (p: Record<string, number>) => StrategyDSL; params: { k: string; label: string; v: number; min: number; max: number; step?: number }[] }
const base = (name: string, tf: string): Omit<StrategyDSL, "entry" | "exit"> => ({
  schema_version: "1.0", name, timeframe: tf, instruments: [], risk: { stop_loss_pct: null, target_pct: null, trailing_sl_pct: null, partial_booking: [] },
  sizing: { mode: "pct_capital", value: 100 }, session: { start: "09:20", end: "15:10", square_off: "15:15" },
});
export const TEMPLATES: Template[] = [
  { key: "ema-cross", name: "EMA crossover", desc: "Long when the fast EMA crosses above the slow EMA; exit when it crosses back below.",
    params: [{ k: "fast", label: "Fast EMA", v: 9, min: 2, max: 100 }, { k: "slow", label: "Slow EMA", v: 21, min: 3, max: 300 }, { k: "sl", label: "Stop-loss %", v: 0, min: 0, max: 20, step: 0.5 }],
    make: (p) => ({ ...base("EMA crossover", "1d"), entry: { side: "long", logic: "AND", conditions: [{ left: { ind: "ema", params: { period: p.fast } }, op: "crosses_above", right: { ind: "ema", params: { period: p.slow } } }] },
      exit: { logic: "OR", conditions: [{ left: { ind: "ema", params: { period: p.fast } }, op: "crosses_below", right: { ind: "ema", params: { period: p.slow } } }] },
      risk: { stop_loss_pct: p.sl || null, target_pct: null, trailing_sl_pct: null, partial_booking: [] } }) },
  { key: "rsi-revert", name: "RSI mean reversion", desc: "Long when RSI falls below the lower level; exit when it rises above the upper level.",
    params: [{ k: "period", label: "RSI period", v: 14, min: 2, max: 50 }, { k: "lo", label: "Buy below", v: 30, min: 5, max: 50 }, { k: "hi", label: "Exit above", v: 60, min: 40, max: 95 }],
    make: (p) => ({ ...base("RSI mean reversion", "1d"), entry: { side: "long", logic: "AND", conditions: [{ left: { ind: "rsi", params: { period: p.period } }, op: "<", right: { value: p.lo } }] },
      exit: { logic: "OR", conditions: [{ left: { ind: "rsi", params: { period: p.period } }, op: ">", right: { value: p.hi } }] } }) },
  { key: "supertrend", name: "Supertrend trend-follow", desc: "Long while price is above Supertrend; exit when it closes below.",
    params: [{ k: "period", label: "ATR period", v: 10, min: 2, max: 50 }, { k: "mult", label: "Multiplier", v: 3, min: 1, max: 6, step: 0.5 }],
    make: (p) => ({ ...base("Supertrend trend-follow", "1d"), entry: { side: "long", logic: "AND", conditions: [{ left: { price: "close" }, op: "crosses_above", right: { ind: "supertrend", params: { period: p.period, multiplier: p.mult } } }] },
      exit: { logic: "OR", conditions: [{ left: { price: "close" }, op: "crosses_below", right: { ind: "supertrend", params: { period: p.period, multiplier: p.mult } } }] } }) },
  { key: "sma-trend", name: "Price above SMA", desc: "Long when the close crosses above its simple moving average; exit on a close back below.",
    params: [{ k: "period", label: "SMA period", v: 50, min: 5, max: 250 }],
    make: (p) => ({ ...base("Price above SMA", "1d"), entry: { side: "long", logic: "AND", conditions: [{ left: { price: "close" }, op: "crosses_above", right: { ind: "sma", params: { period: p.period } } }] },
      exit: { logic: "OR", conditions: [{ left: { price: "close" }, op: "crosses_below", right: { ind: "sma", params: { period: p.period } } }] } }) },
  { key: "macd", name: "MACD signal cross", desc: "Long when MACD crosses above its signal line; exit on the opposite cross.",
    params: [{ k: "fast", label: "Fast", v: 12, min: 2, max: 50 }, { k: "slow", label: "Slow", v: 26, min: 5, max: 100 }, { k: "signal", label: "Signal", v: 9, min: 2, max: 50 }],
    make: (p) => {
      const m = (o: string) => ({ ind: "macd", params: { fast: p.fast, slow: p.slow, signal: p.signal }, output: o });
      return { ...base("MACD signal cross", "1d"), entry: { side: "long", logic: "AND", conditions: [{ left: m("macd"), op: "crosses_above", right: m("signal") }] }, exit: { logic: "OR", conditions: [{ left: m("macd"), op: "crosses_below", right: m("signal") }] } };
    } },
  { key: "bb-break", name: "Bollinger breakout", desc: "Long on a close above the upper band; exit on a close below the middle band.",
    params: [{ k: "period", label: "Period", v: 20, min: 5, max: 100 }, { k: "std", label: "Std dev", v: 2, min: 1, max: 4, step: 0.5 }],
    make: (p) => ({ ...base("Bollinger breakout", "1d"), entry: { side: "long", logic: "AND", conditions: [{ left: { price: "close" }, op: "crosses_above", right: { ind: "bollinger", params: { period: p.period, std: p.std }, output: "upper" } }] },
      exit: { logic: "OR", conditions: [{ left: { price: "close" }, op: "crosses_below", right: { ind: "bollinger", params: { period: p.period, std: p.std }, output: "middle" } }] } }) },
];
