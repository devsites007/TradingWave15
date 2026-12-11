"use client";
/* WaveAI keyless chain for the static site. Works with no API keys and with the TradingWave API asleep.
   Priority (automatic failover on rate-limit, quota, timeout or error):
     1. TradingWave API gateway on Render (Gemini -> Groq -> OpenRouter -> Cerebras -> Mistral -> GitHub Models), when awake and signed in
     2. Pollinations text API (keyless, CORS-enabled, ~1 reply / 45 s per visitor IP)
     3. LLM7 (keyless free tier, CORS-enabled, per-IP token allowance)
     4. Built-in educational answers (no network) — always available
   Guardrails run before and after every model: education only, no buy/sell/hold calls, no price targets or predictions,
   no return promises, no live orders; every reply carries the SEBI-style disclaimer and names the provider that answered. */
import { noteHealth } from "./data-source";

export const DISCLAIMER = "Educational information only — not investment advice or a recommendation to buy, sell or hold any security. TradingWave is not a SEBI-registered investment adviser or research analyst. Markets carry risk; past or simulated performance does not guarantee future results.";

export const LLM_CHAIN = [
  { id: "render", label: "TradingWave API gateway (Gemini → Groq → OpenRouter → Cerebras → Mistral → GitHub Models)", keyless: false },
  { id: "pollinations", label: "Pollinations (keyless)", keyless: true },
  { id: "llm7", label: "LLM7 (keyless free tier)", keyless: true },
  { id: "local", label: "Built-in educational answers (offline)", keyless: true },
] as const;
export type ProviderId = (typeof LLM_CHAIN)[number]["id"];

const SYSTEM = `You are WaveAI, the educational assistant of TradingWave, an India-first market-intelligence and algorithmic-trading education platform.
Rules you must always follow:
- Education and factual information only. Explain concepts, indicators, strategy logic, risk management, market structure (NSE, BSE, F&O, MCX, SEBI rules) and how to backtest or paper-trade an idea.
- Never recommend buying, selling or holding any specific security, never give price targets, forecasts or "will it go up" opinions, and never promise or estimate returns. If asked, decline briefly and offer an educational alternative (how to analyse it, which indicators people use, how to backtest a rule).
- Never claim you can place orders or access the user's broker account. Live trading is locked on TradingWave.
- When the user describes a trading idea, restate it as precise, testable rules (entry, exit, stop-loss, position sizing, timeframe) and suggest backtesting it on TradingWave's Backtest lab and rehearsing it in Paper trading.
- Use the market snapshot below only for factual descriptions of levels and moves, always citing its time and that it is delayed. Do not extrapolate it.
- Be concise, structured (short paragraphs or bullet points), and use INR and Indian conventions where relevant.`;

const ADVICE = /\b(should i (buy|sell|hold|invest|short)|is it (a )?(good|right) time to (buy|sell|invest)|which (stock|share|coin|fund)s? (should|to) (i )?(buy|invest)|(buy|sell) or (hold|sell|buy)|recommend (me )?(a |some )?(stock|share|coin|fund)|best (stock|share|coin)s? to (buy|invest)|tips? for tomorrow|intraday tips?|multibagger)\b/i;
const PREDICT = /\b(price target|target price|will .{1,40} (go up|go down|rise|fall|crash|rally|hit|reach)|predict(ion)?|forecast (the )?(price|nifty|sensex)|where will .{1,30} (be|close|go)|tomorrow'?s? (price|level|move))\b/i;
const RETURNS = /\b(guarantee(d)?( returns?| profit)?|assured returns?|double my money|how much (can|will) i (earn|make)|\d+\s?% (monthly|per month|daily|a month) returns?|risk[- ]free profit)\b/i;
const LIVE = /\b(place (an |the )?order|execute (a )?trade|buy it for me|sell it for me|connect my broker and (buy|sell)|go live)\b/i;
const OUT_BAD = /\b(you should (buy|sell|short)|i recommend (buying|selling)|strong buy|target (price )?of ₹?\d|guaranteed (returns?|profit))/i;

export function guardCategory(text: string): "advice" | "returns" | "live" | null {
  if (LIVE.test(text)) return "live";
  if (RETURNS.test(text)) return "returns";
  if (ADVICE.test(text) || PREDICT.test(text)) return "advice";
  return null;
}
export const REFUSAL: Record<"advice" | "returns" | "live", string> = {
  advice: "I can't tell you what to buy, sell or hold, or predict where a price will go — that would be investment advice, which only a SEBI-registered adviser or research analyst may give.\n\nWhat I can do:\n- explain how traders **analyse** a stock or index (trend, momentum, volatility, valuation basics),\n- turn your idea into **testable rules** and show you how to **backtest** it on real historical data in the Backtest lab,\n- help you rehearse it in **Paper trading** with virtual money.\n\nTell me the idea you have in mind and I'll help you structure it.",
  returns: "No one can promise or reliably estimate returns, and TradingWave never does. Results from backtests and paper trading are simulations and don't guarantee future performance.\n\nI can help you understand **risk** instead: drawdowns, position sizing, stop-losses, and how to read a backtest's CAGR, Sharpe ratio and maximum drawdown honestly.",
  live: "WaveAI can't place orders — live trading is locked on TradingWave, and no AI action can reach a broker. You can rehearse the trade in **Paper trading** (virtual money, real delayed prices) or **backtest** the rule first.",
};

export interface FreeReply { text: string; provider: ProviderId; providerLabel: string; model: string | null; refused: boolean; tried: string[] }

const COOL_KEY = "tw.waveai.cooldown";
function cooldown(): Record<string, number> { try { return JSON.parse(localStorage.getItem(COOL_KEY) || "{}"); } catch { return {}; } }
function setCooldown(id: string, sec: number) { try { const c = cooldown(); c[id] = Date.now() + sec * 1000; localStorage.setItem(COOL_KEY, JSON.stringify(c)); } catch { /* ignore */ } }
export function cooldownLeft(id: string) { const t = cooldown()[id]; return t ? Math.max(0, Math.round((t - Date.now()) / 1000)) : 0; }

async function post(url: string, body: unknown, ms = 45000, headers: Record<string, string> = {}) {
  const ctl = new AbortController(); const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { method: "POST", headers: { "Content-Type": "application/json", ...headers }, body: JSON.stringify(body), signal: ctl.signal }); }
  finally { clearTimeout(t); }
}
const retryAfter = (r: Response, j: unknown, d: number) => {
  const h = Number(r.headers.get("retry-after")); if (Number.isFinite(h) && h > 0) return h;
  const m = JSON.stringify(j ?? "").match(/retry (?:after|in) (\d+)\s*s/i); return m ? Number(m[1]) : d;
};

type Msg = { role: "system" | "user" | "assistant"; content: string };
async function openaiCompat(id: "pollinations" | "llm7", msgs: Msg[]): Promise<{ text: string; model: string }> {
  const cfg = id === "pollinations"
    ? { url: "https://text.pollinations.ai/openai", models: ["openai"], label: "Pollinations" }
    : { url: "https://api.llm7.io/v1/chat/completions", models: ["default", "fast"], label: "LLM7" };
  let last: Error | null = null;
  for (const model of cfg.models) {
    const t0 = performance.now();
    const r = await post(cfg.url, { model, messages: msgs, temperature: 0.4, max_tokens: 900, ...(id === "pollinations" ? { referrer: "tradingwave", private: true } : {}) });
    let j: { choices?: { message?: { content?: string } }[]; model?: string; error?: unknown } | null = null;
    try { j = await r.json(); } catch { j = null; }
    if (r.status === 402 || r.status === 429) { setCooldown(id, retryAfter(r, j, id === "pollinations" ? 45 : 600)); noteHealth(`llm:${id}`, cfg.label, false, null, `rate-limited (HTTP ${r.status})`); throw new Error(`rate-limited (HTTP ${r.status})`); }
    const text = j?.choices?.[0]?.message?.content?.trim();
    if (r.ok && text) { noteHealth(`llm:${id}`, cfg.label, true, Math.round(performance.now() - t0)); return { text, model: j?.model ?? model }; }
    last = new Error(`HTTP ${r.status}`);
    noteHealth(`llm:${id}`, cfg.label, false, null, last.message);
  }
  throw last ?? new Error("no reply");
}

/* -------------------------------------------------------------- offline answers */
const GLOSSARY: [RegExp, string][] = [
  [/\brsi\b|relative strength/i, "**RSI (Relative Strength Index)** measures the speed of recent price changes on a 0–100 scale (Wilder, usually 14 periods). Readings above 70 are often called *overbought* and below 30 *oversold* — but in strong trends RSI can stay extreme for a long time, so traders usually combine it with trend filters. In TradingWave you can test, for example, *buy when RSI(14) < 30, exit when RSI(14) > 60* in the Backtest lab."],
  [/\bmacd\b/i, "**MACD** is the difference between a 12- and 26-period EMA; its 9-period EMA is the *signal line* and the gap between them is the *histogram*. A MACD cross above the signal line is a common momentum trigger. It lags price, so it works better in trending markets than in ranges."],
  [/supertrend/i, "**Supertrend** plots a trailing line at a multiple of ATR (commonly 10, 3) below price in an uptrend and above it in a downtrend. A close through the line flips the trend. It is popular for trend-following and as a trailing stop."],
  [/bollinger/i, "**Bollinger Bands** are a moving average (usually 20) with bands two standard deviations above and below. Narrow bands mean low volatility; closes outside the bands are used either as breakout signals or, in ranges, as mean-reversion signals."],
  [/\bvwap\b/i, "**VWAP** (volume-weighted average price) is the average price weighted by volume, reset each session. Intraday traders use it as a fair-value reference: price above VWAP suggests buyers in control for the day, below suggests sellers."],
  [/\bema\b|\bsma\b|moving average/i, "A **moving average** smooths price: the SMA weights every bar equally, the EMA weights recent bars more. Crossovers (e.g. EMA 9 crossing EMA 21) are a classic trend signal; the trade-off is lag versus noise."],
  [/stop[- ]?loss|position siz|risk manage/i, "**Risk management** basics: decide the maximum you will lose per trade (often 0.5–2% of capital), place the stop where the idea is proven wrong, and size the position so that *entry − stop × quantity ≈ that amount*. Track maximum drawdown, not just returns."],
  [/backtest/i, "A **backtest** replays your rules on historical bars. On TradingWave the engine signals on a bar's close and fills on the next bar's open with slippage and Indian charges (STT, exchange fees, GST, stamp duty). Watch for overfitting, look-ahead bias and too few trades."],
  [/option|call|put|f&o|futures/i, "**Futures and options** are leveraged derivatives. NSE index options are European-style and cash-settled. SEBI studies found most individual F&O traders lose money, so understand margin, lot sizes and the risk of losses larger than the premium for option sellers before trading."],
  [/nifty|sensex/i, "**NIFTY 50** (NSE) and **SENSEX** (BSE, 30 stocks) are free-float market-cap-weighted indices of large Indian companies. TradingWave shows both with delayed (~15 min) data, their constituents' moves and real candles on the Markets page."],
];
function localAnswer(q: string): string {
  const hit = GLOSSARY.find(([rx]) => rx.test(q));
  return (hit ? hit[1] : "I'm answering from WaveAI's built-in notes because every online model in the chain is busy or rate-limited right now (they reset within a minute or two).\n\nI can explain indicators (RSI, MACD, Supertrend, Bollinger Bands, VWAP, moving averages), risk management, how backtesting works, F&O basics and how NIFTY 50 and SENSEX are built. Ask about any of those, or try again shortly for a full AI answer.")
    + "\n\nTry it on real data: **Backtest lab** (historical candles) and **Paper trading** (virtual money, delayed prices).";
}

/* -------------------------------------------------------------- main */
export async function askWaveAI(message: string, history: { role: "user" | "assistant"; content: string }[], marketContext: string, opts: { renderChat?: () => Promise<{ text: string; provider: string | null; model: string | null } | null> } = {}): Promise<FreeReply> {
  const tried: string[] = [];
  const cat = guardCategory(message);
  if (cat) return { text: `${REFUSAL[cat]}\n\n_${DISCLAIMER}_`, provider: "local", providerLabel: "TradingWave guardrails", model: null, refused: true, tried: ["guardrail"] };
  const finish = (text: string, provider: ProviderId, label: string, model: string | null): FreeReply => {
    if (OUT_BAD.test(text)) return { text: `${REFUSAL.advice}\n\n_${DISCLAIMER}_`, provider, providerLabel: `${label} (reply withheld by guardrails)`, model, refused: true, tried };
    return { text: `${text}\n\n_${DISCLAIMER}_`, provider, providerLabel: label, model, refused: false, tried };
  };
  if (opts.renderChat) {
    try { const r = await opts.renderChat(); if (r?.text) { tried.push("render:ok"); return finish(r.text, "render", `TradingWave API · ${r.provider ?? "gateway"}`, r.model); } tried.push("render:no-llm"); }
    catch (e) { tried.push(`render:${e instanceof Error ? e.message : "error"}`); }
  }
  const msgs: Msg[] = [{ role: "system", content: `${SYSTEM}\n\nMarket snapshot (delayed, for factual context only):\n${marketContext || "unavailable"}` },
    ...history.slice(-8).map((h) => ({ role: h.role, content: h.content.slice(0, 2000) }) as Msg), { role: "user", content: message.slice(0, 4000) }];
  for (const id of ["pollinations", "llm7"] as const) {
    const left = cooldownLeft(id);
    if (left > 0) { tried.push(`${id}:cooldown ${left}s`); continue; }
    try { const r = await openaiCompat(id, msgs); tried.push(`${id}:ok`); return finish(r.text, id, id === "pollinations" ? "Pollinations" : "LLM7", r.model); }
    catch (e) { tried.push(`${id}:${e instanceof Error ? e.message : "error"}`); if (!cooldownLeft(id)) setCooldown(id, 60); }
  }
  tried.push("local:ok");
  return finish(localAnswer(message), "local", "Built-in educational answers (offline)", null);
}

export async function probeLlm() {
  const t = async (id: string, label: string, url: string) => {
    const t0 = performance.now();
    try { const r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status}`); noteHealth(id, label, true, Math.round(performance.now() - t0)); }
    catch (e) { noteHealth(id, label, false, null, e instanceof Error ? e.message : String(e)); }
  };
  await Promise.all([t("llm:pollinations", "Pollinations", "https://text.pollinations.ai/models"), t("llm:llm7", "LLM7", "https://api.llm7.io/v1/models")]);
}
