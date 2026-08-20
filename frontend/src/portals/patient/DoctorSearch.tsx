import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { Select } from "../../components/ui/Input";
import { Avatar } from "../../components/ui/Avatar";
import { buttonVariants } from "../../components/ui/Button";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { ArrowRightIcon, UsersIcon } from "../../components/ui/Icons";
import { cn } from "../../lib/cn";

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
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    // Non-critical: the specialization filter degrades to an empty dropdown on
    // failure without blocking the primary doctor list below.
    api
      .get("/api/doctors/specializations")
      .then(setSpecializations)
      .catch(() => {});
  }, []);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const query = specialization ? `?specialization=${encodeURIComponent(specialization)}` : "";
    api
      .get(`/api/doctors${query}`)
      .then(setDoctors)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load doctors"))
      .finally(() => setLoading(false));
  }, [specialization]);

  return (
    <div className="mx-auto max-w-4xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Patient portal"
        title="Find a doctor"
        description="Search by specialization and pick who you'd like to see."
        action={
          <div>
            <label htmlFor="specialization" className="sr-only">
              Filter by specialization
            </label>
            <Select
              id="specialization"
              value={specialization}
              onChange={(e) => setSpecialization(e.target.value)}
              className="w-auto min-w-[200px]"
            >
              <option value="">All specializations</option>
              {specializations.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </Select>
          </div>
        }
      />

      {loading ? (
        <LoadingState rows={3} />
      ) : error ? (
        <ErrorState message={error} />
      ) : doctors.length === 0 ? (
        <EmptyState
          icon={UsersIcon}
          title="No doctors found"
          description={
            specialization
              ? "No doctors match this specialization. Try clearing the filter."
              : "No doctor profiles have been created yet."
          }
        />
      ) : (
        <div className="grid gap-3">
          {doctors.map((d) => (
            <Card key={d.id} hover className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-4">
                <Avatar name={d.user.name} accent className="mt-0.5 h-11 w-11" />
                <div>
                  <p className="font-semibold text-foreground">Dr. {d.user.name}</p>
                  <p className="mt-0.5 font-mono text-xs uppercase tracking-[0.1em] text-accent">{d.specialization}</p>
                  {d.bio && <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">{d.bio}</p>}
                </div>
              </div>
              <Link to={`/patient/book/${d.id}`} className={cn(buttonVariants({ size: "sm" }), "group shrink-0")}>
                Book
                <ArrowRightIcon className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-1" />
              </Link>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
