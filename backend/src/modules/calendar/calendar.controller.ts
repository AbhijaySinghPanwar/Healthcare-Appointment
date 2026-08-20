import { Response } from "express";
import * as service from "./calendar.service";
import { AuthedRequest } from "../../middleware/auth";
import { HttpError } from "../../middleware/errorHandler";
import { env } from "../../config/env";

// A normal Bearer-authenticated JSON endpoint, not a server-side redirect: the SPA
// calls this via XHR (carrying the access token) and navigates the browser to the
// returned URL itself. A server-side 302 here would need the refresh cookie to reach
// this path, but that cookie is scoped to /api/auth (ARCHITECTURE.md §16), so this is
// simpler than widening cookie scope just for one redirect.
export async function connect(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  const url = await service.startOAuth(req.user.userId);
  res.json({ url });
}

// Public route — Google calls this with no session at all. Identity comes from
// the signed `state` param (ARCHITECTURE.md §14), not from cookies or a bearer token.
export async function callback(req: AuthedRequest, res: Response) {
  const { code, state } = req.query as { code?: string; state?: string };
  if (!code || !state) throw new HttpError(400, "Missing code or state");
  try {
    await service.handleOAuthCallback(code, state);
    res.redirect(`${env.frontendUrl}/doctor/calendar?connected=1`);
  } catch (err) {
    console.error("[calendar] OAuth callback failed", err);
    res.redirect(`${env.frontendUrl}/doctor/calendar?connected=0`);
  }
}

export async function disconnect(req: AuthedRequest, res: Response) {
  if (!req.user) throw new HttpError(401, "Unauthenticated");
  await service.disconnect(req.user.userId);
  res.status(204).send();
}
