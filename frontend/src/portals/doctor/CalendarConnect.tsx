import { useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { api } from "../../api/client";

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
    <div style={{ maxWidth: 480, margin: "20px auto" }}>
      <h2>Google Calendar</h2>
      {error && <p style={{ color: "crimson" }}>{error}</p>}
      {connected === null && <p>Loading...</p>}
      {connected === true && (
        <>
          <p>Your Google Calendar is connected. Appointments are synced automatically.</p>
          <button onClick={disconnect}>Disconnect</button>
        </>
      )}
      {connected === false && (
        <>
          <p>Connect your Google Calendar so booked appointments appear automatically, with your patient invited.</p>
          <button onClick={connect}>Connect Google Calendar</button>
        </>
      )}
    </div>
  );
}
