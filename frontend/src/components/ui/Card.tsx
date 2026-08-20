import { HTMLAttributes, forwardRef } from "react";
import { cn } from "../../lib/cn";

export interface CardProps extends HTMLAttributes<HTMLDivElement> {
  hover?: boolean;
}

export const Card = forwardRef<HTMLDivElement, CardProps>(({ className, hover = false, ...props }, ref) => (
  <div
    ref={ref}
    className={cn(
      "rounded-2xl border border-border bg-card p-6 shadow-md transition-all duration-300",
      hover && "hover:-translate-y-0.5 hover:shadow-xl",
      className
    )}
    {...props}
  />
));
Card.displayName = "Card";
