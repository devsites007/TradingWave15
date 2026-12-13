"use client";
/* Static market-data snapshots published by the "Market data" GitHub Actions workflow to the repository's `data` branch.
   Read through a CDN chain that fails over automatically: raw.githubusercontent.com -> jsDelivr. */
import { useSyncExternalStore } from "react";

export const DATA_REPO = (process.env.NEXT_PUBLIC_DATA_REPO || "devsites007/TradingWave15").replace(/^\/+|\/+$/g, "");
export const DATA_BRANCH = process.env.NEXT_PUBLIC_DATA_BRANCH || "data";
export const DATA_BASES: { id: string; label: string; base: string }[] = [
  { id: "raw", label: "GitHub raw (data branch)", base: `https://raw.githubusercontent.com/${DATA_REPO}/${DATA_BRANCH}/v1` },
  { id: "jsdelivr", label: "jsDelivr CDN mirror", base: `https://cdn.jsdelivr.net/gh/${DATA_REPO}@${DATA_BRANCH}/v1` },
];

export interface SourceHealth { id: string; label: string; ok: number; fail: number; last_ok: number | null; last_error: string | null; last_ms: number | null; state: "unknown" | "up" | "down" }
const health = new Map<string, SourceHealth>();
const hl = new Set<() => void>();
let hv = 0;
export function noteHealth(id: string, label: string, ok: boolean, ms: number | null, err?: string) {
  const h = health.get(id) ?? { id, label, ok: 0, fail: 0, last_ok: null, last_error: null, last_ms: null, state: "unknown" as const };
  if (ok) { h.ok++; h.last_ok = Date.now(); h.state = "up"; } else { h.fail++; h.last_error = err ?? "error"; h.state = h.last_ok && Date.now() - h.last_ok < 120000 ? "up" : "down"; }
  h.last_ms = ms;
  health.set(id, { ...h }); hv++; hl.forEach((l) => l());
}
export function useSourceHealth(): SourceHealth[] {
  const v = useSyncExternalStore((l) => { hl.add(l); return () => { hl.delete(l); }; }, () => hv, () => -1);
  return v === -1 ? [] : [...health.values()];   // -1 = server/hydration snapshot: render no rows
}

const cache = new Map<string, { at: number; data: unknown }>();
const inflight = new Map<string, Promise<unknown>>();
let preferred = 0;   // index of the base that answered last

async function timed(url: string, ms: number): Promise<Response> {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), ms);
  try { return await fetch(url, { signal: ctl.signal, cache: "no-cache" }); } finally { clearTimeout(t); }
}

/** Fetch a JSON file from the data branch (path relative to v1/), trying each CDN in turn. */
export async function dataGet<T>(path: string, maxAgeMs = 60000): Promise<T> {
  const hit = cache.get(path);
  if (hit && Date.now() - hit.at < maxAgeMs) return hit.data as T;
  const running = inflight.get(path);
  if (running) return running as Promise<T>;
  const p = (async () => {
    const order = [...DATA_BASES.keys()].sort((a, b) => (a === preferred ? -1 : b === preferred ? 1 : a - b));
    let lastErr: unknown = null;
    for (const i of order) {
      const b = DATA_BASES[i];
      const t0 = performance.now();
      try {
        // 2-minute bucket: shares CDN caches between visitors while staying fresh
        const r = await timed(`${b.base}/${path}?b=${Math.floor(Date.now() / 120000)}`, 12000);
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        const data = await r.json();
        noteHealth(`cdn:${b.id}`, b.label, true, Math.round(performance.now() - t0));
        preferred = i;
        cache.set(path, { at: Date.now(), data });
        return data;
      } catch (e) {
        lastErr = e;
        noteHealth(`cdn:${b.id}`, b.label, false, Math.round(performance.now() - t0), e instanceof Error ? e.message : String(e));
      }
    }
    if (hit) return hit.data;   // keep the last good copy; callers label it by its own timestamps
    throw lastErr ?? new Error("data unavailable");
  })();
  inflight.set(path, p);
  try { return (await p) as T; } finally { inflight.delete(path); }
}

export const fileId = (id: string) => id.replace(":", "__").replace(/&/g, "AND").replace(/[^A-Za-z0-9_-]/g, "_");
