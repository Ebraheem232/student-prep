import { describe, it, expect, beforeAll, afterAll } from "vitest";
import {
  createSessionValue,
  verifySessionValue,
  sessionCookieOptions,
  getSessionCookie,
} from "@/lib/serverSession";

const SECRET = "test-secret-that-is-at-least-32-characters!!";

describe("serverSession", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = SECRET;
  });
  afterAll(() => {
    delete process.env.SESSION_SECRET;
  });

  it("signs and verifies a round-trip session value", () => {
    const value = createSessionValue("user-123", 0);
    const payload = verifySessionValue(value);
    expect(payload).not.toBeNull();
    expect(payload!.uid).toBe("user-123");
    expect(payload!.v).toBe(0);
    expect(payload!.exp).toBeGreaterThan(Date.now());
  });

  it("rejects a tampered signature", () => {
    const value = createSessionValue("user-123", 0);
    const dot = value.lastIndexOf(".");
    const tampered = `${value.slice(0, dot)}.${"0".repeat(64)}`;
    expect(verifySessionValue(tampered)).toBeNull();
    // flipping payload chars also breaks the signature
    expect(verifySessionValue(`x${value}`)).toBeNull();
  });

  it("rejects an expired cookie", () => {
    const past = new Date(Date.now() - 20 * 24 * 60 * 60 * 1000); // 20 days ago
    const value = createSessionValue("user-123", 0, past);
    expect(verifySessionValue(value)).toBeNull();
  });

  it("rejects malformed values and missing cookies", () => {
    expect(verifySessionValue(undefined)).toBeNull();
    expect(verifySessionValue(null)).toBeNull();
    expect(verifySessionValue("")).toBeNull();
    expect(verifySessionValue("nodot")).toBeNull();
    expect(verifySessionValue(".onlysig")).toBeNull();
  });

  it("wrong session_version is detected by the payload (caller compares)", () => {
    // the lib returns the payload; the version check happens against the DB.
    // Here: the value carries the version it was created with.
    const v0 = createSessionValue("user-123", 0);
    const v1 = createSessionValue("user-123", 1);
    expect(verifySessionValue(v0)!.v).toBe(0);
    expect(verifySessionValue(v1)!.v).toBe(1);
    // a v0 cookie presented to a v1 user fails the equality check in the caller
    expect(verifySessionValue(v0)!.v).not.toBe(verifySessionValue(v1)!.v);
  });

  it("cookie options: HttpOnly, Lax, Path=/, Secure only in production", () => {
    const opts = sessionCookieOptions(14 * 24 * 60 * 60);
    expect(opts.httpOnly).toBe(true);
    expect(opts.sameSite).toBe("lax");
    expect(opts.path).toBe("/");
    expect(opts.secure).toBe(process.env.NODE_ENV === "production");
  });

  it("extracts the sp_session cookie from a Cookie header", () => {
    const req = new Request("https://example.com", {
      headers: { cookie: "other=1; sp_session=abc.def; more=2" },
    });
    expect(getSessionCookie(req)).toBe("abc.def");
    const none = new Request("https://example.com");
    expect(getSessionCookie(none)).toBeUndefined();
  });
});
