import { ReactNode } from "react";
import { Link } from "react-router-dom";
import { Logo } from "./Navbar";
import { SectionLabel } from "./ui/Badge";
import { CheckIcon } from "./ui/Icons";

const ASSURANCES = [
  "Slots are locked the moment you pick them — no double-bookings, ever.",
  "AI pre-visit summaries help your doctor prepare before you arrive.",
  "Appointments sync straight to your doctor's calendar.",
];

/**
 * Split auth composition: an editorial brand panel on the left, the form on the
 * right. The left panel is decorative context only, so it collapses away below
 * `lg` rather than stacking — on mobile the form is the whole screen.
 */
export function AuthLayout({ title, subtitle, children, footer }: { title: string; subtitle: string; children: ReactNode; footer: ReactNode }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-foreground p-12 text-background lg:flex lg:flex-col lg:justify-between">
        <div className="dot-pattern absolute inset-0 opacity-[0.04]" aria-hidden />
        <div
          className="pointer-events-none absolute -left-20 top-1/4 h-[420px] w-[420px] rounded-full bg-accent opacity-[0.14] blur-[140px]"
          aria-hidden
        />

        <div className="relative">
          <Link to="/" className="flex items-center gap-2.5 font-display text-lg text-background">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-gradient text-sm font-bold text-accent-foreground">
              H
            </span>
            Healthcare Manager
          </Link>
        </div>

        <div className="relative max-w-md">
          <SectionLabel>Appointment &amp; follow-up</SectionLabel>
          <h2 className="mt-6 font-display text-[2.5rem] leading-[1.1] tracking-[-0.02em]">
            Care that stays <span className="gradient-text">in sync</span>
          </h2>
          <ul className="mt-8 space-y-4">
            {ASSURANCES.map((point) => (
              <li key={point} className="flex gap-3 text-sm leading-relaxed text-white/70">
                <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent/20">
                  <CheckIcon className="h-3 w-3 text-accent-secondary" />
                </span>
                {point}
              </li>
            ))}
          </ul>
        </div>

        <p className="relative font-mono text-xs uppercase tracking-[0.15em] text-white/30">Healthcare Appointment Manager</p>
      </aside>

      <main className="flex items-center justify-center px-5 py-12 sm:px-8">
        <div className="w-full max-w-sm">
          <div className="lg:hidden">
            <Logo />
          </div>
          <h1 className="mt-8 font-display text-3xl text-foreground lg:mt-0">{title}</h1>
          <p className="mt-2 text-sm text-muted-foreground">{subtitle}</p>
          <div className="mt-8">{children}</div>
          <div className="mt-8 text-center text-sm text-muted-foreground">{footer}</div>
        </div>
      </main>
    </div>
  );
}
