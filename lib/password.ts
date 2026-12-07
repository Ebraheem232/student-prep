import { randomBytes, scrypt, timingSafeEqual } from "crypto";
import { promisify } from "util";

const scryptAsync = promisify(scrypt);

const KEY_LENGTH = 64;
const SALT_LENGTH = 16;

/** Hash a password with scrypt; returns "salt:hash" (both hex). */
export async function hashPassword(password: string): Promise<string> {
  const salt = randomBytes(SALT_LENGTH);
  const derived = (await scryptAsync(password, salt, KEY_LENGTH)) as Buffer;
  return `${salt.toString("hex")}:${derived.toString("hex")}`;
}

/**
 * Verify a password against a stored "salt:hash" value using
 * timingSafeEqual. Returns false for any malformed stored value.
 */
export async function verifyPassword(
  password: string,
  stored: string,
): Promise<boolean> {
  const parts = stored.split(":");
  if (parts.length !== 2) return false;
  const [saltHex, hashHex] = parts;
  const salt = Buffer.from(saltHex, "hex");
  const expected = Buffer.from(hashHex, "hex");
  if (salt.length === 0 || expected.length === 0) return false;
  const derived = (await scryptAsync(password, salt, expected.length)) as Buffer;
  if (derived.length !== expected.length) return false;
  return timingSafeEqual(derived, expected);
}

export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

/** Whether an account is currently locked. */
export function isLocked(lockedUntil: string | null | undefined): boolean {
  if (!lockedUntil) return false;
  return new Date(lockedUntil).getTime() > Date.now();
}

/** New locked_until value after hitting the failed-login limit. */
export function lockUntil(now: Date = new Date()): string {
  return new Date(now.getTime() + LOCK_MINUTES * 60 * 1000).toISOString();
}

/** Validate password length (8-72). Returns an error message or null. */
export function passwordError(password: string): string | null {
  if (password.length < 8 || password.length > 72) {
    return "Password must be between 8 and 72 characters";
  }
  return null;
}
