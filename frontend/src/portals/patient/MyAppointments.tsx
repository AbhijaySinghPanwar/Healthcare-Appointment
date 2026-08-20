import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { StatusBadge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { buttonVariants } from "../../components/ui/Button";
import { CalendarIcon, ArrowRightIcon } from "../../components/ui/Icons";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  doctor: { specialization: string; user: { name: string } };
}

export function MyAppointments() {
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

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Patient portal"
        title="My appointments"
        description="Every visit you've booked, past and upcoming."
        action={
          <Link to="/patient/search" className={buttonVariants({ variant: "outline" })}>
            Book another
          </Link>
        }
      />

      {loading ? (
        <LoadingState rows={3} />
      ) : error ? (
        <ErrorState message={error} />
      ) : appointments.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="No appointments yet"
          description="Once you book a visit it will show up here, along with your pre- and post-visit summaries."
          action={
            <Link to="/patient/search" className={buttonVariants({ size: "sm" })}>
              Find a doctor
            </Link>
          }
        />
      ) : (
        <div className="grid gap-3">
          {appointments.map((a) => (
            <Link key={a.id} to={`/patient/appointments/${a.id}`} className="group block">
              <Card hover className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Avatar name={a.doctor.user.name} />
                  <div>
                    <p className="font-semibold text-foreground">Dr. {a.doctor.user.name}</p>
                    <p className="mt-0.5 text-sm text-muted-foreground">{a.doctor.specialization}</p>
                    <p className="mt-1.5 font-mono text-xs text-muted-foreground">
                      {new Date(a.startTime).toLocaleString([], {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-3">
                  <StatusBadge status={a.status} />
                  <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent" />
                </div>
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
