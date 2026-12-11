/* Causal technical indicators computed in the browser (TypeScript port of wave-core's indicators/core.py).
   Every function returns an array aligned with its input, with null where the indicator is not yet defined. */
export type S = (number | null)[];

const nn = (n: number): S => new Array(n).fill(null);
function firstValid(x: S) { const i = x.findIndex((v) => v !== null && !Number.isNaN(v)); return i < 0 ? x.length : i; }

function emaCore(x: number[], n: number, alpha: number): S {
  const out = nn(x.length);
  if (x.length < n) return out;
  let prev = x.slice(0, n).reduce((a, b) => a + b, 0) / n;
  out[n - 1] = prev;
  for (let i = n; i < x.length; i++) { prev = alpha * x[i] + (1 - alpha) * prev; out[i] = prev; }
  return out;
}
/** apply fn to the valid tail of x (leading nulls preserved) */
function onValid(x: S, fn: (v: number[]) => S): S {
  const s = firstValid(x);
  const out = nn(x.length);
  const r = fn(x.slice(s) as number[]);
  for (let i = 0; i < r.length; i++) out[s + i] = r[i];
  return out;
}
function rollMean(x: number[], n: number): S {
  const out = nn(x.length); let sum = 0;
  for (let i = 0; i < x.length; i++) { sum += x[i]; if (i >= n) sum -= x[i - n]; if (i >= n - 1) out[i] = sum / n; }
  return out;
}
function rollStd(x: number[], n: number): S {
  const out = nn(x.length);
  for (let i = n - 1; i < x.length; i++) { let m = 0; for (let k = i - n + 1; k <= i; k++) m += x[k]; m /= n; let v = 0; for (let k = i - n + 1; k <= i; k++) v += (x[k] - m) ** 2; out[i] = Math.sqrt(v / n); }
  return out;
}
function rollExt(x: S, n: number, max: boolean): S {
  const out = nn(x.length);
  for (let i = n - 1; i < x.length; i++) { let e: number | null = null; for (let k = i - n + 1; k <= i; k++) { const v = x[k]; if (v === null) { e = null; break; } e = e === null ? v : max ? Math.max(e, v) : Math.min(e, v); } out[i] = e; }
  return out;
}
const sub = (a: S, b: S): S => a.map((v, i) => (v === null || b[i] === null ? null : v - (b[i] as number)));

export const sma = (x: S, p: number) => onValid(x, (v) => rollMean(v, p));
export const ema = (x: S, p: number) => onValid(x, (v) => emaCore(v, p, 2 / (p + 1)));
export const wilder = (x: S, p: number) => onValid(x, (v) => emaCore(v, p, 1 / p));
export function wma(x: S, p: number): S {
  return onValid(x, (v) => { const out = nn(v.length); const den = (p * (p + 1)) / 2; for (let i = p - 1; i < v.length; i++) { let s = 0; for (let k = 0; k < p; k++) s += v[i - p + 1 + k] * (k + 1); out[i] = s / den; } return out; });
}
export function rsi(x: S, p: number): S {
  const n = x.length; const out = nn(n); if (n <= p) return out;
  const g: S = [], l: S = [];
  for (let i = 1; i < n; i++) { const d = (x[i] as number) - (x[i - 1] as number); g.push(d > 0 ? d : 0); l.push(d < 0 ? -d : 0); }
  const ag = wilder(g, p), al = wilder(l, p);
  for (let i = 0; i < g.length; i++) { const a = ag[i], b = al[i]; out[i + 1] = a === null || b === null ? null : b === 0 ? 100 : 100 - 100 / (1 + a / b); }
  return out;
}
export function macd(x: S, f = 12, s = 26, sig = 9) {
  const line = sub(ema(x, f), ema(x, s)); const signal = ema(line, sig);
  return { macd: line, signal, hist: sub(line, signal) };
}
export function trueRange(h: number[], l: number[], c: number[]): S {
  return h.map((hv, i) => (i === 0 ? hv - l[0] : Math.max(hv - l[i], Math.abs(hv - c[i - 1]), Math.abs(l[i] - c[i - 1]))));
}
export const atr = (h: number[], l: number[], c: number[], p: number) => wilder(trueRange(h, l, c), p);
export function bollinger(x: S, p = 20, k = 2) {
  const mid = sma(x, p); const sd = onValid(x, (v) => rollStd(v, p));
  return { upper: mid.map((m, i) => (m === null || sd[i] === null ? null : m + k * (sd[i] as number))), middle: mid, lower: mid.map((m, i) => (m === null || sd[i] === null ? null : m - k * (sd[i] as number))) };
}
export function supertrend(h: number[], l: number[], c: number[], p = 10, mult = 3) {
  const n = c.length; const a = atr(h, l, c, p);
  const st = nn(n), dir = nn(n), fub = nn(n), flb = nn(n);
  const start = firstValid(a);
  for (let i = start; i < n; i++) {
    const hl2 = (h[i] + l[i]) / 2, ub = hl2 + mult * (a[i] as number), lb = hl2 - mult * (a[i] as number);
    if (i === start) { fub[i] = ub; flb[i] = lb; dir[i] = c[i] > hl2 ? 1 : -1; }
    else {
      fub[i] = ub < (fub[i - 1] as number) || c[i - 1] > (fub[i - 1] as number) ? ub : fub[i - 1];
      flb[i] = lb > (flb[i - 1] as number) || c[i - 1] < (flb[i - 1] as number) ? lb : flb[i - 1];
      dir[i] = dir[i - 1] === -1 && c[i] > (fub[i - 1] as number) ? 1 : dir[i - 1] === 1 && c[i] < (flb[i - 1] as number) ? -1 : dir[i - 1];
    }
    st[i] = dir[i] === 1 ? flb[i] : fub[i];
  }
  return { value: st, direction: dir };
}
/** session-anchored VWAP; ``day`` is a day key per bar (resets when it changes) */
export function vwap(h: number[], l: number[], c: number[], v: number[], day: (number | string)[]): S {
  const out = nn(c.length); let pv = 0, vv = 0;
  for (let i = 0; i < c.length; i++) {
    if (i === 0 || day[i] !== day[i - 1]) { pv = 0; vv = 0; }
    pv += ((h[i] + l[i] + c[i]) / 3) * v[i]; vv += v[i];
    out[i] = vv > 0 ? pv / vv : null;
  }
  return out;
}
export function stochastic(h: number[], l: number[], c: number[], k = 14, d = 3, smooth = 3) {
  const hh = rollExt(h, k, true), ll = rollExt(l, k, false);
  const raw: S = c.map((v, i) => (hh[i] === null || ll[i] === null ? null : (hh[i] as number) === (ll[i] as number) ? 50 : (100 * (v - (ll[i] as number))) / ((hh[i] as number) - (ll[i] as number))));
  const kk = sma(raw, smooth); return { k: kk, d: sma(kk, d) };
}
export function donchian(h: number[], l: number[], p = 20) {
  const up = rollExt(h, p, true), lo = rollExt(l, p, false);
  return { upper: up, middle: up.map((u, i) => (u === null || lo[i] === null ? null : (u + (lo[i] as number)) / 2)), lower: lo };
}
export function roc(x: S, p = 12): S { return x.map((v, i) => (i < p || v === null || x[i - p] === null || x[i - p] === 0 ? null : 100 * (v / (x[i - p] as number) - 1))); }
export function adx(h: number[], l: number[], c: number[], p = 14) {
  const n = c.length; const pdm: S = nn(n), mdm: S = nn(n); const tr = trueRange(h, l, c); tr[0] = null;
  for (let i = 1; i < n; i++) { const up = h[i] - h[i - 1], dn = l[i - 1] - l[i]; pdm[i] = up > dn && up > 0 ? up : 0; mdm[i] = dn > up && dn > 0 ? dn : 0; }
  const str = wilder(tr, p), sp = wilder(pdm, p), sm = wilder(mdm, p);
  const pdi = str.map((t, i) => (t === null || !t || sp[i] === null ? null : (100 * (sp[i] as number)) / t));
  const mdi = str.map((t, i) => (t === null || !t || sm[i] === null ? null : (100 * (sm[i] as number)) / t));
  const dx = pdi.map((a, i) => (a === null || mdi[i] === null || a + (mdi[i] as number) === 0 ? null : (100 * Math.abs(a - (mdi[i] as number))) / (a + (mdi[i] as number))));
  return { adx: wilder(dx, p), plus_di: pdi, minus_di: mdi };
}

export interface OHLCV { t: number; o: number; h: number; l: number; c: number; v: number }

/** Compute the chart overlay specs ("ema:20", "bb:20:2", ...) the way the API's /market/bars did. */
export function computeSpecs(bars: OHLCV[], specs: string[], tz = "UTC"): Record<string, Record<string, S>> {
  const out: Record<string, Record<string, S>> = {};
  if (!bars.length) return out;
  const c = bars.map((b) => b.c), h = bars.map((b) => b.h), l = bars.map((b) => b.l), v = bars.map((b) => b.v);
  const int = (p: string[], i: number, d: number) => { const x = parseInt(p[i] ?? "", 10); return Number.isFinite(x) ? Math.max(1, Math.min(500, x)) : d; };
  const flt = (p: string[], i: number, d: number) => { const x = parseFloat(p[i] ?? ""); return Number.isFinite(x) ? Math.max(0.1, Math.min(10, x)) : d; };
  const dayKey = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" });
  for (const spec of [...new Set(specs.map((s) => s.trim().toLowerCase()).filter(Boolean))].slice(0, 8)) {
    const p = spec.split(":"); const n = p[0];
    if (n === "ema") out[spec] = { value: ema(c, int(p, 1, 20)) };
    else if (n === "sma") out[spec] = { value: sma(c, int(p, 1, 50)) };
    else if (n === "rsi") out[spec] = { value: rsi(c, int(p, 1, 14)) };
    else if (n === "macd") out[spec] = macd(c, int(p, 1, 12), int(p, 2, 26), int(p, 3, 9));
    else if (n === "bb" || n === "bollinger") out[spec] = bollinger(c, int(p, 1, 20), flt(p, 2, 2));
    else if (n === "supertrend") out[spec] = supertrend(h, l, c, int(p, 1, 10), flt(p, 2, 3));
    else if (n === "vwap") {
      if (v.reduce((a, b) => a + b, 0) <= 0) continue;   // no volume from the source: VWAP is undefined, so it is omitted
      out[spec] = { value: vwap(h, l, c, v, bars.map((b) => dayKey.format(new Date(b.t * 1000)))) };
    }
  }
  return out;
}
