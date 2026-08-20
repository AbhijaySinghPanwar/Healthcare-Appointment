import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";

interface Slot {
  start: string;
  end: string;
}

interface AppointmentDetailData {
  id: string;
  startTime: string;
  status: string;
  symptomsText: string | null;
  doctor: { id: string; specialization: string; user: { name: string } };
  preVisitSummary?: { urgency: string; chiefComplaint: string | null; suggestedQuestions: string[]; llmStatus: string } | null;
  postVisitSummary?: { patientSummary: string | null; doctorNotes: string; llmStatus: string } | null;
}

export function AppointmentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [appt, setAppt] = useState<AppointmentDetailData | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [rescheduling, setRescheduling] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [rescheduleSlots, setRescheduleSlots] = useState<Slot[]>([]);

  function load() {
    if (!id) return;
    api
      .get(`/api/appointments/${id}`)
      .then(setAppt)
      .catch((err) => setError(err.message));
  }

  useEffect(load, [id]);

  useEffect(() => {
    if (!rescheduling || !appt) return;
    api.get(`/api/doctors/${appt.doctor.id}/availability?date=${rescheduleDate}`).then(setRescheduleSlots);
  }, [rescheduling, rescheduleDate, appt]);

  async function cancel() {
    if (!id || !confirm("Cancel this appointment?")) return;
    try {
      await api.post(`/api/appointments/${id}/cancel`);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not cancel");
    }
  }

  async function reschedule(slot: Slot) {
    if (!id) return;
    try {
      await api.post(`/api/appointments/${id}/reschedule`, { newStartTime: slot.start });
      setRescheduling(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not reschedule");
    }
  }

  if (error) return <p style={{ color: "crimson" }}>{error}</p>;
  if (!appt) return <p>Loading...</p>;

  return (
    <div style={{ maxWidth: 640, margin: "20px auto" }}>
      <button onClick={() => navigate(-1)}>&larr; Back</button>
      <h2>
        Appointment with Dr. {appt.doctor.user.name} ({appt.doctor.specialization})
      </h2>
      <p>
        <strong>{new Date(appt.startTime).toLocaleString()}</strong> — Status: {appt.status}
      </p>

      {appt.symptomsText && (
        <section>
          <h3>Symptoms reported</h3>
          <p>{appt.symptomsText}</p>
        </section>
      )}

      {appt.preVisitSummary && (
        <section style={{ background: "#f6f6f6", padding: 12, borderRadius: 8 }}>
          <h3>AI pre-visit summary</h3>
          <p style={{ fontSize: 12, color: "#666" }}>AI-generated summary — clinical judgment governs care.</p>
          {appt.preVisitSummary.llmStatus === "SUCCESS" ? (
            <>
              <p>
                <strong>Urgency:</strong> {appt.preVisitSummary.urgency}
              </p>
              <p>
                <strong>Chief complaint:</strong> {appt.preVisitSummary.chiefComplaint}
              </p>
              <p>
                <strong>Suggested questions:</strong>
              </p>
              <ul>
                {appt.preVisitSummary.suggestedQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>AI summary unavailable — showing raw symptoms above.</p>
          )}
        </section>
      )}

      {appt.postVisitSummary && (
        <section style={{ background: "#f0f7f0", padding: 12, borderRadius: 8, marginTop: 12 }}>
          <h3>Post-visit summary</h3>
          <p style={{ fontSize: 12, color: "#666" }}>AI-generated summary — clinical judgment governs care.</p>
          <p>{appt.postVisitSummary.patientSummary ?? appt.postVisitSummary.doctorNotes}</p>
        </section>
      )}

      {appt.status === "CONFIRMED" && (
        <div style={{ marginTop: 16, display: "flex", gap: 10 }}>
          <button onClick={cancel}>Cancel appointment</button>
          <button onClick={() => setRescheduling((v) => !v)}>{rescheduling ? "Close" : "Reschedule"}</button>
        </div>
      )}

      {rescheduling && (
        <div style={{ marginTop: 12 }}>
          <input type="date" value={rescheduleDate} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setRescheduleDate(e.target.value)} />
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 8 }}>
            {rescheduleSlots.map((s) => (
              <button key={s.start} onClick={() => reschedule(s)}>
                {new Date(s.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </button>
            ))}
            {rescheduleSlots.length === 0 && <p>No slots available on this date.</p>}
          </div>
        </div>
      )}
    </div>
  );
}
