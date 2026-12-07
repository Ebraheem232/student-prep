import { describe, it, expect } from "vitest";
import {
  effectiveHours,
  schedule,
  reschedule,
  PLAN_HORIZON_DAYS,
} from "@/lib/schedule";
import { Gap, Resource, ExistingTask } from "@/lib/types";
import { Temporal } from "@js-temporal/polyfill";

function makeResource(
  id: string,
  type: Resource["type"],
  baseHours: number,
  roleTags = ["Software Developer"],
): Resource {
  return {
    id,
    title: `Resource ${id}`,
    url: "https://example.com",
    type,
    baseHours,
    roleTags,
    skillTag: "skill",
  };
}

const MONDAY = Temporal.PlainDate.from("2026-12-07"); // a Monday

describe("effectiveHours", () => {
  it("multiplies lab hours by 1.5", () => {
    expect(effectiveHours(4, "lab")).toBe(6);
  });
  it("multiplies video hours by 1.25", () => {
    expect(effectiveHours(4, "video")).toBe(5);
  });
  it("keeps course and article hours unchanged", () => {
    expect(effectiveHours(4, "course")).toBe(4);
    expect(effectiveHours(4, "article")).toBe(4);
  });
});

describe("schedule", () => {
  it("filters resources by target role", () => {
    const gaps: Gap[] = [
      { day: 0, start: "14:00", end: "20:00", minutes: 360 },
    ];
    const tasks = schedule(
      [
        makeResource("sd", "course", 2, ["Software Developer"]),
        makeResource("ml", "course", 2, ["AI/ML Engineer"]),
      ],
      gaps,
      10,
      MONDAY,
      "AI/ML Engineer",
    );
    expect(tasks.map((t) => t.resourceId)).toEqual(["ml"]);
  });

  it("never exceeds weeklyHours per week", () => {
    // one 6-hour gap every day of the week
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "14:00",
      end: "20:00",
      minutes: 360,
    }));
    const tasks = schedule(
      [
        makeResource("a", "course", 50),
        makeResource("b", "course", 50),
      ],
      gaps,
      8, // weekly cap: 8 hours
      MONDAY,
      "Software Developer",
    );
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    const hoursWeek1 = week1.reduce((s, t) => s + t.effectiveHours, 0);
    expect(hoursWeek1).toBeLessThanOrEqual(8);
    expect(hoursWeek1).toBeGreaterThan(0);
    // total is capped across the horizon too
    const total = tasks.reduce((s, t) => s + t.effectiveHours, 0);
    expect(total).toBeLessThanOrEqual(8 * 4);
  });

  it("caps any single day at 3 effective hours and sessions at 2 hours", () => {
    // one 6-hour gap every day, generous weekly cap
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "14:00",
      end: "20:00",
      minutes: 360,
    }));
    const tasks = schedule(
      [makeResource("big", "course", 50)],
      gaps,
      40,
      MONDAY,
      "Software Developer",
    );
    const perDay = new Map<string, number>();
    for (const t of tasks) {
      perDay.set(t.date, (perDay.get(t.date) ?? 0) + t.effectiveHours);
    }
    for (const [date, h] of Array.from(perDay)) {
      expect(h).toBeLessThanOrEqual(3.001);
      expect(h).toBeGreaterThan(0);
    }
    // every individual session is at most 2 hours
    for (const t of tasks) {
      expect(t.effectiveHours).toBeLessThanOrEqual(2.001);
    }
  });

  it("spreads weekly_hours=5 across multiple days on an empty timetable", () => {
    // every day fully free 08:00-22:00
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "08:00",
      end: "22:00",
      minutes: 840,
    }));
    const tasks = schedule(
      [makeResource("big", "course", 50)],
      gaps,
      5,
      MONDAY,
      "Software Developer",
    );
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    const perDay = new Map<string, number>();
    for (const t of week1) {
      perDay.set(t.date, (perDay.get(t.date) ?? 0) + t.effectiveHours);
    }
    for (const [date, h] of Array.from(perDay)) {
      expect(h).toBeLessThanOrEqual(3.001);
    }
    const totalWeek1 = week1.reduce((s, t) => s + t.effectiveHours, 0);
    expect(totalWeek1).toBeLessThanOrEqual(5);
    // 5 hours with a 3h daily cap must land on at least 2 different days
    expect(perDay.size).toBeGreaterThanOrEqual(2);
  });

  it("splits a long task across multiple gaps", () => {
    const gaps: Gap[] = [
      { day: 0, start: "14:00", end: "16:00", minutes: 120 },
      { day: 1, start: "14:00", end: "16:00", minutes: 120 },
    ];
    const tasks = schedule([makeResource("big", "course", 5)], gaps, 40, MONDAY, "Software Developer");
    const bigTasks = tasks.filter((t) => t.resourceId === "big");
    expect(bigTasks.length).toBeGreaterThanOrEqual(2);
    // first piece fills the first gap entirely
    expect(bigTasks[0]).toMatchObject({
      date: "2026-12-07",
      start: "14:00",
      end: "16:00",
      effectiveHours: 2,
    });
    // pieces sum back to the full effective hours
    const total = bigTasks.reduce((s, t) => s + t.effectiveHours, 0);
    expect(total).toBeCloseTo(5, 2);
  });

  it("rotates between resources: 3+ eligible resources give 2+ different ones in a week", () => {
    // one long gap per day, generous weekly cap: variety must kick in
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "14:00",
      end: "20:00",
      minutes: 360,
    }));
    const tasks = schedule(
      [
        makeResource("a", "course", 6),
        makeResource("b", "course", 6),
        makeResource("c", "course", 6),
      ],
      gaps,
      12,
      MONDAY,
      "Software Developer",
    );
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    const resources = new Set(week1.map((t) => t.resourceId));
    expect(resources.size).toBeGreaterThanOrEqual(2);
    // no single resource exceeds 4 effective hours in week 1
    const perResource = new Map<string, number>();
    for (const t of week1) {
      perResource.set(t.resourceId, (perResource.get(t.resourceId) ?? 0) + t.effectiveHours);
    }
    for (const h of Array.from(perResource.values())) {
      expect(h).toBeLessThanOrEqual(4.001);
    }
  });

  it("a user with a single eligible resource still gets a full plan", () => {
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "14:00",
      end: "20:00",
      minutes: 360,
    }));
    const tasks = schedule([makeResource("only", "course", 10)], gaps, 12, MONDAY, "Software Developer");
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    const total = week1.reduce((s, t) => s + t.effectiveHours, 0);
    // one resource alone may exceed the 4h variety cap (no alternative exists)
    expect(total).toBeCloseTo(10, 1); // the only resource has 10h total
    expect(week1.every((t) => t.resourceId === "only")).toBe(true);
  });

  it("overflows leftover resources to later days within the horizon", () => {
    // big gap only on Fridays
    const gaps: Gap[] = [
      { day: 4, start: "08:00", end: "20:00", minutes: 720 },
    ];
    const tasks = schedule(
      [makeResource("one", "course", 3), makeResource("two", "course", 3)],
      gaps,
      40,
      MONDAY,
      "Software Developer",
    );
    // both resources get scheduled on future Fridays, not the start week;
    // with the 2h session cap each 3h resource splits into 2 sessions
    const uniqueIds = Array.from(new Set(tasks.map((t) => t.resourceId)));
    expect(uniqueIds.sort()).toEqual(["one", "two"]);
    expect(tasks.every((t) => t.date >= "2026-12-11")).toBe(true);
  });

  it("schedules nothing beyond the 4-week horizon", () => {
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "08:00",
      end: "22:00",
      minutes: 840,
    }));
    const tasks = schedule(
      Array.from({ length: 6 }, (_, i) => makeResource(`r${i}`, "course", 20)),
      gaps,
      84,
      MONDAY,
      "Software Developer",
    );
    const lastDate = tasks.reduce((m, t) => (t.date > m ? t.date : m), "2026-12-07");
    const horizonEnd = MONDAY.add({ days: PLAN_HORIZON_DAYS - 1 }).toString();
    expect(lastDate <= horizonEnd).toBe(true);
  });

  it("orders courses before labs before articles before videos", () => {
    const gaps: Gap[] = [
      { day: 0, start: "14:00", end: "19:00", minutes: 300 },
    ];
    const tasks = schedule(
      [
        makeResource("video1", "video", 1),
        makeResource("article1", "article", 1),
        makeResource("lab1", "lab", 1),
        makeResource("course1", "course", 1),
      ],
      gaps,
      40,
      MONDAY,
      "Software Developer",
    );
    // order preserved: course (1h), lab (1.5h), article (1h; the remaining
    // 0.5h is below the 45-min session minimum and moves to a later gap),
    // video (1.25h)
    expect(tasks.map((t) => t.resourceId)).toEqual([
      "course1",
      "lab1",
      "article1",
      "video1",
    ]);
  });

  it("does not place tasks in gaps shorter than 45 minutes", () => {
    const gaps: Gap[] = [
      { day: 0, start: "14:00", end: "14:20", minutes: 20 },
    ];
    const tasks = schedule([makeResource("r", "course", 1)], gaps, 40, MONDAY, "Software Developer");
    expect(tasks).toHaveLength(0);
  });

  it("skips a 30-minute gap but places a task in a 45-minute gap", () => {
    // 30-min gap: too short for the 45-min minimum session
    const shortGap: Gap[] = [{ day: 0, start: "14:00", end: "14:30", minutes: 30 }];
    expect(schedule([makeResource("a", "course", 1)], shortGap, 40, MONDAY, "Software Developer")).toHaveLength(0);

    // 45-min gap: exactly at the minimum, gets a 45-min session
    const okGap: Gap[] = [{ day: 0, start: "14:00", end: "14:45", minutes: 45 }];
    const tasks = schedule([makeResource("b", "course", 1)], okGap, 40, MONDAY, "Software Developer");
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({
      date: "2026-12-07",
      start: "14:00",
      end: "14:45",
      effectiveHours: 0.75,
    });
  });

  it("skips resources whose effective hours are fully done, keeps partially-done ones", () => {
    const gaps: Gap[] = [
      { day: 0, start: "14:00", end: "18:00", minutes: 240 },
      { day: 1, start: "14:00", end: "18:00", minutes: 240 },
    ];
    // two 4h courses = 4h effective each
    const done = new Map<string, number>([
      ["full", 4], // completely done
      ["half", 2], // half done
    ]);
    const tasks = schedule(
      [makeResource("full", "course", 4), makeResource("half", "course", 4)],
      gaps,
      40,
      MONDAY,
      "Software Developer",
      done,
    );
    expect(tasks.every((t) => t.resourceId !== "full")).toBe(true);
    const halfTotal = tasks
      .filter((t) => t.resourceId === "half")
      .reduce((s, t) => s + t.effectiveHours, 0);
    expect(halfTotal).toBeCloseTo(2, 2); // only the remaining 2h
  });

  it("counts already-done hours toward the weekly cap", () => {
    // one 6h gap every day; cap 8h; 3h already done this week
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "14:00",
      end: "20:00",
      minutes: 360,
    }));
    const doneHoursByWeek = new Map<string, number>([
      [MONDAY.toString(), 3],
    ]);
    const tasks = schedule(
      [makeResource("a", "course", 50)],
      gaps,
      8,
      MONDAY,
      "Software Developer",
      new Map(),
      doneHoursByWeek,
    );
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    const hoursWeek1 = week1.reduce((s, t) => s + t.effectiveHours, 0);
    // 3h already done + newly scheduled must stay within the 8h cap
    expect(hoursWeek1).toBeLessThanOrEqual(8 - 3);
  });
});

describe("reschedule", () => {
  const gaps: Gap[] = [
    { day: 2, start: "10:00", end: "14:00", minutes: 240 }, // Wednesday
  ];

  function makeTask(
    id: string,
    date: string,
    status: "todo" | "done" = "todo",
  ): ExistingTask {
    return {
      id,
      resourceId: "r1",
      date,
      start: "10:00",
      end: "12:00",
      effectiveHours: 2,
      status,
    };
  }

  it("moves a past unfinished task to the next available gap", () => {
    const today = Temporal.PlainDate.from("2026-12-09"); // Wednesday
    const result = reschedule([makeTask("t1", "2026-12-08")], gaps, today);
    const moved = result.find((t) => t.id === "t1")!;
    expect(moved.date).toBe("2026-12-09");
    expect(moved.start).toBe("10:00");
    expect(moved.end).toBe("12:00");
  });

  it("keeps done tasks and future tasks untouched", () => {
    const today = Temporal.PlainDate.from("2026-12-09");
    const result = reschedule(
      [
        makeTask("done-past", "2026-12-08", "done"),
        makeTask("future", "2026-12-16"),
      ],
      gaps,
      today,
    );
    expect(result.find((t) => t.id === "done-past")!.date).toBe("2026-12-08");
    expect(result.find((t) => t.id === "future")!.date).toBe("2026-12-16");
  });

  it("pushes a task past its past date when no gap exists this week (overflow)", () => {
    const today = Temporal.PlainDate.from("2026-12-10"); // Thursday
    const result = reschedule([makeTask("t1", "2026-12-08")], gaps, today);
    // Wednesday gap is already past; next Wednesday is 2026-12-16
    expect(result.find((t) => t.id === "t1")!.date).toBe("2026-12-16");
  });

  it("returns tasks unchanged when nothing needs moving", () => {
    const today = Temporal.PlainDate.from("2026-12-09");
    const input = [makeTask("t1", "2026-12-09"), makeTask("t2", "2026-12-10", "done")];
    expect(reschedule(input, gaps, today)).toEqual(input);
  });

  it("does not double-book a gap already taken by a future task", () => {
    const today = Temporal.PlainDate.from("2026-12-09");
    const future = makeTask("future", "2026-12-09"); // 10:00-12:00
    const past = makeTask("past", "2026-12-08"); // 10:00-12:00, 2h
    const result = reschedule([future, past], gaps, today);
    const moved = result.find((t) => t.id === "past")!;
    // 'future' occupies 10:00-12:00 in the 10:00-14:00 gap, so 'past'
    // is placed right after it, within the same gap
    expect(moved.date).toBe("2026-12-09");
    expect(moved.start).toBe("12:00");
    expect(moved.end).toBe("14:00");
  });
});
