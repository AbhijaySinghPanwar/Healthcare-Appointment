import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";

interface Leave {
  id: string;
  startDate: string;
  endDate: string;
  reason: string | null;
}

export function AdminDoctorLeave() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [leave, setLeave] = useState<Leave[]>([]);
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [reason, setReason] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function load() {
    if (!id) return;
    api.get(`/api/admin/doctors/${id}/leave`).then(setLeave);
  }
  useEffect(load, [id]);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (!id) return;
    setError(null);
    setMessage(null);
    setSubmitting(true);
    try {
      const result = await api.post(`/api/admin/doctors/${id}/leave`, { startDate, endDate, reason: reason || undefined });
      setMessage(
        result.affectedAppointments > 0
          ? `Leave created. ${result.affectedAppointments} existing appointment(s) were cancelled and patients notified.`
          : "Leave created."
      );
      setReason("");
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create leave");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: 560, margin: "20px auto" }}>
      <button onClick={() => navigate(-1)}>&larr; Back</button>
      <h2>Doctor leave</h2>
      <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <label>
          Start date
          <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
        </label>
        <label>
          End date
          <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
        </label>
        <input placeholder="Reason (optional)" value={reason} onChange={(e) => setReason(e.target.value)} />
        {error && <p style={{ color: "crimson" }}>{error}</p>}
        {message && <p style={{ color: "seagreen" }}>{message}</p>}
        <button type="submit" disabled={submitting}>
          {submitting ? "Saving..." : "Add leave"}
        </button>
      </form>

      <h3 style={{ marginTop: 20 }}>Existing leave</h3>
      <ul style={{ listStyle: "none", padding: 0 }}>
        {leave.map((l) => (
          <li key={l.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 10, marginTop: 8 }}>
            {new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()}
            {l.reason && <span> ({l.reason})</span>}
          </li>
        ))}
        {leave.length === 0 && <p>No leave recorded.</p>}
      </ul>
    </div>
  );
}
