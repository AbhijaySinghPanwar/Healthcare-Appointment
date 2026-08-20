import { NextFunction, Request, Response } from "express";
import { verifyAccessToken } from "../lib/jwt";
import { Role } from "@prisma/client";

export interface AuthedRequest extends Request {
  user?: { userId: string; role: Role };
}

export function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const header = req.headers.authorization;
  if (!header?.startsWith("Bearer ")) {
    return res.status(401).json({ error: "Missing or invalid Authorization header" });
  }
  try {
    const claims = verifyAccessToken(header.slice("Bearer ".length));
    req.user = { userId: claims.userId, role: claims.role };
    next();
  } catch {
    return res.status(401).json({ error: "Invalid or expired token" });
  }
}
