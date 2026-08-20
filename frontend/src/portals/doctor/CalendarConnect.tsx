import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client";
import { PageHeader } from "../../components/ui/PageHeader";
import { Card } from "../../components/ui/Card";
import { Button } from "../../components/ui/Button";
import { CalendarIcon } from "../../components/ui/Icons";
import { Alert } from "../../components/ui/Alert";
import { LoadingState } from "../../components/ui/States";
import { cn } from "../../lib/cn";

export function CalendarConnect() {
  const [searchParams] = useSearchParams();
  const [connected, setConnected] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  function load() {
    api.get("/api/doctors/me").then((profile) => setConnected(profile.calendarConnected));
  }

  useEffect(load, []);

  useEffect(() => {
    const result = searchParams.get("connected");
    if (result === "1") load();
    if (result === "0") setError("Google did not complete the connection. Please try again.");
  }, [searchParams]);

  async function connect() {
    setError(null);
    try {
      const { url } = await api.get("/api/doctors/me/calendar/connect");
      window.location.href = url;
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not start Google connection");
    }
  }

  async function disconnect() {
    await api.delete("/api/doctors/me/calendar");
    setConnected(false);
  }

  return (
    <div className="mx-auto max-w-xl px-5 py-10 sm:px-6">
      <PageHeader eyebrow="Doctor portal" title="Google Calendar" />

      {error && (
        <Alert tone="error" className="mb-4">
          {error}
        </Alert>
      )}

      {connected === null && <LoadingState rows={1} />}

      {connected !== null && (
        <Card className={cn("flex items-start gap-4", connected && "border-accent/20 bg-accent/[0.03]")}>
          <div
            className={cn(
              "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl",
              connected ? "bg-accent-gradient text-accent-foreground shadow-accent" : "bg-muted text-muted-foreground"
            )}
          >
            <CalendarIcon className="h-5 w-5" />
          </div>
          <div className="flex-1">
            <div className="mb-1.5 flex items-center gap-2">
              <span
                className={cn("h-1.5 w-1.5 rounded-full", connected ? "animate-pulse-dot bg-emerald-500" : "bg-muted-foreground/50")}
              />
              <p className="font-mono text-[11px] uppercase tracking-[0.12em] text-muted-foreground">
                {connected ? "Connected" : "Not connected"}
              </p>
            </div>
            {connected ? (
              <>
                <p className="text-sm text-foreground">
                  Your Google Calendar is connected. Appointments are synced automatically.
                </p>
                <Button variant="outline" onClick={disconnect} className="mt-4">
                  Disconnect
                </Button>
              </>
            ) : (
              <>
                <p className="text-sm text-foreground">
                  Connect your Google Calendar so booked appointments appear automatically, with your patient invited.
                </p>
                <Button onClick={connect} className="mt-4">
                  Connect Google Calendar
                </Button>
              </>
            )}
          </div>
        </Card>
      )}
    </div>
  );
}
