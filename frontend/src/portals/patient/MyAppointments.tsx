import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  doctor: { specialization: string; user: { name: string } };
}

export function MyAppointments() {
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
    <div style={{ maxWidth: 720, margin: "20px auto" }}>
      <h2>My appointments</h2>
      {appointments.length === 0 && <p>No appointments yet.</p>}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {appointments.map((a) => (
          <li key={a.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12, marginTop: 10 }}>
            <div>
              <strong>Dr. {a.doctor.user.name}</strong> ({a.doctor.specialization})
            </div>
            <div>{new Date(a.startTime).toLocaleString()}</div>
            <div>Status: {a.status}</div>
            <Link to={`/patient/appointments/${a.id}`}>View details</Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
