import { Link, useNavigate } from "react-router-dom";
import { useAuth } from "../auth/AuthContext";

export function Navbar() {
  const { role, logout } = useAuth();
  const navigate = useNavigate();

  async function handleLogout() {
    await logout();
    navigate("/login");
  }

  return (
    <nav style={{ display: "flex", gap: 16, padding: "12px 20px", borderBottom: "1px solid #ddd", alignItems: "center" }}>
      <Link to="/" style={{ fontWeight: 700 }}>
        Healthcare Manager
      </Link>
      {role === "patient" && (
        <>
          <Link to="/patient/search">Find a doctor</Link>
          <Link to="/patient/appointments">My appointments</Link>
        </>
      )}
      {role === "doctor" && (
        <>
          <Link to="/doctor/appointments">My appointments</Link>
          <Link to="/doctor/calendar">Calendar</Link>
        </>
      )}
      {role === "admin" && (
        <>
          <Link to="/admin/doctors">Doctors</Link>
          <Link to="/admin/appointments">Appointments</Link>
          <Link to="/admin/failed-items">Failed items</Link>
        </>
      )}
      <span style={{ flex: 1 }} />
      {role ? (
        <button onClick={handleLogout}>Log out</button>
      ) : (
        <>
          <Link to="/login">Log in</Link>
          <Link to="/register">Register</Link>
        </>
      )}
    </nav>
  );
}
