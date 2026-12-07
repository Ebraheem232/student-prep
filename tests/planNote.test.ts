import { describe, it, expect } from "vitest";
import { buildPlanNote } from "@/lib/planNote";
import { Resource } from "@/lib/types";

function res(id: string, baseHours: number, roleTags: string[], type: Resource["type"] = "course"): Resource {
  return { id, title: id, url: "u", type, baseHours, roleTags, skillTag: "s" };
}

/** N weeks starting Mon 2026-12-07; week w has the given day/hours map. */
function weekTasks(weeks: Record<number, number[]>) {
  const out: { date: string; effectiveHours: number }[] = [];
  for (const [w, hours] of Object.entries(weeks)) {
    hours.forEach((h, i) => {
      if (h <= 0) return;
      const date = new Date(Date.UTC(2026, 11, 7 + Number(w) * 7 + i));
      out.push({ date: date.toISOString().slice(0, 10), effectiveHours: h });
    });
  }
  return out;
}

describe("buildPlanNote", () => {
  const daResources = [
    res("a", 4, ["Data Analyst"], "lab"),
    res("b", 4, ["Data Analyst"], "course"),
    res("c", 6, ["Data Analyst"], "course"),
    res("d", 4, ["Data Analyst"], "lab"),
    res("e", 4, ["Data Analyst"], "lab"),
    res("f", 4, ["Data Analyst"], "course"),
  ];
  const done = new Map<string, number>();

  it("content outlasts the horizon: 'cover X of the Y'", () => {
    // 32h available; 4 weeks x 5h placed = 20h (3 weeks + partial 4th)
    const t = weekTasks({ 0: [5], 1: [5], 2: [5], 3: [5], 4: [5] });
    const note = buildPlanNote({
      weeklyHours: 5,
      targetRole: "Data Analyst",
      resources: daResources,
      tasks: t,
      doneHoursByResource: done,
    });
    expect(note).toContain("At 5h/week you'll cover 25h of the 32h Data Analyst content in the next 4 weeks");
    expect(note).not.toContain("fits about");
  });

  it("all content placed: 'finish all ... by <date>'", () => {
    // 32h available; 4 weeks x 8h = 32h placed
    const t = weekTasks({ 0: [8], 1: [8], 2: [8], 3: [8] });
    const note = buildPlanNote({
      weeklyHours: 8,
      targetRole: "Data Analyst",
      resources: daResources,
      tasks: t,
      doneHoursByResource: done,
    });
    expect(note).toContain("you'll finish all 32.0h of Data Analyst content by Mon 28 Dec");
    expect(note).toContain("keep practising in the Coach");
  });

  it("nearly all placed (within 1h) also counts as finished", () => {
    // 32h available, 31.5h placed (>= 32 - 1); weekly hours fully hosted
    const t = weekTasks({ 0: [8], 1: [8], 2: [8], 3: [7.5] });
    const note = buildPlanNote({
      weeklyHours: 8,
      targetRole: "Data Analyst",
      resources: daResources,
      tasks: t,
      doneHoursByResource: done,
    });
    expect(note).toContain("you'll finish all");
  });

  it("weekly hours couldn't fit: 'fits about Xh/week' with the best full week", () => {
    // asked 40h/week; the scheduler tops out at 15h in its best week
    const t = weekTasks({ 0: [12], 1: [12], 2: [15], 3: [4] });
    const bigResources = daResources.concat([res("g", 40, ["Data Analyst"], "lab")]);
    const note = buildPlanNote({
      weeklyHours: 40,
      targetRole: "Data Analyst",
      resources: bigResources,
      tasks: t,
      doneHoursByResource: done,
    });
    expect(note).toContain("You asked for 40h/week; your free time fits about 15.0h/week");
  });

  it("no tasks -> null", () => {
    const note = buildPlanNote({
      weeklyHours: 5,
      targetRole: "Data Analyst",
      resources: daResources,
      tasks: [],
      doneHoursByResource: done,
    });
    expect(note).toBeNull();
  });
});
