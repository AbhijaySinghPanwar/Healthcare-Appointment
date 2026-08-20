import { ComponentType } from "react";
import { cn } from "../../lib/cn";

type IconType = ComponentType<{ className?: string }>;

/**
 * Dashboard summary tile. `accent` promotes one tile per group to the gradient
 * icon treatment — used sparingly so the grid keeps a clear focal point rather
 * than turning uniformly blue.
 */
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  accent = false,
  className,
}: {
  label: string;
  value: number | string;
  hint?: string;
  icon?: IconType;
  accent?: boolean;
  className?: string;
}) {
  return (
    <div
      className={cn(
        "rounded-2xl border border-border bg-card p-5 shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:shadow-lg",
        className
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">{label}</p>
        {Icon && (
          <span
            className={cn(
              "flex h-9 w-9 shrink-0 items-center justify-center rounded-xl",
              accent ? "bg-accent-gradient text-accent-foreground shadow-accent" : "bg-muted text-muted-foreground"
            )}
          >
            <Icon className="h-4 w-4" />
          </span>
        )}
      </div>
      <p className="mt-3 font-display text-3xl leading-none text-foreground">{value}</p>
      {hint && <p className="mt-2 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
}
