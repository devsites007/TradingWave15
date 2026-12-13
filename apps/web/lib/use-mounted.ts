"use client";
import { useSyncExternalStore } from "react";

const noop = () => () => {};
/** false during the static (server) render and the hydration pass, true afterwards.
 *  Use it to gate anything that depends on the clock, the browser's time zone or locale,
 *  so the HTML built at deploy time always matches the first client render (no React #418). */
export function useMounted(): boolean {
  return useSyncExternalStore(noop, () => true, () => false);
}
