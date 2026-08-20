import jwt from "jsonwebtoken";
import { env } from "../config/env";
import { Role } from "@prisma/client";

export interface AccessTokenClaims {
  userId: string;
  role: Role;
}

export interface RefreshTokenClaims {
  userId: string;
  tokenVersion: number;
}

export function signAccessToken(claims: AccessTokenClaims): string {
  return jwt.sign(claims, env.jwtAccessSecret, { expiresIn: "15m" });
}

export function verifyAccessToken(token: string): AccessTokenClaims {
  return jwt.verify(token, env.jwtAccessSecret) as AccessTokenClaims;
}

export function signRefreshToken(claims: RefreshTokenClaims): string {
  return jwt.sign(claims, env.jwtRefreshSecret, { expiresIn: "7d" });
}

export function verifyRefreshToken(token: string): RefreshTokenClaims {
  return jwt.verify(token, env.jwtRefreshSecret) as RefreshTokenClaims;
}

// Short-lived signed state for the Google OAuth redirect flow (ARCHITECTURE.md §14).
// The browser navigation to /calendar/connect and Google's callback to
// /calendar/callback cannot carry a Bearer header, so the doctor's identity
// travels in this token instead, doubling as CSRF protection.
export interface OAuthStateClaims {
  doctorId: string;
}

export function signOAuthState(claims: OAuthStateClaims): string {
  return jwt.sign(claims, env.oauthStateSecret, { expiresIn: "10m" });
}

export function verifyOAuthState(token: string): OAuthStateClaims {
  return jwt.verify(token, env.oauthStateSecret) as OAuthStateClaims;
}
