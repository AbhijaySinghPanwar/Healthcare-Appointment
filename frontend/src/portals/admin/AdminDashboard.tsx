import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { StatCard } from "../../components/ui/StatCard";
import { StatusBadge } from "../../components/ui/Badge";
import { LoadingState, ErrorState, EmptyState } from "../../components/ui/States";
import { TableWrapper, Table, THead, TH, TR, TD } from "../../components/ui/Table";
import { buttonVariants } from "../../components/ui/Button";
import { CalendarIcon, UsersIcon, CheckCircleIcon, AlertIcon } from "../../components/ui/Icons";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  patient: { name: string };
  doctor: { specialization: string; user: { name: string } };
}

interface Doctor {
  id: string;
}

export function AdminDashboard() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [doctors, setDoctors] = useState<Doctor[]>([]);
  const [failedCount, setFailedCount] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([api.get("/api/admin/appointments"), api.get("/api/doctors")])
      .then(([appts, docs]) => {
        setAppointments(appts);
        setDoctors(docs);
      })
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load dashboard data"))
      .finally(() => setLoading(false));

    // Supplementary — a failure here must not blank the whole dashboard.
    api
      .get("/api/admin/failed-items")
      .then((d) => setFailedCount(d.notifications.length + d.calendarSync.length))
      .catch(() => setFailedCount(null));
  }, []);

  const confirmed = appointments.filter((a) => a.status === "CONFIRMED");
  const completed = appointments.filter((a) => a.status === "COMPLETED");
  const recent = appointments.slice(0, 8);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Admin portal"
        title="Clinic overview"
        description="Doctors, appointment volume, and the health of background delivery jobs."
        action={
          <Link to="/admin/doctors" className={buttonVariants()}>
            Manage doctors
          </Link>
        }
      />

      {error && <ErrorState message={error} />}

      {!error && (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <StatCard label="Doctors" value={doctors.length} icon={UsersIcon} accent hint="Active profiles" />
            <StatCard label="Confirmed" value={confirmed.length} icon={CalendarIcon} hint="Currently scheduled" />
            <StatCard label="Completed" value={completed.length} icon={CheckCircleIcon} hint="Visits closed out" />
            <StatCard
              label="Failed items"
              value={failedCount ?? "—"}
              icon={AlertIcon}
              hint={failedCount ? "Need manual attention" : "Nothing stuck"}
            />
          </div>

          <div className="mb-4 mt-10 flex items-end justify-between gap-4">
            <h2 className="font-display text-xl text-foreground">Recent appointments</h2>
            <Link to="/admin/appointments" className="text-sm font-medium text-accent hover:underline">
              View all
            </Link>
          </div>

          {loading ? (
            <LoadingState rows={3} />
          ) : recent.length === 0 ? (
            <EmptyState icon={CalendarIcon} title="No appointments yet" description="Bookings will appear here as patients schedule them." />
          ) : (
            <TableWrapper>
              <Table>
                <THead>
                  <tr>
                    <TH>When</TH>
                    <TH>Patient</TH>
                    <TH>Doctor</TH>
                    <TH>Status</TH>
                  </tr>
                </THead>
                <tbody>
                  {recent.map((a) => (
                    <TR key={a.id}>
                      <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                        {new Date(a.startTime).toLocaleString([], {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </TD>
                      <TD className="font-medium">{a.patient.name}</TD>
                      <TD className="text-muted-foreground">
                        Dr. {a.doctor.user.name}
                        <span className="hidden sm:inline"> · {a.doctor.specialization}</span>
                      </TD>
                      <TD>
                        <StatusBadge status={a.status} />
                      </TD>
                    </TR>
                  ))}
                </tbody>
              </Table>
            </TableWrapper>
          )}
        </>
      )}
    </div>
  );
}
