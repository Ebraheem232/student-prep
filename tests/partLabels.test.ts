import { describe, it, expect } from "vitest";
import { computePartLabels } from "@/lib/partLabels";

function t(id: string, resourceId: string, date: string, start: string) {
  return { id, resourceId, date, start };
}

describe("computePartLabels", () => {
  it("labels repeated sessions 1-based in date order", () => {
    const tasks = [
      t("a3", "r1", "2026-12-09", "14:00"),
      t("a1", "r1", "2026-12-07", "08:00"),
      t("a2", "r1", "2026-12-08", "10:00"),
    ];
    const { partOf } = computePartLabels(tasks);
    expect(partOf.get("a1")).toBe("Part 1 of 3");
    expect(partOf.get("a2")).toBe("Part 2 of 3");
    expect(partOf.get("a3")).toBe("Part 3 of 3");
  });

  it("single-session resources get null", () => {
    const { partOf } = computePartLabels([t("x", "r2", "2026-12-07", "08:00")]);
    expect(partOf.get("x")).toBeNull();
  });

  it("labels per resource independently and sorts by start within a day", () => {
    const tasks = [
      t("p2", "rA", "2026-12-07", "10:00"),
      t("p1", "rA", "2026-12-07", "08:00"),
      t("q1", "rB", "2026-12-08", "09:00"),
      t("q2", "rB", "2026-12-09", "09:00"),
    ];
    const { partOf } = computePartLabels(tasks);
    expect(partOf.get("p1")).toBe("Part 1 of 2");
    expect(partOf.get("p2")).toBe("Part 2 of 2");
    expect(partOf.get("q1")).toBe("Part 1 of 2");
    expect(partOf.get("q2")).toBe("Part 2 of 2");
  });
});
