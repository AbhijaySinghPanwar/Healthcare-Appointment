import { Navigate } from "react-router-dom";
import { ReactNode } from "react";
import { useAuth, Role } from "./AuthContext";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role, loading } = useAuth();
  if (loading) return <p>Loading...</p>;
  if (!role) return <Navigate to="/login" replace />;
  if (!roles.includes(role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
