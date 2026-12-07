import { describe, it, expect } from "vitest";
import { computeLevel } from "@/lib/level";

describe("computeLevel", () => {
  it("is beginner by default (no attempts, no hours)", () => {
    expect(computeLevel(0, 0, 0).level).toBe("beginner");
  });

  it("reaches intermediate at exactly the boundary (6h, avg 6, 2 attempts)", () => {
    expect(computeLevel(6, 6, 2).level).toBe("intermediate");
  });

  it("stays beginner just below each intermediate threshold", () => {
    expect(computeLevel(5.9, 6, 2).level).toBe("beginner"); // hours short
    expect(computeLevel(6, 5.9, 2).level).toBe("beginner"); // avg short
    expect(computeLevel(6, 6, 1).level).toBe("beginner"); // attempts short
  });

  it("reaches advanced at exactly the boundary (15h, avg 8, 3 attempts)", () => {
    expect(computeLevel(15, 8, 3).level).toBe("advanced");
  });

  it("stays intermediate just below each advanced threshold", () => {
    expect(computeLevel(14.9, 8, 3).level).toBe("intermediate"); // hours short
    expect(computeLevel(15, 7.9, 3).level).toBe("intermediate"); // avg short
    expect(computeLevel(15, 8, 2).level).toBe("intermediate"); // attempts short
  });

  it("a high average cannot bypass done hours", () => {
    expect(computeLevel(0, 10, 5).level).toBe("beginner");
    expect(computeLevel(5, 10, 5).level).toBe("beginner");
  });

  it("done hours cannot bypass the coach average", () => {
    expect(computeLevel(20, 3, 5).level).toBe("beginner");
  });

  it("next-level caption is null at advanced, present otherwise", () => {
    expect(computeLevel(15, 8, 3).next).toBeNull();
    expect(computeLevel(6, 6, 2).next).toContain("Advanced");
    expect(computeLevel(0, 0, 0).next).toContain("Intermediate");
  });
});
