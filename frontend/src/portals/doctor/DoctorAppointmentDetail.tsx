import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";

interface PrescriptionItem {
  drug: string;
  dosage: string;
  frequencyPerDay: number;
  durationDays: number;
  instructions?: string;
}

interface AppointmentDetailData {
  id: string;
  startTime: string;
  status: string;
  symptomsText: string | null;
  patient: { name: string; email: string };
  preVisitSummary?: { urgency: string; chiefComplaint: string | null; suggestedQuestions: string[]; llmStatus: string } | null;
  postVisitSummary?: { patientSummary: string | null; doctorNotes: string } | null;
}

const EMPTY_ITEM: PrescriptionItem = { drug: "", dosage: "", frequencyPerDay: 1, durationDays: 5 };

export function DoctorAppointmentDetail() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [appt, setAppt] = useState<AppointmentDetailData | null>(null);
  const [notes, setNotes] = useState("");
  const [prescription, setPrescription] = useState<PrescriptionItem[]>([{ ...EMPTY_ITEM }]);
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!id) return;
    api.get(`/api/appointments/${id}`).then(setAppt).catch((err) => setError(err.message));
  }, [id]);

  function updateItem(index: number, patch: Partial<PrescriptionItem>) {
    setPrescription((items) => items.map((item, i) => (i === index ? { ...item, ...patch } : item)));
  }

  async function submit() {
    if (!id) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/api/appointments/${id}/post-visit`, {
        notes,
        prescription: prescription.filter((p) => p.drug.trim()),
      });
      navigate("/doctor/appointments");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit post-visit notes");
    } finally {
      setSubmitting(false);
    }
  }

  if (error && !appt) return <p style={{ color: "crimson" }}>{error}</p>;
  if (!appt) return <p>Loading...</p>;

  return (
    <div style={{ maxWidth: 640, margin: "20px auto" }}>
      <button onClick={() => navigate(-1)}>&larr; Back</button>
      <h2>{appt.patient.name}</h2>
      <p>
        {new Date(appt.startTime).toLocaleString()} — Status: {appt.status}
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
              <ul>
                {appt.preVisitSummary.suggestedQuestions.map((q, i) => (
                  <li key={i}>{q}</li>
                ))}
              </ul>
            </>
          ) : (
            <p>AI summary unavailable — see raw symptoms above.</p>
          )}
        </section>
      )}

      {appt.postVisitSummary ? (
        <section style={{ marginTop: 16 }}>
          <h3>Post-visit notes already submitted</h3>
          <p>{appt.postVisitSummary.doctorNotes}</p>
        </section>
      ) : (
        appt.status === "CONFIRMED" && (
          <section style={{ marginTop: 16 }}>
            <h3>Submit post-visit notes</h3>
            <textarea
              placeholder="Clinical notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
              style={{ width: "100%" }}
            />
            <h4>Prescription</h4>
            {prescription.map((item, i) => (
              <div key={i} style={{ display: "flex", gap: 6, marginBottom: 6 }}>
                <input placeholder="Drug" value={item.drug} onChange={(e) => updateItem(i, { drug: e.target.value })} />
                <input placeholder="Dosage" value={item.dosage} onChange={(e) => updateItem(i, { dosage: e.target.value })} />
                <input
                  type="number"
                  min={1}
                  max={12}
                  placeholder="Times/day"
                  value={item.frequencyPerDay}
                  onChange={(e) => updateItem(i, { frequencyPerDay: Number(e.target.value) })}
                  style={{ width: 90 }}
                />
                <input
                  type="number"
                  min={1}
                  max={90}
                  placeholder="Days"
                  value={item.durationDays}
                  onChange={(e) => updateItem(i, { durationDays: Number(e.target.value) })}
                  style={{ width: 70 }}
                />
              </div>
            ))}
            <button type="button" onClick={() => setPrescription((items) => [...items, { ...EMPTY_ITEM }])}>
              + Add medication
            </button>
            <div style={{ marginTop: 10 }}>
              {error && <p style={{ color: "crimson" }}>{error}</p>}
              <button onClick={submit} disabled={submitting || !notes.trim()}>
                {submitting ? "Submitting..." : "Submit post-visit summary"}
              </button>
            </div>
          </section>
        )
      )}
    </div>
  );
}
