import { FormEvent, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";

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
  const [submitting, setSubmitting] = useState(false);

  function load() {
    api.get("/api/doctors").then(setDoctors);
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
    <div style={{ maxWidth: 720, margin: "20px auto" }}>
      <h2>Doctors</h2>
      <button onClick={() => setShowForm((v) => !v)}>{showForm ? "Cancel" : "+ Add doctor"}</button>

      {showForm && (
        <form onSubmit={onSubmit} style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
          <input placeholder="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          <input
            type="email"
            placeholder="Email"
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            required
          />
          <input
            type="password"
            placeholder="Temporary password (min 8 chars)"
            value={form.password}
            onChange={(e) => setForm({ ...form, password: e.target.value })}
            minLength={8}
            required
          />
          <input placeholder="Phone (optional)" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          <input
            placeholder="Specialization"
            value={form.specialization}
            onChange={(e) => setForm({ ...form, specialization: e.target.value })}
            required
          />
          <input placeholder="Bio (optional)" value={form.bio} onChange={(e) => setForm({ ...form, bio: e.target.value })} />
          <label>
            Slot duration (minutes)
            <input
              type="number"
              min={5}
              max={240}
              value={form.slotDurationMinutes}
              onChange={(e) => setForm({ ...form, slotDurationMinutes: Number(e.target.value) })}
            />
          </label>
          <label>
            Working hours (JSON, local clinic time)
            <textarea
              value={form.workingHours}
              onChange={(e) => setForm({ ...form, workingHours: e.target.value })}
              rows={8}
              style={{ width: "100%", fontFamily: "monospace" }}
            />
          </label>
          {error && <p style={{ color: "crimson" }}>{error}</p>}
          <button type="submit" disabled={submitting}>
            {submitting ? "Creating..." : "Create doctor"}
          </button>
        </form>
      )}

      <ul style={{ listStyle: "none", padding: 0, marginTop: 16 }}>
        {doctors.map((d) => (
          <li key={d.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12, marginTop: 10 }}>
            <strong>Dr. {d.user.name}</strong> — {d.specialization} ({d.slotDurationMinutes} min slots)
            <div>
              <Link to={`/admin/doctors/${d.id}/leave`}>Manage leave</Link>
            </div>
          </li>
        ))}
      </ul>
    </div>
  );
}
