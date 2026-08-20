import { HTMLAttributes, ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";

// The design system's signature section-label pattern: pill, dot, uppercase mono.
export function SectionLabel({ children, pulse = false }: { children: ReactNode; pulse?: boolean }) {
  return (
    <div className="inline-flex items-center gap-3 rounded-full border border-accent/30 bg-accent/5 px-5 py-2">
      <span className={cn("h-2 w-2 rounded-full bg-accent", pulse && "animate-pulse-dot")} />
      <span className="font-mono text-xs uppercase tracking-[0.15em] text-accent">{children}</span>
    </div>
  );
}

const badgeVariants = cva("inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium", {
  variants: {
    tone: {
      neutral: "bg-muted text-muted-foreground",
      accent: "bg-accent/10 text-accent",
      success: "bg-emerald-50 text-emerald-700",
      warning: "bg-amber-50 text-amber-700",
      danger: "bg-red-50 text-red-700",
    },
  },
  defaultVariants: { tone: "neutral" },
});

export interface BadgeProps extends HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export function Badge({ className, tone, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ tone }), className)} {...props} />;
}

const STATUS_TONE: Record<string, BadgeProps["tone"]> = {
  HELD: "warning",
  CONFIRMED: "success",
  COMPLETED: "accent",
  CANCELLED: "danger",
  CANCELLED_BY_LEAVE: "danger",
  EXPIRED: "neutral",
};

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONE[status] ?? "neutral"}>{status.replace(/_/g, " ")}</Badge>;
}

const URGENCY_TONE: Record<string, BadgeProps["tone"]> = {
  High: "danger",
  Medium: "warning",
  Low: "success",
  Unknown: "neutral",
};

export function UrgencyBadge({ urgency }: { urgency: string }) {
  return <Badge tone={URGENCY_TONE[urgency] ?? "neutral"}>{urgency} urgency</Badge>;
}
