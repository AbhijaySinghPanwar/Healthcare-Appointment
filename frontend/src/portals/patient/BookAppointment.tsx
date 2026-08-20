import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";

interface Slot {
  start: string;
  end: string;
}

type Step = "pick-slot" | "symptoms";

export function BookAppointment() {
  const { doctorId } = useParams<{ doctorId: string }>();
  const navigate = useNavigate();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [slots, setSlots] = useState<Slot[]>([]);
  const [loadingSlots, setLoadingSlots] = useState(false);
  const [step, setStep] = useState<Step>("pick-slot");
  const [heldAppointmentId, setHeldAppointmentId] = useState<string | null>(null);
  const [holdExpiresAt, setHoldExpiresAt] = useState<Date | null>(null);
  const [symptoms, setSymptoms] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [secondsLeft, setSecondsLeft] = useState(0);

  useEffect(() => {
    if (!doctorId || step !== "pick-slot") return;
    setLoadingSlots(true);
    setError(null);
    api
      .get(`/api/doctors/${doctorId}/availability?date=${date}`)
      .then(setSlots)
      .catch((err) => setError(err.message))
      .finally(() => setLoadingSlots(false));
  }, [doctorId, date, step]);

  useEffect(() => {
    if (!holdExpiresAt) return;
    const interval = setInterval(() => {
      const left = Math.max(0, Math.floor((holdExpiresAt.getTime() - Date.now()) / 1000));
      setSecondsLeft(left);
      if (left === 0) {
        setError("Your hold expired. Please pick a slot again.");
        setStep("pick-slot");
        setHeldAppointmentId(null);
        setHoldExpiresAt(null);
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [holdExpiresAt]);

  async function pickSlot(slot: Slot) {
    setError(null);
    try {
      const appt = await api.post("/api/appointments/hold", { doctorId, startTime: slot.start });
      setHeldAppointmentId(appt.id);
      setHoldExpiresAt(new Date(appt.holdExpiresAt));
      setStep("symptoms");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not hold that slot");
      // Slot was likely just taken by someone else — refresh availability.
      api.get(`/api/doctors/${doctorId}/availability?date=${date}`).then(setSlots);
    }
  }

  async function confirm() {
    if (!heldAppointmentId) return;
    setSubmitting(true);
    setError(null);
    try {
      await api.post(`/api/appointments/${heldAppointmentId}/confirm`, { symptoms });
      navigate(`/patient/appointments/${heldAppointmentId}`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not confirm booking");
      if (err instanceof Error && err.message.toLowerCase().includes("expired")) {
        setStep("pick-slot");
        setHeldAppointmentId(null);
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={{ maxWidth: 600, margin: "20px auto" }}>
      <h2>Book an appointment</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}

      {step === "pick-slot" && (
        <>
          <input type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} />
          {loadingSlots && <p>Loading slots...</p>}
          <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
            {slots.map((s) => (
              <button key={s.start} onClick={() => pickSlot(s)}>
                {new Date(s.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </button>
            ))}
            {!loadingSlots && slots.length === 0 && <p>No available slots on this date.</p>}
          </div>
        </>
      )}

      {step === "symptoms" && (
        <div>
          <p>
            Slot held — complete this within <strong>{secondsLeft}s</strong>.
          </p>
          <textarea
            placeholder="Describe your symptoms..."
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            rows={6}
            style={{ width: "100%" }}
          />
          <div style={{ marginTop: 10 }}>
            <button onClick={confirm} disabled={submitting || !symptoms.trim()}>
              {submitting ? "Confirming..." : "Confirm booking"}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
