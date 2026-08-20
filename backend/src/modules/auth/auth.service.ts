import bcrypt from "bcryptjs";
import { prisma } from "../../db/prisma";
import { HttpError } from "../../middleware/errorHandler";
import { signAccessToken, signRefreshToken, verifyRefreshToken } from "../../lib/jwt";
import { Role } from "@prisma/client";

const BCRYPT_ROUNDS = 12;

export async function registerPatient(input: { email: string; password: string; name: string; phone?: string }) {
  const existing = await prisma.user.findUnique({ where: { email: input.email } });
  if (existing) throw new HttpError(409, "An account with this email already exists");

  const passwordHash = await bcrypt.hash(input.password, BCRYPT_ROUNDS);
  const user = await prisma.user.create({
    data: {
      email: input.email,
      passwordHash,
      name: input.name,
      phone: input.phone,
      role: Role.patient,
    },
  });
  return issueTokens(user.id, user.role, user.tokenVersion);
}

export async function login(email: string, password: string) {
  const user = await prisma.user.findUnique({ where: { email } });
  if (!user) throw new HttpError(401, "Invalid email or password");

  const valid = await bcrypt.compare(password, user.passwordHash);
  if (!valid) throw new HttpError(401, "Invalid email or password");

  return issueTokens(user.id, user.role, user.tokenVersion);
}

export async function refresh(refreshToken: string) {
  let claims;
  try {
    claims = verifyRefreshToken(refreshToken);
  } catch {
    throw new HttpError(401, "Invalid or expired refresh token");
  }

  const user = await prisma.user.findUnique({ where: { id: claims.userId } });
  if (!user || user.tokenVersion !== claims.tokenVersion) {
    throw new HttpError(401, "Refresh token no longer valid");
  }

  return issueTokens(user.id, user.role, user.tokenVersion);
}

export async function logoutAll(userId: string) {
  await prisma.user.update({ where: { id: userId }, data: { tokenVersion: { increment: 1 } } });
}

function issueTokens(userId: string, role: Role, tokenVersion: number) {
  return {
    accessToken: signAccessToken({ userId, role }),
    refreshToken: signRefreshToken({ userId, tokenVersion }),
    role,
  };
}
