import { useEffect, useState } from "react";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Select } from "../../components/ui/Input";
import { StatusBadge } from "../../components/ui/Badge";
import { TableWrapper, Table, THead, TH, TR, TD } from "../../components/ui/Table";
import { LoadingState, EmptyState, ErrorState } from "../../components/ui/States";
import { CalendarIcon } from "../../components/ui/Icons";

interface AppointmentRow {
  id: string;
  startTime: string;
  status: string;
  patient: { name: string; email: string };
  doctor: { specialization: string; user: { name: string } };
}

const STATUSES = ["HELD", "CONFIRMED", "EXPIRED", "CANCELLED", "CANCELLED_BY_LEAVE", "COMPLETED"];

export function AdminAppointments() {
  const [appointments, setAppointments] = useState<AppointmentRow[]>([]);
  const [status, setStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setLoading(true);
    setError(null);
    const query = status ? `?status=${status}` : "";
    api
      .get(`/api/admin/appointments${query}`)
      .then(setAppointments)
      .catch((err) => setError(err instanceof Error ? err.message : "Could not load appointments"))
      .finally(() => setLoading(false));
  }, [status]);

  return (
    <div className="mx-auto max-w-6xl px-5 py-10 sm:px-6">
      <PageHeader
        eyebrow="Admin portal"
        title="All appointments"
        description="Every booking across the clinic, filterable by lifecycle status."
        action={
          <div>
            <label htmlFor="status-filter" className="sr-only">
              Filter by status
            </label>
            <Select id="status-filter" value={status} onChange={(e) => setStatus(e.target.value)} className="w-auto min-w-[180px]">
              <option value="">All statuses</option>
              {STATUSES.map((s) => (
                <option key={s} value={s}>
                  {s.replace(/_/g, " ")}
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
      ) : appointments.length === 0 ? (
        <EmptyState
          icon={CalendarIcon}
          title="No appointments found"
          description={status ? "No appointments match this status filter." : "Bookings will appear here as patients schedule them."}
        />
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
              {appointments.map((a) => (
                <TR key={a.id}>
                  <TD className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                    {new Date(a.startTime).toLocaleString([], {
                      day: "numeric",
                      month: "short",
                      year: "numeric",
                      hour: "2-digit",
                      minute: "2-digit",
                    })}
                  </TD>
                  <TD>
                    <span className="font-medium">{a.patient.name}</span>
                    <span className="block text-xs text-muted-foreground">{a.patient.email}</span>
                  </TD>
                  <TD className="text-muted-foreground">
                    Dr. {a.doctor.user.name}
                    <span className="block text-xs">{a.doctor.specialization}</span>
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
    </div>
  );
}
