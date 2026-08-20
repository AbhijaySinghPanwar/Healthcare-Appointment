import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { Input, Textarea, Label } from "../../components/ui/Input";
import { Button } from "../../components/ui/Button";
import { Alert } from "../../components/ui/Alert";
import { EmptyState } from "../../components/ui/States";
import { cn } from "../../lib/cn";
import { CalendarIcon, CheckIcon } from "../../components/ui/Icons";

interface Slot {
  start: string;
  end: string;
}

type Step = "pick-slot" | "symptoms";

const STEPS: { key: Step; label: string }[] = [
  { key: "pick-slot", label: "Choose a time" },
  { key: "symptoms", label: "Describe symptoms" },
];

/** Two-step progress indicator for the booking flow. */
function Stepper({ current }: { current: Step }) {
  const currentIndex = STEPS.findIndex((s) => s.key === current);
  return (
    <ol className="mb-8 flex items-center gap-3">
      {STEPS.map((s, i) => {
        const done = i < currentIndex;
        const active = i === currentIndex;
        return (
          <li key={s.key} className="flex flex-1 items-center gap-3">
            <span
              className={cn(
                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full font-mono text-xs transition-colors",
                done && "bg-accent/10 text-accent",
                active && "bg-accent-gradient text-accent-foreground shadow-accent",
                !done && !active && "bg-muted text-muted-foreground"
              )}
              aria-current={active ? "step" : undefined}
            >
              {done ? <CheckIcon className="h-4 w-4" /> : String(i + 1).padStart(2, "0")}
            </span>
            <span className={cn("text-sm font-medium", active ? "text-foreground" : "text-muted-foreground")}>{s.label}</span>
            {i < STEPS.length - 1 && <span className="hidden h-px flex-1 bg-border sm:block" aria-hidden />}
          </li>
        );
      })}
    </ol>
  );
}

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

  const urgent = secondsLeft <= 60;

  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
      <PageHeader eyebrow="Patient portal" title="Book an appointment" />
      <Stepper current={step} />

      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}

      {step === "pick-slot" && (
        <Card>
          <Label htmlFor="date">Choose a date</Label>
          <Input
            id="date"
            type="date"
            value={date}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
            className="max-w-[220px]"
          />

          <div className="mt-6">
            <p className="mb-3 font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">Available slots</p>
            {loadingSlots ? (
              <div className="flex flex-wrap gap-2">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="h-11 w-24 animate-pulse rounded-xl bg-muted" />
                ))}
              </div>
            ) : slots.length === 0 ? (
              <EmptyState icon={CalendarIcon} title="No slots available" description="Try a different date — the doctor may not be working this day." />
            ) : (
              <div className="flex flex-wrap gap-2">
                {slots.map((s) => (
                  <button
                    key={s.start}
                    onClick={() => pickSlot(s)}
                    className="min-h-[44px] rounded-xl border border-border px-4 text-sm font-medium text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-accent/5 hover:text-accent hover:shadow-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2"
                  >
                    {new Date(s.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                  </button>
                ))}
              </div>
            )}
          </div>
        </Card>
      )}

      {step === "symptoms" && (
        <Card>
          <div
            className={cn(
              "inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-xs font-medium",
              urgent ? "border-red-200 bg-red-50 text-red-700" : "border-accent/30 bg-accent/5 text-accent"
            )}
            role="status"
            aria-live="polite"
          >
            <span className={cn("h-1.5 w-1.5 rounded-full", urgent ? "bg-red-500" : "bg-accent", "animate-pulse-dot")} />
            Slot held — complete within {secondsLeft}s
          </div>

          <Label htmlFor="symptoms" className="mt-5">
            Describe your symptoms
          </Label>
          <Textarea
            id="symptoms"
            placeholder="What's been going on? The more detail, the better your doctor can prepare."
            value={symptoms}
            onChange={(e) => setSymptoms(e.target.value)}
            rows={6}
            aria-describedby="symptoms-hint"
          />
          <p id="symptoms-hint" className="mt-1.5 text-xs text-muted-foreground">
            This is summarised for your doctor before the visit. Clinical judgment always governs care.
          </p>

          <Button onClick={confirm} disabled={submitting || !symptoms.trim()} className="mt-5 w-full sm:w-auto">
            {submitting ? "Confirming..." : "Confirm booking"}
          </Button>
        </Card>
      )}
    </div>
  );
}
