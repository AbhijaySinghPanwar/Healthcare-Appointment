import { useEffect, useState } from "react";
import { api } from "../../api/client";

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

  useEffect(() => {
    api.get("/api/admin/failed-items").then(setData);
  }, []);

  if (!data) return <p>Loading...</p>;

  return (
    <div style={{ maxWidth: 720, margin: "20px auto" }}>
      <h2>Failed items</h2>
      <p style={{ color: "#666" }}>
        Items here exhausted their automatic retries (ARCHITECTURE.md §13/§14) and need manual attention.
      </p>

      <h3>Notifications</h3>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {data.notifications.map((n) => (
          <li key={n.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 10, marginTop: 8 }}>
            {n.type} — scheduled {new Date(n.scheduledAt).toLocaleString()} — {n.attempts} attempts
          </li>
        ))}
        {data.notifications.length === 0 && <p>None.</p>}
      </ul>

      <h3>Calendar sync</h3>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {data.calendarSync.map((c) => (
          <li key={c.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 10, marginTop: 8 }}>
            {c.operation} for appointment {c.appointmentId} — {c.attempts} attempts
          </li>
        ))}
        {data.calendarSync.length === 0 && <p>None.</p>}
      </ul>
    </div>
  );
}
