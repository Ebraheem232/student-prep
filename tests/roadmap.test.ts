import { describe, it, expect } from "vitest";
import { groupByWeek, weekStartOf } from "@/lib/roadmap";
import { RoadmapTask } from "@/lib/roadmap";

function task(id: string, date: string, start: string, end: string, hours: number, status: "todo" | "done" = "todo"): RoadmapTask {
  return { id, resourceId: `res-${id}`, date, start, end, effective_hours: hours, status, title: `T ${id}`, url: "https://example.com", type: "course" };
}

describe("weekStartOf", () => {
  it("maps Monday to itself", () => {
    expect(weekStartOf("2026-12-07")).toBe("2026-12-07");
  });
  it("maps Sunday to the previous Monday", () => {
    expect(weekStartOf("2026-12-13")).toBe("2026-12-07");
  });
  it("maps mid-week days back to Monday", () => {
    expect(weekStartOf("2026-12-09")).toBe("2026-12-07"); // Wed
    expect(weekStartOf("2026-12-12")).toBe("2026-12-07"); // Sat
  });
  it("crosses month boundaries", () => {
    expect(weekStartOf("2026-12-01")).toBe("2026-11-30"); // Tue Dec 1 -> Mon Nov 30
  });
});

describe("groupByWeek", () => {
  it("groups tasks into sorted Monday-based weeks with hour totals", () => {
    const tasks = [
      task("a", "2026-12-07", "08:00", "10:00", 2),
      task("b", "2026-12-13", "14:00", "16:00", 2, "done"),
      task("c", "2026-12-14", "09:00", "10:00", 1),
      task("d", "2026-12-08", "11:00", "12:00", 1, "done"),
    ];
    const weeks = groupByWeek(tasks);
    expect(weeks.map((w) => w.weekStart)).toEqual(["2026-12-07", "2026-12-14"]);
    // week 1: Mon + Tue (Sun 13 Dec belongs to the Mon 7 Dec week)
    const w1 = weeks[0];
    expect(w1.tasks.map((t) => t.id).sort()).toEqual(["a", "b", "d"]);
    expect(w1.totalHours).toBe(5);
    expect(w1.doneHours).toBe(3);
    // week 2: only Mon 14 Dec
    expect(weeks[1].tasks.map((t) => t.id)).toEqual(["c"]);
    expect(weeks[1].totalHours).toBe(1);
    expect(weeks[1].doneHours).toBe(0);
  });

  it("sorts tasks within a week by date then start time", () => {
    const tasks = [
      task("x", "2026-12-08", "14:00", "15:00", 1),
      task("y", "2026-12-08", "09:00", "10:00", 1),
      task("z", "2026-12-07", "16:00", "17:00", 1),
    ];
    const weeks = groupByWeek(tasks);
    expect(weeks[0].tasks.map((t) => t.id)).toEqual(["z", "y", "x"]);
  });

  it("returns empty for no tasks", () => {
    expect(groupByWeek([])).toEqual([]);
  });
});
