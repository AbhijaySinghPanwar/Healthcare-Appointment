import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";

interface Doctor {
  id: string;
  specialization: string;
  bio: string | null;
  user: { name: string };
}

export function DoctorSearch() {
  const [specializations, setSpecializations] = useState<string[]>([]);
  const [specialization, setSpecialization] = useState("");
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    api.get("/api/doctors/specializations").then(setSpecializations).catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    const query = specialization ? `?specialization=${encodeURIComponent(specialization)}` : "";
    api
      .get(`/api/doctors${query}`)
      .then(setDoctors)
      .finally(() => setLoading(false));
  }, [specialization]);

  return (
    <div style={{ maxWidth: 720, margin: "20px auto" }}>
      <h2>Find a doctor</h2>
      <select value={specialization} onChange={(e) => setSpecialization(e.target.value)}>
        <option value="">All specializations</option>
        {specializations.map((s) => (
          <option key={s} value={s}>
            {s}
          </option>
        ))}
      </select>

      {loading && <p>Loading...</p>}
      <ul style={{ listStyle: "none", padding: 0 }}>
        {doctors.map((d) => (
          <li key={d.id} style={{ border: "1px solid #ddd", borderRadius: 8, padding: 12, marginTop: 10 }}>
            <strong>Dr. {d.user.name}</strong> — {d.specialization}
            {d.bio && <p style={{ margin: "6px 0" }}>{d.bio}</p>}
            <Link to={`/patient/book/${d.id}`}>Book appointment</Link>
          </li>
        ))}
        {!loading && doctors.length === 0 && <p>No doctors found.</p>}
      </ul>
    </div>
  );
}
