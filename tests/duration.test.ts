import { describe, it, expect } from "vitest";
import { formatDuration } from "@/lib/duration";

describe("formatDuration", () => {
  it("formats whole hours as '2h'", () => {
    expect(formatDuration(2)).toBe("2h");
    expect(formatDuration(1)).toBe("1h");
  });

  it("formats hour+minute mixes as '1h 25m'", () => {
    // the roadmap Focus bug: 1.4166666666666667 displayed raw
    expect(formatDuration(1.4166666666666667)).toBe("1h 25m");
    expect(formatDuration(1.55)).toBe("1h 33m");
  });

  it("formats sub-hour values as minutes", () => {
    expect(formatDuration(0.75)).toBe("45m");
    expect(formatDuration(0.5)).toBe("30m");
  });

  it("rounds to the nearest minute", () => {
    expect(formatDuration(2.006)).toBe("2h");
    expect(formatDuration(0.999)).toBe("1h");
  });
});
