import { useEffect, useState } from "react";
import { api } from "../../api/client";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  patient: { name: string; email: string };
  doctor: { specialization: string; user: { name: string } };
}

export function AdminAppointments() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [status, setStatus] = useState("");

  useEffect(() => {
    const query = status ? `?status=${status}` : "";
    api.get(`/api/admin/appointments${query}`).then(setAppointments);
  }, [status]);

  return (
    <div style={{ maxWidth: 900, margin: "20px auto" }}>
      <h2>All appointments</h2>
      <select value={status} onChange={(e) => setStatus(e.target.value)}>
        <option value="">All statuses</option>
        {["HELD", "CONFIRMED", "EXPIRED", "CANCELLED", "CANCELLED_BY_LEAVE", "COMPLETED"].map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>
      <table style={{ width: "100%", marginTop: 12, borderCollapse: "collapse" }}>
        <thead>
          <tr>
            <th style={{ textAlign: "left" }}>When</th>
            <th style={{ textAlign: "left" }}>Patient</th>
            <th style={{ textAlign: "left" }}>Doctor</th>
            <th style={{ textAlign: "left" }}>Status</th>
          </tr>
        </thead>
        <tbody>
          {appointments.map((a) => (
            <tr key={a.id} style={{ borderTop: "1px solid #eee" }}>
              <td>{new Date(a.startTime).toLocaleString()}</td>
              <td>{a.patient.name}</td>
              <td>
                Dr. {a.doctor.user.name} ({a.doctor.specialization})
              </td>
              <td>{a.status}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {appointments.length === 0 && <p>No appointments.</p>}
    </div>
  );
}
