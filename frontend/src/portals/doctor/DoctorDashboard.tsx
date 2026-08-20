import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge, UrgencyBadge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { buttonVariants } from "../../components/ui/Button";
import { cn } from "../../lib/cn";
import { CalendarIcon, CheckCircleIcon, ClockIcon, ArrowRightIcon, StethoscopeIcon } from "../../components/ui/Icons";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  patient: { name: string };
  preVisitSummary?: { urgency: string; llmStatus: string } | null;
}

function isSameDay(a: Date, b: Date) {
  return a.getFullYear() === b.getFullYear() && a.getMonth() === b.getMonth() && a.getDate() === b.getDate();
}

export function DoctorDashboard() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [calendarConnected, setCalendarConnected] = useState<boolean | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/api/appointments/mine")
      .then(setAppointments)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your appointments"))
      .finally(() => setLoading(false));

    // Calendar status is supplementary — a failure here must not blank the dashboard.
    api
      .get("/api/doctors/me")
      .then((p) => setCalendarConnected(p.calendarConnected))
      .catch(() => setCalendarConnected(null));
  }, []);

  const now = new Date();
  const today = appointments
    .filter((a) => a.status === "CONFIRMED" && isSameDay(new Date(a.startTime), now))
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  const upcoming = appointments.filter((a) => a.status === "CONFIRMED" && new Date(a.startTime) >= now);
  const completed = appointments.filter((a) => a.status === "COMPLETED");

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Doctor portal"
        title="Your clinic today"
        description="Today's schedule, pre-visit context, and the state of your calendar sync."
        action={
          <Link to="/doctor/appointments" className={buttonVariants({ variant: "outline" })}>
            All appointments
          </Link>
        }
      />

      {error && <ErrorState message={error} />}

      {!error && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Today" value={today.length} icon={StethoscopeIcon} accent hint="Confirmed for today" />
            <StatCard label="Upcoming" value={upcoming.length} icon={ClockIcon} hint="Scheduled ahead" />
            <StatCard label="Completed" value={completed.length} icon={CheckCircleIcon} hint="Notes submitted" />
          </div>

          {/* Calendar connection status — an elegant state card rather than a plain text block. */}
          {calendarConnected !== null && (
            <Card
              className={cn(
                "mt-6 flex flex-wrap items-center justify-between gap-4",
                calendarConnected ? "border-accent/20 bg-accent/[0.03]" : ""
              )}
            >
              <div className="flex items-center gap-4">
                <span
                  className={cn(
                    "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
                    calendarConnected ? "bg-accent-gradient text-accent-foreground shadow-accent" : "bg-muted text-muted-foreground"
                  )}
                >
                  <CalendarIcon className="h-5 w-5" />
                </span>
                <div>
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-1.5 w-1.5 rounded-full",
                        calendarConnected ? "animate-pulse-dot bg-emerald-500" : "bg-muted-foreground/50"
                      )}
                    />
                    <p className="text-sm font-semibold text-foreground">
                      {calendarConnected ? "Google Calendar connected" : "Google Calendar not connected"}
                    </p>
                  </div>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {calendarConnected
                      ? "Appointments sync automatically, with your patient invited."
                      : "Connect your calendar so booked appointments appear there automatically."}
                  </p>
                </div>
              </div>
              <Link
                to="/doctor/calendar"
                className={buttonVariants({ variant: calendarConnected ? "outline" : "primary", size: "sm" })}
              >
                {calendarConnected ? "Manage" : "Connect"}
              </Link>
            </Card>
          )}

          <h2 className="mb-4 mt-10 font-display text-xl text-foreground">Today's schedule</h2>
          {loading ? (
            <LoadingState rows={2} />
          ) : today.length === 0 ? (
            <EmptyState
              icon={CalendarIcon}
              title="No appointments today"
              description="Your confirmed appointments for today will appear here."
            />
          ) : (
            <div className="grid gap-3">
              {today.map((a) => (
                <Link key={a.id} to={`/doctor/appointments/${a.id}`} className="group block">
                  <Card hover className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex items-center gap-4">
                      <span className="font-mono text-sm font-medium text-accent">
                        {new Date(a.startTime).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                      </span>
                      <Avatar name={a.patient.name} />
                      <div>
                        <p className="font-semibold text-foreground">{a.patient.name}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <StatusBadge status={a.status} />
                          {a.preVisitSummary?.llmStatus === "SUCCESS" && <UrgencyBadge urgency={a.preVisitSummary.urgency} />}
                        </div>
                      </div>
                    </div>
                    <ArrowRightIcon className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent" />
                  </Card>
                </Link>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
}
