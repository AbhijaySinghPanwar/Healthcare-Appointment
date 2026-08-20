import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { StatusBadge, UrgencyBadge } from "../../components/ui/Badge";
import { Avatar } from "../../components/ui/Avatar";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { ArrowRightIcon, CalendarIcon } from "../../components/ui/Icons";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  patient: { name: string };
  preVisitSummary?: { urgency: string; llmStatus: string } | null;
}

export function DoctorAppointments() {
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
        eyebrow="Doctor portal"
        title="My appointments"
        description="Your full schedule, with AI pre-visit context where available."
      />

      {loading ? (
        <LoadingState rows={3} />
      ) : error ? (
        <ErrorState message={error} />
      ) : appointments.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="No appointments yet"
          description="Patient bookings will appear here as they're confirmed."
        />
      ) : (
        <div className="grid gap-3">
          {appointments.map((a) => (
            <Link key={a.id} to={`/doctor/appointments/${a.id}`} className="group block">
              <Card hover className="flex flex-wrap items-center justify-between gap-4">
                <div className="flex items-center gap-4">
                  <Avatar name={a.patient.name} />
                  <div>
                    <p className="font-semibold text-foreground">{a.patient.name}</p>
                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                      {new Date(a.startTime).toLocaleString([], {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                        hour: "2-digit",
                        minute: "2-digit",
                      })}
                    </p>
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <StatusBadge status={a.status} />
                      {a.preVisitSummary?.llmStatus === "SUCCESS" && <UrgencyBadge urgency={a.preVisitSummary.urgency} />}
                      {a.preVisitSummary && a.preVisitSummary.llmStatus !== "SUCCESS" && (
                        <span className="text-xs text-muted-foreground">AI summary unavailable</span>
                      )}
                    </div>
                  </div>
                </div>
                <ArrowRightIcon className="h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 group-hover:translate-x-1 group-hover:text-accent" />
              </Card>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
