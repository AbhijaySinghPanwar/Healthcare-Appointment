import crypto from "crypto";
import { env } from "../config/env";

const ALGO = "aes-256-gcm";

function key(): Buffer {
  const k = Buffer.from(env.calendarTokenEncKey, "hex");
  if (k.length !== 32) {
    throw new Error("CALENDAR_TOKEN_ENC_KEY must be a 32-byte hex string (64 hex chars)");
  }
  return k;
}

// Encrypted form: iv:authTag:ciphertext, all hex — stored as a single string.
export function encrypt(plaintext: string): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key(), iv);
  const ciphertext = Buffer.concat([cipher.update(plaintext, "utf8"), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${iv.toString("hex")}:${authTag.toString("hex")}:${ciphertext.toString("hex")}`;
}

export function decrypt(payload: string): string {
  const [ivHex, tagHex, dataHex] = payload.split(":");
  const decipher = crypto.createDecipheriv(ALGO, key(), Buffer.from(ivHex, "hex"));
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));
  const plaintext = Buffer.concat([decipher.update(Buffer.from(dataHex, "hex")), decipher.final()]);
  return plaintext.toString("utf8");
}

export function sha256(input: string): string {
  return crypto.createHash("sha256").update(input).digest("hex");
}
