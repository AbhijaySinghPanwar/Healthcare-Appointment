import { cn } from "../../lib/cn";

function initialsOf(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Initials avatar. No image source exists anywhere in the data model, so this
 * deliberately renders initials rather than pulling in a placeholder-image
 * service. `aria-hidden` because the adjacent name text already conveys identity.
 */
export function Avatar({ name, className, accent = false }: { name: string; className?: string; accent?: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-xs font-semibold",
        accent ? "bg-accent-gradient text-accent-foreground shadow-accent" : "bg-muted text-muted-foreground",
        className
      )}
    >
      {initialsOf(name)}
    </span>
  );
}
