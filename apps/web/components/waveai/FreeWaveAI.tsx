"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowUp, Bot, Cpu, Info, Loader2, ShieldCheck, Trash2, User } from "lucide-react";
import { cn } from "@/lib/format";
import { loadSnapshot } from "@/lib/market";
import { askWaveAI, cooldownLeft, DISCLAIMER, LLM_CHAIN, type FreeReply } from "@/lib/waveai-free";
import { Markdown } from "./Markdown";

type Msg = { id: number; role: "user" | "assistant"; text: string; meta?: FreeReply };
const KEY = "tw.waveai.free.v1";
const STARTERS = [
  "Explain RSI and how traders use it, in simple terms",
  "Turn this into testable rules: buy NIFTY when the 20 EMA crosses above the 50 EMA, exit on the reverse cross",
  "How do I read a backtest's maximum drawdown and Sharpe ratio?",
  "What moved Indian markets today? Use the snapshot only.",
  "What are the risks of trading index options as a beginner?",
];
const IDS = ["NIFTY50", "SENSEX", "BANKNIFTY", "INDIAVIX", "USDINR", "GOLD", "WTI", "SPX", "BTCUSD"];

async function marketContext(): Promise<string> {
  try {
    const s = await loadSnapshot();
    const lines = IDS.map((id) => s.quotes[id]).filter((q) => q && q.price !== null).map((q) => `${q.short}: ${q.price} (${q.change_pct !== null ? (q.change_pct >= 0 ? "+" : "") + q.change_pct.toFixed(2) + "%" : "n/a"} ${q.change_basis ?? ""}; ${q.status}; ${q.source})`);
    const st = Object.values(s.quotes).filter((q) => q.group === "india_stock" && q.change_pct !== null).sort((a, b) => (b.change_pct ?? 0) - (a.change_pct ?? 0));
    const top = st.slice(0, 3).map((q) => `${q.short} ${q.change_pct!.toFixed(2)}%`).join(", "), bot = st.slice(-3).reverse().map((q) => `${q.short} ${q.change_pct!.toFixed(2)}%`).join(", ");
    return `As of ${new Date(s.generated_at * 1000).toLocaleString("en-IN", { timeZone: "Asia/Kolkata" })} IST (delayed):\n${lines.join("\n")}\nNIFTY 50 top gainers: ${top}. Top losers: ${bot}.`;
  } catch { return ""; }
}

/** WaveAI on the static site: keyless model chain with guardrails. Used when signed out or when the API is asleep. */
export function FreeWaveAI({ renderChat, note }: { renderChat?: (message: string, history: { role: "user" | "assistant"; content: string }[]) => Promise<{ text: string; provider: string | null; model: string | null } | null>; note?: string }) {
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [, tick] = useState(0);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => { try { setMsgs(JSON.parse(sessionStorage.getItem(KEY) || "[]")); } catch { /* ignore */ } }, []);
  useEffect(() => { try { sessionStorage.setItem(KEY, JSON.stringify(msgs.slice(-30))); } catch { /* ignore */ } end.current?.scrollIntoView({ behavior: "smooth", block: "end" }); }, [msgs]);
  useEffect(() => { const t = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(t); }, []);

  const send = async (text: string) => {
    const m = text.trim(); if (!m || busy) return;
    const history = msgs.map((x) => ({ role: x.role, content: x.text.replace(DISCLAIMER, "").trim() }));
    setMsgs((s) => [...s, { id: Date.now(), role: "user", text: m }]); setInput(""); setBusy(true);
    try {
      const ctx = await marketContext();
      const r = await askWaveAI(m, history, ctx, renderChat ? { renderChat: () => renderChat(m, history) } : {});
      setMsgs((s) => [...s, { id: Date.now() + 1, role: "assistant", text: r.text, meta: r }]);
    } finally { setBusy(false); }
  };
  const pc = cooldownLeft("pollinations");

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_300px]">
      <div className="panel flex min-h-[560px] flex-col overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 border-b border-line/60 px-4 py-3">
          <Bot size={16} className="text-accent" /><span className="text-sm font-semibold">WaveAI</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-accent/40 bg-accent/10 px-2.5 py-0.5 text-[11px] font-medium text-accent"><Cpu size={11} /> Free model chain · no key needed</span>
          {msgs.length > 0 && <button onClick={() => setMsgs([])} className="ml-auto inline-flex items-center gap-1 text-xs text-subtle hover:text-fg"><Trash2 size={12} /> Clear</button>}
        </div>
        <div className="flex-1 space-y-4 overflow-y-auto p-4" aria-live="polite">
          {!msgs.length && (
            <div className="mx-auto max-w-xl py-8 text-center">
              <h2 className="text-xl font-semibold tracking-tight">Learn markets. Structure ideas. Test them.</h2>
              <p className="mt-2 text-sm text-muted">Ask about indicators, risk, F&amp;O basics or today&apos;s market moves (from TradingWave&apos;s delayed snapshot). WaveAI explains and structures — it never tells you what to buy or sell.</p>
              <div className="mt-6 grid gap-2 text-left">{STARTERS.map((s) => <button key={s} onClick={() => send(s)} className="rounded-xl border border-line/70 bg-surface/60 px-3.5 py-2.5 text-sm text-muted transition hover:border-accent/50 hover:text-fg">{s}</button>)}</div>
            </div>
          )}
          {msgs.map((m) => (
            <div key={m.id} className={cn("flex gap-3", m.role === "user" && "flex-row-reverse")}>
              <span className={cn("grid h-8 w-8 shrink-0 place-items-center rounded-lg border", m.role === "user" ? "border-line bg-raised" : "border-accent/40 bg-accent/10 text-accent")}>{m.role === "user" ? <User size={14} /> : <Bot size={14} />}</span>
              <div className={cn("min-w-0 max-w-[85%] rounded-2xl px-4 py-3 text-sm leading-relaxed", m.role === "user" ? "bg-accent/15" : "border border-line/60 bg-surface/70")}>
                {m.role === "assistant" ? <Markdown text={m.text} /> : <p className="whitespace-pre-wrap">{m.text}</p>}
                {m.meta && <div className="mt-2 flex flex-wrap items-center gap-1.5 border-t border-line/50 pt-2 text-[10.5px] text-subtle">
                  <span className={cn("rounded-full border px-2 py-0.5 font-medium", m.meta.refused ? "border-warn/40 text-warn" : "border-accent/40 text-accent")}>Answered by {m.meta.providerLabel}{m.meta.model ? ` · ${m.meta.model}` : ""}</span>
                  <span title={m.meta.tried.join(" → ")}>chain: {m.meta.tried.join(" → ")}</span>
                </div>}
              </div>
            </div>
          ))}
          {busy && <div className="flex items-center gap-2 text-xs text-muted"><Loader2 size={14} className="animate-spin" /> Thinking… trying the next free model if one is busy.</div>}
          <div ref={end} />
        </div>
        <form onSubmit={(e) => { e.preventDefault(); send(input); }} className="border-t border-line/60 p-3">
          <div className="flex items-end gap-2">
            <label htmlFor="wa-in" className="sr-only">Message WaveAI</label>
            <textarea id="wa-in" rows={2} value={input} onChange={(e) => setInput(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input); } }}
              placeholder="Ask about a concept, or describe a strategy idea to structure…" className="input min-h-[44px] flex-1 resize-none py-2.5" maxLength={4000} />
            <button disabled={busy || !input.trim()} className="btn-primary h-11 w-11 !p-0" aria-label="Send"><ArrowUp size={16} /></button>
          </div>
          <p className="mt-2 text-[10.5px] text-subtle">{DISCLAIMER}</p>
        </form>
      </div>
      <aside className="space-y-3 text-[12px]">
        <div className="panel p-4">
          <div className="mb-2 flex items-center gap-1.5 font-semibold"><Cpu size={13} className="text-accent" /> Model chain (automatic failover)</div>
          <ol className="space-y-1.5 text-muted">{LLM_CHAIN.map((p, i) => (
            <li key={p.id} className="flex gap-2"><span className="num text-subtle">{i + 1}.</span><span>{p.label}{p.id === "render" && !renderChat ? " — sign in & API awake" : ""}{p.id === "pollinations" && pc > 0 ? ` — cooling down ${pc}s` : ""}</span></li>
          ))}</ol>
          {note && <p className="mt-2 text-[11px] text-subtle">{note}</p>}
        </div>
        <div className="panel p-4">
          <div className="mb-2 flex items-center gap-1.5 font-semibold"><ShieldCheck size={13} className="text-accent" /> Guardrails</div>
          <ul className="space-y-1.5 text-muted">
            <li>Education only — no buy/sell/hold calls, price targets or predictions</li>
            <li>No return promises; simulated results are labelled as such</li>
            <li>Cannot place orders — live trading is locked</li>
            <li>Replies that break these rules are withheld</li>
          </ul>
        </div>
        <div className="panel p-4 text-muted"><Info size={13} className="mb-1 text-accent" />Test what you learn: <Link href="/app/backtest" className="text-accent hover:underline">Backtest lab</Link> on real history, then <Link href="/app/paper" className="text-accent hover:underline">Paper trading</Link> with virtual money.</div>
      </aside>
    </div>
  );
}
