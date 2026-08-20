import { ReactNode } from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "../../lib/cn";
import { AlertIcon, CheckCircleIcon, InboxIcon } from "./Icons";

const alertVariants = cva("flex items-start gap-3 rounded-xl border px-4 py-3 text-sm", {
  variants: {
    tone: {
      info: "border-accent/25 bg-accent/5 text-foreground",
      success: "border-emerald-200 bg-emerald-50 text-emerald-800",
      error: "border-red-200 bg-red-50 text-red-700",
    },
  },
  defaultVariants: { tone: "info" },
});

const TONE_ICON = {
  info: InboxIcon,
  success: CheckCircleIcon,
  error: AlertIcon,
} as const;

export interface AlertProps extends VariantProps<typeof alertVariants> {
  children: ReactNode;
  className?: string;
}

/**
 * Inline feedback banner. Errors carry role="alert" so screen readers announce
 * them immediately; non-error tones stay silent to avoid interrupting the user.
 */
export function Alert({ tone = "info", children, className }: AlertProps) {
  const Icon = TONE_ICON[tone ?? "info"];
  return (
    <div className={cn(alertVariants({ tone }), className)} role={tone === "error" ? "alert" : undefined}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="flex-1">{children}</div>
    </div>
  );
}
