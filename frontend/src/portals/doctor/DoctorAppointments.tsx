import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  patient: { name: string };
  preVisitSummary?: { urgency: string; llmStatus: string } | null;
}

const URGENCY_COLOR: Record<string, string> = {
  High: "crimson",
  Medium: "darkorange",
  Low: "seagreen",
  Unknown: "gray",
};

export function DoctorAppointments() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api
      .get("/api/appointments/mine")
      .then(setAppointments)
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <p>Loading...</p>;

  return (
    <div style={{ maxWidth: 760, margin: "20px auto" }}>
      <h2>My appointments</h2>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {appointments.map((a) => (
          <li key={a.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12, marginTop: 10 }}>
            <div>
              <strong>{a.patient.name}</strong> — {new Date(a.startTime).toLocaleString()}
            </div>
            <div>Status: {a.status}</div>
            {a.preVisitSummary && (
              <div>
                Urgency:{" "}
                <span style={{ color: URGENCY_COLOR[a.preVisitSummary.urgency] ?? "gray", fontWeight: 600 }}>
                  {a.preVisitSummary.urgency}
                </span>
                {a.preVisitSummary.llmStatus !== "SUCCESS" && " (AI summary unavailable)"}
              </div>
            )}
            <Link to={`/doctor/appointments/${a.id}`}>View / submit notes</Link>
          </li>
        ))}
        {appointments.length === 0 && <p>No appointments yet.</p>}
      </ul>
    </div>
  );
}
