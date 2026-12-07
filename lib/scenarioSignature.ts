import { createHmac, timingSafeEqual } from "crypto";

/**
 * HMAC signatures for AI-generated coach scenarios.
 *
 * Generated scenarios are never stored in the DB; the client round-trips
 * {title, situation, signature} and the scoring route verifies the signature
 * (over title + situation + userId) so users cannot inject their own text.
 * The key is the existing SESSION_SECRET.
 */

function getSecret(): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("SESSION_SECRET must be set (at least 32 characters)");
  }
  return secret;
}

function scenarioKey(title: string, situation: string, userId: string): string {
  return JSON.stringify([title, situation, userId]);
}

/** Sign one scenario for one user. */
export function signScenario(title: string, situation: string, userId: string): string {
  return createHmac("sha256", getSecret()).update(scenarioKey(title, situation, userId)).digest("hex");
}

/** Constant-time signature check for a scenario submitted for scoring. */
export function verifyScenarioSignature(
  title: string,
  situation: string,
  userId: string,
  signature: string,
): boolean {
  if (typeof signature !== "string" || !/^[0-9a-f]{64}$/.test(signature)) return false;
  const expected = signScenario(title, situation, userId);
  const a = Buffer.from(signature, "utf-8");
  const b = Buffer.from(expected, "utf-8");
  return a.length === b.length && timingSafeEqual(a, b);
}
