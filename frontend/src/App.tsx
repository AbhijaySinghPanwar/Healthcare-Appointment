import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider } from "./auth/AuthContext";
import { RequireRole } from "./auth/RequireRole";
import { Navbar } from "./components/Navbar";
import { Login } from "./pages/Login";
import { Register } from "./pages/Register";
import { DoctorSearch } from "./portals/patient/DoctorSearch";
import { BookAppointment } from "./portals/patient/BookAppointment";
import { MyAppointments } from "./portals/patient/MyAppointments";
import { AppointmentDetail } from "./portals/patient/AppointmentDetail";
import { DoctorAppointments } from "./portals/doctor/DoctorAppointments";
import { DoctorAppointmentDetail } from "./portals/doctor/DoctorAppointmentDetail";
import { CalendarConnect } from "./portals/doctor/CalendarConnect";
import { AdminDoctors } from "./portals/admin/AdminDoctors";
import { AdminDoctorLeave } from "./portals/admin/AdminDoctorLeave";
import { AdminAppointments } from "./portals/admin/AdminAppointments";
import { AdminFailedItems } from "./portals/admin/AdminFailedItems";

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Navbar />
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />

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
      </AuthProvider>
    </BrowserRouter>
  );
}
