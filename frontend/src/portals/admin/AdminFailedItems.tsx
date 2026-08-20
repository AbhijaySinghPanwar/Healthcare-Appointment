import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { CheckCircleIcon } from "../../components/ui/Icons";

interface FailedNotification {
  id: string;
  type: string;
  attempts: number;
  scheduledAt: string;
}

interface FailedCalendarSync {
  id: string;
  operation: string;
  attempts: number;
  appointmentId: string;
}

export function AdminFailedItems() {
  const [data, setData] = useState<{ notifications: FailedNotification[]; calendarSync: FailedCalendarSync[] } | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api
      .get("/api/admin/failed-items")
      .then(setData)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load failed items"));
  }, []);

  if (error)
    return (
      <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        <ErrorState message={error} />
      </div>
    );

  if (!data)
    return (
      <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        <LoadingState rows={2} />
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Admin portal"
        title="Failed items"
        description="Items here exhausted their automatic retries (ARCHITECTURE.md §13/§14) and need manual attention."
      />

      <h2 className="text-sm font-semibold text-foreground">Notifications</h2>
      <div className="mt-3 grid gap-3">
        {data.notifications.map((n) => (
          <Card key={n.id} className="py-3.5">
            <p className="text-sm text-foreground">
              {n.type} — scheduled {new Date(n.scheduledAt).toLocaleString()}{" "}
              <span className="text-muted-foreground">— {n.attempts} attempts</span>
            </p>
          </Card>
        ))}
        {data.notifications.length === 0 && (
          <EmptyState icon={CheckCircleIcon} title="All clear" description="No notifications have exhausted their retries." />
        )}
      </div>

      <h2 className="mt-8 text-sm font-semibold text-foreground">Calendar sync</h2>
      <div className="mt-3 grid gap-3">
        {data.calendarSync.map((c) => (
          <Card key={c.id} className="py-3.5">
            <p className="text-sm text-foreground">
              {c.operation} for appointment {c.appointmentId}{" "}
              <span className="text-muted-foreground">— {c.attempts} attempts</span>
            </p>
          </Card>
        ))}
        {data.calendarSync.length === 0 && (
          <EmptyState icon={CheckCircleIcon} title="All clear" description="No calendar operations have exhausted their retries." />
        )}
      </div>
    </div>
  );
}
