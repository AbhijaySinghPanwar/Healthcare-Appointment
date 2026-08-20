import { BrowserRouter, Route, Routes, useLocation } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireRole } from "./auth/RequireRole";
import { Navbar } from "./components/Navbar";
import { Landing } from "./pages/Landing";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { PatientDashboard } from "./portals/patient/PatientDashboard";
import { DoctorSearch } from "./portals/patient/DoctorSearch";
import { BookAppointment } from "./portals/patient/BookAppointment";
import { MyAppointments } from "./portals/patient/MyAppointments";
import { AppointmentDetail } from "./portals/patient/AppointmentDetail";
import { DoctorDashboard } from "./portals/doctor/DoctorDashboard";
import { DoctorAppointments } from "./portals/doctor/DoctorAppointments";
import { DoctorAppointmentDetail } from "./portals/doctor/DoctorAppointmentDetail";
import { CalendarConnect } from "./portals/doctor/CalendarConnect";
import { AdminDashboard } from "./portals/admin/AdminDashboard";
import { AdminDoctors } from "./portals/admin/AdminDoctors";
import { AdminDoctorLeave } from "./portals/admin/AdminDoctorLeave";
import { AdminAppointments } from "./portals/admin/AdminAppointments";
import { AdminFailedItems } from "./portals/admin/AdminFailedItems";

// The landing page carries its own marketing header and the auth screens are
// full-bleed split layouts with their own branding, so the shared portal Navbar
// is suppressed on both. Needs to live inside BrowserRouter to read the location.
const CHROMELESS_ROUTES = ["/", "/login", "/register"];

function AppShell() {
  const { pathname } = useLocation();
  const hideNavbar = CHROMELESS_ROUTES.includes(pathname);

  return (
    <>
      {!hideNavbar && <Navbar />}
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/login" element={<Login />} />
        <Route path="/register" element={<Register />} />

        <Route
          path="/patient/dashboard"
          element={
            <RequireRole roles={["patient"]}>
              <PatientDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/patient/search"
          element={
            <RequireRole roles={["patient"]}>
              <DoctorSearch />
            </RequireRole>
          }
        />
        <Route
          path="/patient/book/:doctorId"
          element={
            <RequireRole roles={["patient"]}>
              <BookAppointment />
            </RequireRole>
          }
        />
        <Route
          path="/patient/appointments"
          element={
            <RequireRole roles={["patient"]}>
              <MyAppointments />
            </RequireRole>
          }
        />
        <Route
          path="/patient/appointments/:id"
          element={
            <RequireRole roles={["patient"]}>
              <AppointmentDetail />
            </RequireRole>
          }
        />

        <Route
          path="/doctor/dashboard"
          element={
            <RequireRole roles={["doctor"]}>
              <DoctorDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/doctor/appointments"
          element={
            <RequireRole roles={["doctor"]}>
              <DoctorAppointments />
            </RequireRole>
          }
        />
        <Route
          path="/doctor/appointments/:id"
          element={
            <RequireRole roles={["doctor"]}>
              <DoctorAppointmentDetail />
            </RequireRole>
          }
        />
        <Route
          path="/doctor/calendar"
          element={
            <RequireRole roles={["doctor"]}>
              <CalendarConnect />
            </RequireRole>
          }
        />

        <Route
          path="/admin/dashboard"
          element={
            <RequireRole roles={["admin"]}>
              <AdminDashboard />
            </RequireRole>
          }
        />
        <Route
          path="/admin/doctors"
          element={
            <RequireRole roles={["admin"]}>
              <AdminDoctors />
            </RequireRole>
          }
        />
        <Route
          path="/admin/doctors/:id/leave"
          element={
            <RequireRole roles={["admin"]}>
              <AdminDoctorLeave />
            </RequireRole>
          }
        />
        <Route
          path="/admin/appointments"
          element={
            <RequireRole roles={["admin"]}>
              <AdminAppointments />
            </RequireRole>
          }
        />
        <Route
          path="/admin/failed-items"
          element={
            <RequireRole roles={["admin"]}>
              <AdminFailedItems />
            </RequireRole>
          }
        />
      </Routes>
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </BrowserRouter>
  );
}
