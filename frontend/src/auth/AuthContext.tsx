import { createContext, useContext, useEffect, useState, ReactNode } from "react";
import { api, setAccessToken, tryRefresh } from "../api/client";

export type Role = "patient" | "doctor" | "admin";

interface AuthState {
  role: Role | null;
  loading: boolean;
  login: (email: string, password: string) => Promise<Role>;
  register: (email: string, password: string, name: string, phone?: string) => Promise<Role>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [role, setRole] = useState<Role | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      // Restores the session purely from the httpOnly refresh cookie — works even in
      // a fresh tab with no sessionStorage, since the refresh response itself carries
      // the role (re-derived server-side from the verified token, not trusted client state).
      const restoredRole = await tryRefresh();
      if (restoredRole) setRole(restoredRole as Role);
      setLoading(false);
    })();
  }, []);

  async function login(email: string, password: string): Promise<Role> {
    const data = await api.post("/api/auth/login", { email, password });
    setAccessToken(data.accessToken);
    setRole(data.role);
    return data.role;
  }

  async function register(email: string, password: string, name: string, phone?: string): Promise<Role> {
    const data = await api.post("/api/auth/register", { email, password, name, phone });
    setAccessToken(data.accessToken);
    setRole(data.role);
    return data.role;
  }

  async function logout() {
    await api.post("/api/auth/logout").catch(() => {});
    setAccessToken(null);
    setRole(null);
  }

  return <AuthContext.Provider value={{ role, loading, login, register, logout }}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
