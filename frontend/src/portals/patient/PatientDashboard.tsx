import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { buttonVariants } from "../../components/ui/Button";
import { cn } from "../../lib/cn";
import { CalendarIcon, CheckCircleIcon, ClockIcon, SearchIcon, ArrowRightIcon, NotesIcon } from "../../components/ui/Icons";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  doctor: { specialization: string; user: { name: string } };
}

export function PatientDashboard() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/api/appointments/mine")
      .then(setAppointments)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load your appointments"))
      .finally(() => setLoading(false));
  }, []);

  const now = Date.now();
  const upcoming = appointments
    .filter((a) => a.status === "CONFIRMED" && new Date(a.startTime).getTime() >= now)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());
  const completed = appointments.filter((a) => a.status === "COMPLETED");
  const next = upcoming[0];
  const recent = appointments.slice(0, 4);

  return (
    <div className="mx-auto max-w-5xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Patient portal"
        title="Your care at a glance"
        description="Upcoming visits, past appointments, and everything you need to book your next one."
        action={
          <Link to="/patient/search" className={cn(buttonVariants(), "group")}>
            <SearchIcon className="h-4 w-4" />
            Find a doctor
          </Link>
        }
      />

      {error && <ErrorState message={error} />}

      {!error && (
        <>
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Upcoming" value={upcoming.length} icon={ClockIcon} accent hint="Confirmed and scheduled" />
            <StatCard label="Completed" value={completed.length} icon={CheckCircleIcon} hint="Visits with a summary" />
            <StatCard label="Total booked" value={appointments.length} icon={CalendarIcon} hint="All time" />
          </div>

          <h2 className="mb-4 mt-10 font-display text-xl text-foreground">Next appointment</h2>
          {loading ? (
            <LoadingState rows={1} />
          ) : next ? (
            <Link to={`/patient/appointments/${next.id}`} className="group block">
              <Card hover className="border-accent/20 bg-accent/[0.03]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="flex items-center gap-4">
                    <Avatar name={next.doctor.user.name} accent />
                    <div>
                      <p className="font-semibold text-foreground">Dr. {next.doctor.user.name}</p>
                      <p className="mt-0.5 text-sm text-muted-foreground">{next.doctor.specialization}</p>
                      <p className="mt-1.5 font-mono text-xs text-accent">
                        {new Date(next.startTime).toLocaleString([], {
                          weekday: "short",
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                  <ArrowRightIcon className="h-4 w-4 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent" />
                </div>
              </Card>
            </Link>
          ) : (
            <EmptyState
              icon={CalendarIcon}
              title="No upcoming appointments"
              description="Search for a doctor by specialization and book a slot that works for you."
              action={
                <Link to="/patient/search" className={buttonVariants({ size: "sm" })}>
                  Find a doctor
                </Link>
              }
            />
          )}

          <div className="mb-4 mt-10 flex items-end justify-between gap-4">
            <h2 className="font-display text-xl text-foreground">Recent activity</h2>
            <Link to="/patient/appointments" className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          </div>
          {loading ? (
            <LoadingState rows={2} />
          ) : recent.length === 0 ? (
            <EmptyState icon={NotesIcon} title="Nothing here yet" description="Your appointment history will appear here once you book." />
          ) : (
            <div className="grid gap-3">
              {recent.map((a) => (
                <Link key={a.id} to={`/patient/appointments/${a.id}`} className="group block">
                  <Card hover className="flex flex-wrap items-center justify-between gap-4 py-4">
                    <div className="flex items-center gap-3">
                      <Avatar name={a.doctor.user.name} />
                      <div>
                        <p className="text-sm font-semibold text-foreground">Dr. {a.doctor.user.name}</p>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                          {new Date(a.startTime).toLocaleString([], { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}
                        </p>
                      </div>
                    </div>
                    <StatusBadge status={a.status} />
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
