"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/api";
import { cn } from "@/lib/format";

type S = "checking" | "online" | "down";

/** Live status of the TradingWave platform API, from a real /health request (re-checked every 20 s while it is not answering). */
export function ServerStatus({ className = "" }: { className?: string }) {
  const [s, setS] = useState<S>("checking");
  useEffect(() => {
    let stop = false, t: ReturnType<typeof setTimeout> | null = null;
    const check = async () => {
      try { const h = await api.health(); if (!stop) setS(h && h.status === "ok" ? "online" : "down"); }
      catch { if (!stop) setS("down"); }
      if (!stop) t = setTimeout(check, 20000);
    };
    check();
    return () => { stop = true; if (t) clearTimeout(t); };
  }, []);
  const label = s === "checking" ? "Connecting to the TradingWave server…" : s === "online" ? "Server online" : "Server not reachable from this browser right now — sign-in can't complete until it answers. Re-checking every 20 s.";
  return (
    <div role="status" aria-live="polite" className={cn("flex items-start gap-2 rounded-lg border px-3 py-2 text-xs", s === "online" ? "border-up/40 text-muted" : s === "down" ? "border-warn/40 bg-warn/10 text-fg" : "border-line text-muted", className)}>
      <span className={cn("mt-1 h-2 w-2 shrink-0 rounded-full", s === "online" ? "bg-up" : s === "down" ? "bg-warn" : "animate-pulse bg-subtle")} aria-hidden />
      <span>{label}</span>
    </div>
  );
}
