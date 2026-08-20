import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { buttonVariants } from "../components/ui/Button";
import { SectionLabel } from "../components/ui/Badge";
import { fadeInUp, fadeIn, stagger, viewportOnce } from "../lib/motion";
import { cn } from "../lib/cn";
import {
  SparkleIcon,
  ShieldCheckIcon,
  CalendarIcon,
  BellIcon,
  UsersIcon,
  NotesIcon,
  ArrowRightIcon,
  SearchIcon,
  CheckIcon,
} from "../components/ui/Icons";

const FEATURES = [
  {
    icon: SparkleIcon,
    title: "AI Pre-Visit Triage",
    body: "Patients describe their symptoms before the visit; an AI summary flags urgency and suggests questions so doctors walk in prepared.",
  },
  {
    icon: ShieldCheckIcon,
    title: "Zero Double-Bookings",
    body: "Every slot is protected at the database level — two patients can never land on the same appointment, even under concurrent load.",
  },
  {
    icon: CalendarIcon,
    title: "Google Calendar Sync",
    body: "Confirmed, rescheduled, and cancelled appointments stay in perfect sync with each doctor's real calendar automatically.",
  },
  {
    icon: BellIcon,
    title: "Medication Reminders",
    body: "Post-visit prescriptions become scheduled reminders, so patients actually take what was prescribed, on time.",
  },
  {
    icon: NotesIcon,
    title: "Patient-Friendly Summaries",
    body: "Clinical notes are translated into plain-language summaries with a clear medication schedule and follow-up steps.",
  },
  {
    icon: UsersIcon,
    title: "Three Role-Based Portals",
    body: "Purpose-built dashboards for patients, doctors, and admins — each seeing exactly what they need, nothing more.",
  },
];

const STEPS = [
  { n: "01", title: "Search & book", body: "Find a doctor by specialty and pick an open slot." },
  { n: "02", title: "Describe symptoms", body: "A short form feeds the AI pre-visit summary." },
  { n: "03", title: "Attend the visit", body: "Your doctor sees the summary before you walk in." },
  { n: "04", title: "Get your follow-up", body: "A plain-language summary and reminders land automatically." },
];

const SECTION_LINKS = [
  { href: "#features", label: "Features" },
  { href: "#how-it-works", label: "How it works" },
  { href: "#reliability", label: "Reliability" },
];

const HIGHLIGHTS = [
  { label: "Concurrency-safe", value: "By design" },
  { label: "Booking engine", value: "PostgreSQL-enforced" },
  { label: "AI summaries", value: "Every visit" },
  { label: "Calendar sync", value: "Real-time" },
];

export function Landing() {
  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 border-b border-border bg-background/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-6 px-5 sm:px-6">
          <Link to="/" className="flex shrink-0 items-center gap-2.5 font-display text-lg text-foreground">
            <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-accent-gradient text-sm font-bold text-accent-foreground shadow-accent">
              H
            </span>
            <span className="hidden sm:inline">Healthcare Manager</span>
          </Link>

          <nav aria-label="Sections" className="hidden items-center gap-7 lg:flex">
            {SECTION_LINKS.map((s) => (
              <a
                key={s.href}
                href={s.href}
                className="text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
              >
                {s.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <Link to="/login" className="text-sm font-medium text-muted-foreground hover:text-foreground">
              Log in
            </Link>
            <Link to="/register" className={buttonVariants({ size: "sm" })}>
              Get started
            </Link>
          </div>
        </div>
      </header>

      {/* ---------------- HERO ---------------- */}
      <section className="relative overflow-hidden">
        <div
          className="pointer-events-none absolute -top-40 right-0 h-[500px] w-[500px] rounded-full bg-accent opacity-[0.06] blur-[150px]"
          aria-hidden
        />
        <div className="mx-auto grid max-w-6xl items-center gap-12 px-5 py-20 sm:px-6 md:grid-cols-[1.1fr_0.9fr] md:py-36">
          <motion.div initial="hidden" animate="visible" variants={stagger}>
            <motion.div variants={fadeInUp}>
              <SectionLabel pulse>Appointment & Follow-up Manager</SectionLabel>
            </motion.div>
            <motion.h1
              variants={fadeInUp}
              className="mt-6 font-display text-[2.75rem] leading-[1.05] tracking-[-0.02em] text-foreground sm:text-6xl md:text-[5.25rem]"
            >
              Clinic scheduling,{" "}
              <span className="relative inline-block">
                <span className="gradient-text">reimagined</span>
                <span className="absolute -bottom-1 left-0 h-3 w-full rounded-sm bg-gradient-to-r from-accent/15 to-accent-secondary/10 md:-bottom-2 md:h-4" />
              </span>
            </motion.h1>
            <motion.p variants={fadeInUp} className="mt-6 max-w-lg text-lg leading-relaxed text-muted-foreground">
              Booking, AI-assisted triage, calendar sync, and follow-up — one platform for patients, doctors, and
              admins, built so no two patients can ever collide on the same slot.
            </motion.p>
            <motion.div variants={fadeInUp} className="mt-9 flex flex-col gap-3 sm:flex-row">
              <Link to="/register" className={cn(buttonVariants({ size: "lg" }), "group w-full sm:w-auto")}>
                Get started
                <ArrowRightIcon className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
              <Link to="/login" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full sm:w-auto")}>
                Log in
              </Link>
            </motion.div>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, scale: 0.95 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.8, ease: [0.16, 1, 0.3, 1], delay: 0.2 }}
            className="relative hidden h-[420px] items-center justify-center lg:flex"
          >
            <div className="absolute h-72 w-72 animate-spin-slow rounded-full border-2 border-dashed border-accent/20" aria-hidden />
            <div className="grid grid-cols-3 gap-2 opacity-40" aria-hidden>
              {Array.from({ length: 9 }).map((_, i) => (
                <span key={i} className="h-1.5 w-1.5 rounded-full bg-accent" />
              ))}
            </div>
            <div className="absolute left-4 top-8 w-48 animate-float rounded-xl border border-border bg-card p-4 shadow-xl">
              <p className="font-mono text-[10px] uppercase tracking-wider text-accent">Pre-visit summary</p>
              <p className="mt-2 text-sm font-semibold text-foreground">Urgency: Medium</p>
              <p className="mt-1 text-xs text-muted-foreground">3 questions for your doctor</p>
            </div>
            <div className="absolute bottom-8 right-2 w-44 animate-float-delayed rounded-xl border border-border bg-card p-4 shadow-xl">
              <div className="flex items-center gap-2">
                <CheckIcon className="h-4 w-4 text-accent" />
                <p className="text-sm font-semibold text-foreground">Slot confirmed</p>
              </div>
              <p className="mt-1 text-xs text-muted-foreground">Synced to Google Calendar</p>
            </div>
            <div className="absolute -bottom-2 -right-2 flex h-16 w-16 items-center justify-center rounded-2xl bg-accent shadow-accent-lg">
              <CalendarIcon className="h-7 w-7 text-accent-foreground" />
            </div>
          </motion.div>
        </div>
      </section>

      {/* ---------------- FEATURES ---------------- */}
      <section id="features" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:px-6 md:py-28">
        <motion.div initial="hidden" whileInView="visible" viewport={viewportOnce} variants={fadeInUp} className="max-w-xl">
          <SectionLabel>What's built in</SectionLabel>
          <h2 className="mt-5 font-display text-3xl leading-[1.15] text-foreground md:text-[3.25rem]">
            Every visit, <span className="gradient-text">handled end to end</span>
          </h2>
        </motion.div>

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={stagger}
          className="mt-14 grid gap-5 md:grid-cols-2 lg:grid-cols-3"
        >
          {FEATURES.map((f) => (
            <motion.div
              key={f.title}
              variants={fadeInUp}
              className="group rounded-2xl border border-border bg-card p-6 shadow-md transition-all duration-300 hover:-translate-y-0.5 hover:shadow-xl"
            >
              <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-accent-gradient shadow-accent transition-transform duration-300 group-hover:scale-110">
                <f.icon className="h-5 w-5 text-accent-foreground" />
              </div>
              <h3 className="mt-4 text-lg font-semibold tracking-[-0.01em] text-foreground">{f.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-muted-foreground">{f.body}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ---------------- HOW IT WORKS ---------------- */}
      <section id="how-it-works" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-24 sm:px-6 md:py-28">
        <motion.div initial="hidden" whileInView="visible" viewport={viewportOnce} variants={fadeInUp} className="max-w-xl">
          <SectionLabel>The patient journey</SectionLabel>
          <h2 className="mt-5 font-display text-3xl leading-[1.15] text-foreground md:text-[3.25rem]">How it works</h2>
        </motion.div>

        <motion.div
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          variants={stagger}
          className="relative mt-16 grid gap-10 md:grid-cols-4"
        >
          <div className="absolute left-0 right-0 top-6 hidden h-px bg-border md:block" aria-hidden />
          {STEPS.map((s) => (
            <motion.div key={s.n} variants={fadeInUp} className="relative">
              <div className="relative z-10 flex h-12 w-12 items-center justify-center rounded-full bg-accent-gradient font-mono text-sm text-accent-foreground shadow-accent">
                {s.n}
              </div>
              <h3 className="mt-4 text-base font-semibold text-foreground">{s.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted-foreground">{s.body}</p>
            </motion.div>
          ))}
        </motion.div>
      </section>

      {/* ---------------- INVERTED HIGHLIGHTS ---------------- */}
      <section id="reliability" className="relative scroll-mt-20 overflow-hidden bg-foreground py-24 text-background">
        <div className="dot-pattern absolute inset-0 opacity-[0.03]" aria-hidden />
        <div
          className="pointer-events-none absolute left-1/2 top-0 h-[400px] w-[600px] -translate-x-1/2 rounded-full bg-accent opacity-[0.08] blur-[150px]"
          aria-hidden
        />
        <div className="relative mx-auto max-w-6xl px-5 sm:px-6">
          <motion.div initial="hidden" whileInView="visible" viewport={viewportOnce} variants={fadeIn} className="mx-auto max-w-2xl text-center">
            <SectionLabel>Under the hood</SectionLabel>
            <h2 className="mt-5 font-display text-3xl leading-[1.15] md:text-[3.25rem]">Built for reliability, not just looks</h2>
          </motion.div>

          <motion.div
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            variants={stagger}
            className="mt-14 grid grid-cols-2 gap-6 md:grid-cols-4"
          >
            {HIGHLIGHTS.map((h, i) => (
              <motion.div
                key={h.label}
                variants={fadeInUp}
                className={i > 0 ? "border-white/10 pt-6 md:border-l md:pl-6 md:pt-0" : ""}
              >
                <p className="gradient-text font-display text-2xl">{h.value}</p>
                <p className="mt-1 text-sm text-white/60">{h.label}</p>
              </motion.div>
            ))}
          </motion.div>
        </div>
      </section>

      {/* ---------------- FINAL CTA ---------------- */}
      <section className="mx-auto max-w-6xl px-5 py-24 text-center sm:px-6 md:py-28">
        <motion.div initial="hidden" whileInView="visible" viewport={viewportOnce} variants={fadeInUp}>
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-accent-gradient shadow-accent-lg">
            <SearchIcon className="h-6 w-6 text-accent-foreground" />
          </div>
          <h2 className="mx-auto mt-6 max-w-xl font-display text-3xl leading-[1.15] text-foreground md:text-[3.25rem]">
            Ready to book your first visit?
          </h2>
          <p className="mx-auto mt-4 max-w-md text-muted-foreground">
            Create an account as a patient, or log in if your clinic already set you up.
          </p>
          <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
            <Link to="/register" className={cn(buttonVariants({ size: "lg" }), "w-full sm:w-auto")}>
              Create an account
            </Link>
            <Link to="/login" className={cn(buttonVariants({ variant: "outline", size: "lg" }), "w-full sm:w-auto")}>
              Log in
            </Link>
          </div>
        </motion.div>
      </section>

      <footer className="border-t border-border py-8">
        <div className="mx-auto max-w-6xl px-5 text-center text-sm text-muted-foreground sm:px-6">
          Healthcare Appointment &amp; Follow-up Manager
        </div>
      </footer>
    </div>
  );
}
