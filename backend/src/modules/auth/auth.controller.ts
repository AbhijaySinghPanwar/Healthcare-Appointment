import { Response } from "express";
import * as authService from "./auth.service";
import { AuthedRequest } from "../../middleware/auth";
import { env } from "../../config/env";

const REFRESH_COOKIE = "refreshToken";

// Deployed per ARCHITECTURE.md §19, frontend (Vercel) and backend (Render) are on
// different registrable domains — a genuinely cross-site relationship, not just
// cross-origin. SameSite=Strict (and Lax) block the cookie on cross-site fetch/XHR
// entirely, which would silently break session refresh in production while still
// working in local dev (localhost:5173/localhost:4000 are same-site, different
// ports only). SameSite=None is required for cross-site delivery, and browsers
// reject SameSite=None without Secure — hence both are tied to the same
// isProduction flag so they can never end up mismatched. Locally (HTTP, same-site)
// Lax is the safe, conventional default.
const REFRESH_COOKIE_OPTS = {
  httpOnly: true,
  secure: env.isProduction,
  sameSite: (env.isProduction ? "none" : "lax") as "none" | "lax",
  maxAge: 7 * 24 * 60 * 60 * 1000,
  path: "/api/auth",
};

export async function register(req: AuthedRequest, res: Response) {
  const { accessToken, refreshToken, role } = await authService.registerPatient(req.body);
  res.cookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTS);
  res.status(201).json({ accessToken, role });
}

export async function login(req: AuthedRequest, res: Response) {
  const { accessToken, refreshToken, role } = await authService.login(req.body.email, req.body.password);
  res.cookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTS);
  res.json({ accessToken, role });
}

export async function refresh(req: AuthedRequest, res: Response) {
  const token = req.cookies?.[REFRESH_COOKIE];
  if (!token) return res.status(401).json({ error: "No refresh token" });
  const { accessToken, refreshToken, role } = await authService.refresh(token);
  res.cookie(REFRESH_COOKIE, refreshToken, REFRESH_COOKIE_OPTS);
  res.json({ accessToken, role });
}

export async function logout(req: AuthedRequest, res: Response) {
  if (req.user) await authService.logoutAll(req.user.userId);
  // Must carry the same secure/sameSite attributes as the original Set-Cookie, or
  // browsers can refuse to process the clearing header for a cross-site
  // SameSite=None; Secure cookie in production.
  res.clearCookie(REFRESH_COOKIE, REFRESH_COOKIE_OPTS);
  res.status(204).send();
}
