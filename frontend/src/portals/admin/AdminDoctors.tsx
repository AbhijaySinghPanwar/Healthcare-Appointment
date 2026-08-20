import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { Button, buttonVariants } from "../../components/ui/Button";
import { Input, Textarea, Label } from "../../components/ui/Input";
import { cn } from "../../lib/cn";
import { Alert } from "../../components/ui/Alert";
import { EmptyState, ErrorState } from "../../components/ui/States";
import { Avatar } from "../../components/ui/Avatar";
import { UsersIcon } from "../../components/ui/Icons";

interface Doctor {
  id: string;
  specialization: string;
  slotDurationMinutes: number;
  user: { name: string };
}

const DEFAULT_WORKING_HOURS = `{
  "mon": [["09:00", "13:00"], ["14:00", "17:00"]],
  "tue": [["09:00", "13:00"], ["14:00", "17:00"]],
  "wed": [["09:00", "13:00"], ["14:00", "17:00"]],
  "thu": [["09:00", "13:00"], ["14:00", "17:00"]],
  "fri": [["09:00", "13:00"], ["14:00", "17:00"]]
}`;

export function AdminDoctors() {
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState({
    name: "",
    email: "",
    password: "",
    phone: "",
    specialization: "",
    bio: "",
    slotDurationMinutes: 30,
    workingHours: DEFAULT_WORKING_HOURS,
  });
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  function load() {
    setLoadError(null);
    api
      .get("/api/doctors")
      .then(setDoctors)
      .catch((err) => setLoadError(err instanceof Error ? err.message : "Could not load doctors"));
  }
  useEffect(load, []);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const workingHours = JSON.parse(form.workingHours);
      await api.post("/api/admin/doctors", {
        name: form.name,
        email: form.email,
        password: form.password,
        phone: form.phone || undefined,
        specialization: form.specialization,
        bio: form.bio || undefined,
        slotDurationMinutes: Number(form.slotDurationMinutes),
        workingHours,
      });
      setShowForm(false);
      load();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not create doctor (check working hours JSON)");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Admin portal"
        title="Doctors"
        action={
          <Button variant={showForm ? "outline" : "primary"} onClick={() => setShowForm((v) => !v)}>
            {showForm ? "Cancel" : "+ Add doctor"}
          </Button>
        }
      />

      {showForm && (
        <Card className="mb-6">
          <form onSubmit={onSubmit} className="flex flex-col gap-4">
            <div>
              <Label htmlFor="name">Name</Label>
              <Input id="name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
            </div>
            <div>
              <Label htmlFor="email">Email</Label>
              <Input
                id="email"
                type="email"
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="password">Temporary password (min 8 chars)</Label>
              <Input
                id="password"
                type="password"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                minLength={8}
                required
              />
            </div>
            <div>
              <Label htmlFor="phone">Phone (optional)</Label>
              <Input id="phone" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="specialization">Specialization</Label>
              <Input
                id="specialization"
                value={form.specialization}
                onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                required
              />
            </div>
            <div>
              <Label htmlFor="bio">Bio (optional)</Label>
              <Input id="bio" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
            </div>
            <div>
              <Label htmlFor="slotDuration">Slot duration (minutes)</Label>
              <Input
                id="slotDuration"
                type="number"
                min={5}
                max={240}
                value={form.slotDurationMinutes}
                onChange={(e) => setForm({ ...form, slotDurationMinutes: Number(e.target.value) })}
                className="max-w-[140px]"
              />
            </div>
            <div>
              <Label htmlFor="workingHours">Working hours (JSON, local clinic time)</Label>
              <Textarea
                id="workingHours"
                value={form.workingHours}
                onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
                rows={8}
                className="font-mono text-xs"
              />
            </div>
            {error && <Alert tone="error">{error}</Alert>}
            <Button type="submit" disabled={submitting} className="self-start">
              {submitting ? "Creating..." : "Create doctor"}
            </Button>
          </form>
        </Card>
      )}

      {loadError && (
        <div className="mb-4">
          <ErrorState message={loadError} />
        </div>
      )}

      <div className="grid gap-4">
        {doctors.map((d) => (
          <Card key={d.id} hover className="flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <Avatar name={d.user.name} accent />
              <div>
                <p className="font-semibold text-foreground">Dr. {d.user.name}</p>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  {d.specialization} · {d.slotDurationMinutes} min slots
                </p>
              </div>
            </div>
            <Link to={`/admin/doctors/${d.id}/leave`} className={cn(buttonVariants({ variant: "outline", size: "sm" }))}>
              Manage leave
            </Link>
          </Card>
        ))}
        {doctors.length === 0 && (
          <EmptyState
            icon={UsersIcon}
            title="No doctors yet"
            description="Add the clinic's first doctor to start accepting bookings."
          />
        )}
      </div>
    </div>
  );
}
