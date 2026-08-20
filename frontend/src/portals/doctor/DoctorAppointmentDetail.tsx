import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Input, Textarea } from "../../components/ui/Input";
import { StatusBadge, UrgencyBadge } from "../../components/ui/Badge";
import { SparkleIcon, ArrowRightIcon } from "../../components/ui/Icons";
import { LoadingState, ErrorState } from "../../components/ui/States";
import { Alert } from "../../components/ui/Alert";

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

      <h1 className="font-display text-2xl text-foreground">{appt.patient.name}</h1>
      <div className="mt-2 flex items-center gap-3">
        <p className="text-sm font-medium text-foreground">{new Date(appt.startTime).toLocaleString()}</p>
        <StatusBadge status={appt.status} />
      </div>

      {appt.symptomsText && (
        <Card className="mt-6">
          <h2 className="text-sm font-semibold text-foreground">Symptoms reported</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{appt.symptomsText}</p>
        </Card>
      )}

      {appt.preVisitSummary && (
        <Card className="mt-4 border-accent/20 bg-accent/[0.03]">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-foreground">AI pre-visit summary</h2>
            {appt.preVisitSummary.llmStatus === "SUCCESS" && <UrgencyBadge urgency={appt.preVisitSummary.urgency} />}
          </div>
          <div className="mb-3 mt-1 flex items-center gap-1.5 text-xs text-muted-foreground">
            <SparkleIcon className="h-3.5 w-3.5 text-accent" />
            AI-generated summary — clinical judgment governs care.
          </div>
          {appt.preVisitSummary.llmStatus === "SUCCESS" ? (
            <>
              <p className="text-sm text-foreground">
                <span className="font-medium">Chief complaint:</span> {appt.preVisitSummary.chiefComplaint}
              </p>
              <ul className="mt-2 space-y-1">
                {appt.preVisitSummary.suggestedQuestions.map((q, i) => (
                  <li key={i} className="flex gap-2 text-sm text-muted-foreground">
                    <span className="text-accent">•</span> {q}
                  </li>
                ))}
              </ul>
            </>
          ) : (
            <p className="text-sm text-muted-foreground">AI summary unavailable — see raw symptoms above.</p>
          )}
        </Card>
      )}

      {appt.postVisitSummary ? (
        <Card className="mt-4">
          <h2 className="text-sm font-semibold text-foreground">Post-visit notes already submitted</h2>
          <p className="mt-1.5 text-sm text-muted-foreground">{appt.postVisitSummary.doctorNotes}</p>
        </Card>
      ) : (
        appt.status === "CONFIRMED" && (
          <Card className="mt-4">
            <h2 className="text-sm font-semibold text-foreground">Submit post-visit notes</h2>
            <Textarea
              placeholder="Clinical notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              rows={5}
              className="mt-3"
            />

            <h3 className="mt-5 text-sm font-semibold text-foreground">Prescription</h3>
            <div className="mt-2 space-y-2">
              {prescription.map((item, i) => (
                <div key={i} className="flex flex-wrap gap-2">
                  <Input placeholder="Drug" value={item.drug} onChange={(e) => updateItem(i, { drug: e.target.value })} className="flex-1 min-w-[120px]" />
                  <Input
                    placeholder="Dosage"
                    value={item.dosage}
                    onChange={(e) => updateItem(i, { dosage: e.target.value })}
                    className="flex-1 min-w-[100px]"
                  />
                  <Input
                    type="number"
                    min={1}
                    max={12}
                    placeholder="Times/day"
                    value={item.frequencyPerDay}
                    onChange={(e) => updateItem(i, { frequencyPerDay: Number(e.target.value) })}
                    className="w-24"
                  />
                  <Input
                    type="number"
                    min={1}
                    max={90}
                    placeholder="Days"
                    value={item.durationDays}
                    onChange={(e) => updateItem(i, { durationDays: Number(e.target.value) })}
                    className="w-20"
                  />
                </div>
              ))}
            </div>
            <Button type="button" variant="ghost" size="sm" onClick={() => setPrescription((items) => [...items, { ...EMPTY_ITEM }])} className="mt-2">
              + Add medication
            </Button>

            {error && (
              <Alert tone="error" className="mt-3">
                {error}
              </Alert>
            )}
            <Button onClick={submit} disabled={submitting || !notes.trim()} className="mt-4">
              {submitting ? "Submitting..." : "Submit post-visit summary"}
            </Button>
          </Card>
        )
      )}
    </div>
  );
}
