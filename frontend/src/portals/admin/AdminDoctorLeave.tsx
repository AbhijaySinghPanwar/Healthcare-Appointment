import { FormEvent, useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api } from "../../api/client";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { Input, Label } from "../../components/ui/Input";
import { ArrowRightIcon, CalendarIcon } from "../../components/ui/Icons";
import { Alert } from "../../components/ui/Alert";
import { EmptyState, ErrorState } from "../../components/ui/States";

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
  const [loadError, setLoadError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function load() {
    if (!id) return;
    setLoadError(null);
    api
      .get(`/api/admin/doctors/${id}/leave`)
      .then(setLeave)
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load leave records"));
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
    <div className="mx-auto max-w-xl px-5 py-10 sm:px-6">
      <button
        onClick={() => navigate(-1)}
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
      >
        <ArrowRightIcon className="h-3.5 w-3.5 rotate-180" /> Back
      </button>
      <h1 className="font-display text-2xl text-foreground">Doctor leave</h1>

      <Card className="mt-6">
        <form onSubmit={onSubmit} className="flex flex-col gap-4">
          <div>
            <Label htmlFor="startDate">Start date</Label>
            <Input id="startDate" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="endDate">End date</Label>
            <Input id="endDate" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} required />
          </div>
          <div>
            <Label htmlFor="reason">Reason (optional)</Label>
            <Input id="reason" value={reason} onChange={(e) => setReason(e.target.value)} />
          </div>
          {error && <Alert tone="error">{error}</Alert>}
          {message && <Alert tone="success">{message}</Alert>}
          <Button type="submit" disabled={submitting} className="self-start">
            {submitting ? "Saving..." : "Add leave"}
          </Button>
        </form>
      </Card>

      <h2 className="mt-8 text-sm font-semibold text-foreground">Existing leave</h2>
      {loadError ? (
        <div className="mt-3">
          <ErrorState message={loadError} />
        </div>
      ) : (
        <div className="mt-3 grid gap-3">
          {leave.map((l) => (
            <Card key={l.id} className="py-3.5">
              <p className="text-sm text-foreground">
                {new Date(l.startDate).toLocaleDateString()} — {new Date(l.endDate).toLocaleDateString()}
                {l.reason && <span className="text-muted-foreground"> ({l.reason})</span>}
              </p>
            </Card>
          ))}
          {leave.length === 0 && (
            <EmptyState icon={CalendarIcon} title="No leave recorded" description="Leave periods you add will be listed here." />
          )}
        </div>
      )}
    </div>
  );
}
