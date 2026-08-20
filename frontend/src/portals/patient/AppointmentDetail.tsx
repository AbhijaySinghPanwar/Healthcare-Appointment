import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Input } from "../../components/ui/Input";
import { StatusBadge, UrgencyBadge } from "../../components/ui/Badge";
import { SparkleIcon, ArrowRightIcon } from "../../components/ui/Icons";
import { LoadingState, ErrorState } from "../../components/ui/States";
import { Alert } from "../../components/ui/Alert";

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

function AiDisclaimer() {
  return (
    <div className="mb-3 flex items-center gap-1.5 text-xs text-muted-foreground">
      <SparkleIcon className="h-3.5 w-3.5 text-accent" />
      AI-generated summary — clinical judgment governs care.
    </div>
  );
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

  if (error && !appt)
    return (
      <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        <ErrorState message={error} />
      </div>
    );
  if (!appt)
    return (
      <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
        <LoadingState rows={2} />
      </div>
    );

  return (
    <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6">
      <button
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowRightIcon className="h-3.5 w-3.5 rotate-180" /> Back
      </button>

      <h1 className="font-display text-2xl text-foreground">
        Dr. {appt.doctor.user.name} <span className="text-lg font-normal text-muted-foreground">({appt.doctor.specialization})</span>
      </h1>
      <div className="mt-2 flex flex-wrap items-center gap-3">
        <p className="text-sm font-medium text-foreground">{new Date(appt.startTime).toLocaleString()}</p>
        <StatusBadge status={appt.status} />
      </div>

      {/* Errors raised after the appointment loaded (cancel/reschedule failures). */}
      {error && (
        <Alert tone="error" className="mt-4">
          {error}
        </Alert>
      )}

      {appt.symptomsText && (
        <Card className="mt-6">
          <h2 className="text-sm font-semibold text-foreground">Symptoms reported</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{appt.symptomsText}</p>
        </Card>
      )}

      {appt.preVisitSummary && (
        <Card className="mt-4 border-accent/20 bg-accent/[0.03]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">Pre-visit summary</h2>
            {appt.preVisitSummary.llmStatus === "SUCCESS" && <UrgencyBadge urgency={appt.preVisitSummary.urgency} />}
          </div>
          <AiDisclaimer />
          {appt.preVisitSummary.llmStatus === "SUCCESS" ? (
            <>
              <p className="text-sm text-foreground">
                <span className="font-medium">Chief complaint:</span> {appt.preVisitSummary.chiefComplaint}
              </p>
              <p className="mt-3 text-sm font-medium text-foreground">Suggested questions for your doctor</p>
              <ul className="mt-1.5 space-y-1">
                {appt.preVisitSummary.suggestedQuestions.map((q, i) => (
                  <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                    <span className="text-accent">•</span> {q}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">AI summary unavailable — showing raw symptoms above.</p>
          )}
        </Card>
      )}

      {appt.postVisitSummary && (
        <Card className="mt-4 border-accent/20 bg-accent/[0.03]">
          <h2 className="text-sm font-semibold text-foreground">Post-visit summary</h2>
          <AiDisclaimer />
          <p className="text-sm leading-relaxed text-foreground">{appt.postVisitSummary.patientSummary ?? appt.postVisitSummary.doctorNotes}</p>
        </Card>
      )}

      {appt.status === "CONFIRMED" && (
        <div className="mt-6 flex gap-3">
          <Button variant="danger" onClick={cancel}>
            Cancel appointment
          </Button>
          <Button variant="outline" onClick={() => setRescheduling((v) => !v)}>
            {rescheduling ? "Close" : "Reschedule"}
          </Button>
        </div>
      )}

      {rescheduling && (
        <Card className="mt-4">
          <Input
            type="date"
            value={rescheduleDate}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setRescheduleDate(e.target.value)}
            className="max-w-[200px]"
          />
          <div className="mt-3 flex flex-wrap gap-2">
            {rescheduleSlots.map((s) => (
              <button
                key={s.start}
                onClick={() => reschedule(s)}
                className="rounded-lg border border-border px-4 py-2 text-sm font-medium text-foreground transition-all duration-200 hover:-translate-y-0.5 hover:border-accent hover:bg-accent/5 hover:text-accent hover:shadow-sm"
              >
                {new Date(s.start).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
              </button>
            ))}
            {rescheduleSlots.length === 0 && <p className="text-sm text-muted-foreground">No slots available on this date.</p>}
          </div>
        </Card>
      )}
    </div>
  );
}
