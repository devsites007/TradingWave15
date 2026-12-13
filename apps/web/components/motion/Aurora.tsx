import { cn } from "@/lib/format";

/** GPU-cheap aurora: three pre-softened radial gradients drifting on transform/opacity only (no blur filter,
    no canvas, no JS). Static on small screens and for prefers-reduced-motion. Purely decorative. */
export function Aurora({ className }: { className?: string }) {
  return (
    <div className={cn("aurora pointer-events-none absolute inset-0 overflow-hidden", className)} aria-hidden>
      <span className="aurora-a" /><span className="aurora-b" /><span className="aurora-c" />
    </div>
  );
}
