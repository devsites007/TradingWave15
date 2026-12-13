"use client";
import { useEffect, useState } from "react";

let hydrated = false;

/** Page transition for client-side navigations: content fades and rises 8px in (CSS `.route-in`, no
    animation library). Skipped on the first, server-rendered load so it never delays first paint or LCP
    and never mismatches hydration. `backwards` fill leaves no transform behind afterwards. */
export function RouteFade({ children, className }: { children: React.ReactNode; className?: string }) {
  const [animate] = useState(() => hydrated);
  useEffect(() => { hydrated = true; }, []);
  return <div className={[animate ? "route-in" : "", className ?? ""].join(" ").trim() || undefined}>{children}</div>;
}
