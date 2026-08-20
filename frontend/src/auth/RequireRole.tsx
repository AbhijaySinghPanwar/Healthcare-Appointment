import { Navigate } from "react-router-dom";
import { ReactNode } from "react";
import { useAuth, Role } from "./AuthContext";
import { LoadingState } from "../components/ui/States";

export function RequireRole({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { role, loading } = useAuth();
  if (loading)
    return (
      <div className="mx-auto max-w-4xl px-5 py-10 sm:px-6">
        <LoadingState rows={2} />
      </div>
    );
  if (!role) return <Navigate to="/login" replace />;
  if (!roles.includes(role)) return <Navigate to="/" replace />;
  return <>{children}</>;
}
