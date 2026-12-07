import { describe, it, expect } from "vitest";
import {
  hashPassword,
  verifyPassword,
  isLocked,
  lockUntil,
  passwordError,
} from "@/lib/password";

describe("hashPassword / verifyPassword", () => {
  it("verifies the correct password", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(await verifyPassword("correct horse battery", stored)).toBe(true);
  });

  it("rejects a wrong password", async () => {
    const stored = await hashPassword("correct horse battery");
    expect(await verifyPassword("wrong password", stored)).toBe(false);
  });

  it("produces unique salts (two hashes of the same password differ)", async () => {
    const a = await hashPassword("same password");
    const b = await hashPassword("same password");
    expect(a).not.toEqual(b);
    expect(await verifyPassword("same password", a)).toBe(true);
    expect(await verifyPassword("same password", b)).toBe(true);
  });

  it("returns false for malformed stored values", async () => {
    expect(await verifyPassword("password", "not-a-valid-hash")).toBe(false);
    expect(await verifyPassword("password", "")).toBe(false);
    expect(await verifyPassword("password", "onlysalt")).toBe(false);
    expect(await verifyPassword("password", "zz:zz")).toBe(false); // invalid hex
    expect(await verifyPassword("password", ":deadbeef")).toBe(false);
  });

  it("never stores plaintext in the hash output", async () => {
    const stored = await hashPassword("super secret pw");
    expect(stored.includes("super secret pw")).toBe(false);
    expect(stored).toMatch(/^[0-9a-f]+:[0-9a-f]+$/);
  });
});

describe("lockout logic", () => {
  it("isLocked: null/undefined/past timestamps are unlocked", () => {
    expect(isLocked(null)).toBe(false);
    expect(isLocked(undefined)).toBe(false);
    expect(isLocked(new Date(Date.now() - 1000).toISOString())).toBe(false);
  });

  it("isLocked: a future timestamp is locked", () => {
    expect(isLocked(new Date(Date.now() + 60_000).toISOString())).toBe(true);
  });

  it("lockUntil is 15 minutes after the given time", () => {
    const now = new Date("2030-12-07T10:00:00Z");
    const until = lockUntil(now);
    expect(until).toBe("2030-12-07T10:15:00.000Z");
    expect(isLocked(until)).toBe(true);
  });
});

describe("passwordError", () => {
  it("accepts 8-72 characters", () => {
    expect(passwordError("12345678")).toBeNull();
    expect(passwordError("x".repeat(72))).toBeNull();
  });
  it("rejects shorter and longer passwords", () => {
    expect(passwordError("1234567")).toMatch(/8 and 72/);
    expect(passwordError("x".repeat(73))).toMatch(/8 and 72/);
  });
});
