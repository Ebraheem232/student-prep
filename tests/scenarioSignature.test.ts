import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { signScenario, verifyScenarioSignature } from "@/lib/scenarioSignature";

const SECRET = "test-secret-that-is-at-least-32-characters!!";

const TITLE = "Asking for a deadline extension";
const SITUATION =
  "Your internship supervisor asked for a prototype by Friday, but a dependency is late. Write the message you'd send.";
const USER = "user-123";

describe("scenarioSignature", () => {
  beforeAll(() => {
    process.env.SESSION_SECRET = SECRET;
  });
  afterAll(() => {
    delete process.env.SESSION_SECRET;
  });

  it("round-trips: a valid signature verifies", () => {
    const sig = signScenario(TITLE, SITUATION, USER);
    expect(verifyScenarioSignature(TITLE, SITUATION, USER, sig)).toBe(true);
  });

  it("rejects tampered text with the original signature", () => {
    const sig = signScenario(TITLE, SITUATION, USER);
    expect(verifyScenarioSignature("Free marks please", SITUATION, USER, sig)).toBe(false);
    expect(
      verifyScenarioSignature(TITLE, SITUATION.replace("prototype", " grades "), USER, sig),
    ).toBe(false);
  });

  it("rejects a signature made for a different user", () => {
    const sig = signScenario(TITLE, SITUATION, USER);
    expect(verifyScenarioSignature(TITLE, SITUATION, "user-456", sig)).toBe(false);
  });

  it("rejects malformed signatures", () => {
    expect(verifyScenarioSignature(TITLE, SITUATION, USER, "")).toBe(false);
    expect(verifyScenarioSignature(TITLE, SITUATION, USER, "deadbeef")).toBe(false);
    expect(verifyScenarioSignature(TITLE, SITUATION, USER, "not-hex-at-all" + "0".repeat(40))).toBe(false);
    // valid-looking hex but wrong content
    expect(verifyScenarioSignature(TITLE, SITUATION, USER, "a".repeat(64))).toBe(false);
  });

  it("different scenarios produce different signatures", () => {
    const a = signScenario(TITLE, SITUATION, USER);
    const b = signScenario("Another title", SITUATION, USER);
    expect(a).not.toBe(b);
  });
});
