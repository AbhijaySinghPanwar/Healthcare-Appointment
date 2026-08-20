import { ComponentType, ReactNode } from "react";
import { cn } from "../../lib/cn";
import { AlertIcon, InboxIcon } from "./Icons";

type IconType = ComponentType<{ className?: string }>;

/** Neutral placeholder block used while data is in flight. */
export function Skeleton({ className }: { className?: string }) {
  return <div className={cn("animate-pulse rounded-lg bg-muted", className)} />;
}

/**
 * Standard loading treatment. Rows of skeletons read as "content is coming"
 * far better than a bare "Loading..." string, and keeps layout height stable
 * so the page doesn't jump when data lands.
 */
export function LoadingState({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4", className)} role="status" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rounded-2xl border border-border bg-card p-6">
          <Skeleton className="h-4 w-1/3" />
          <Skeleton className="mt-3 h-3 w-1/2" />
          <Skeleton className="mt-4 h-6 w-24" />
        </div>
      ))}
    </div>
  );
}

export function EmptyState({
  icon: Icon = InboxIcon,
  title,
  description,
  action,
}: {
  icon?: IconType;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed border-border bg-card/60 px-6 py-16 text-center">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-muted">
        <Icon className="h-6 w-6 text-muted-foreground" />
      </div>
      <p className="mt-4 font-semibold text-foreground">{title}</p>
      {description && <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{description}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function ErrorState({ title = "Something went wrong", message, action }: { title?: string; message?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-red-200 bg-red-50/50 px-6 py-14 text-center" role="alert">
      <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-red-100">
        <AlertIcon className="h-6 w-6 text-red-600" />
      </div>
      <p className="mt-4 font-semibold text-foreground">{title}</p>
      {message && <p className="mt-1.5 max-w-sm text-sm text-muted-foreground">{message}</p>}
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
