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


function weekOf(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const ms = Date.UTC(y, m - 1, d);
  const dow = (new Date(ms).getUTCDay() + 6) % 7;
  return new Date(ms - dow * 86400000).toISOString().slice(0, 10);
}

function noOverlaps(tasks: { date: string; start: string; end: string; effectiveHours: number }[]): boolean {
  const byDay = new Map<string, typeof tasks>();
  for (const t of tasks) {
    const list = byDay.get(t.date) ?? [];
    list.push(t);
    byDay.set(t.date, list);
  }
  for (const list of Array.from(byDay.values())) {
    const sorted = list.slice().sort((a, b) => a.start.localeCompare(b.start));
    for (let i = 1; i < sorted.length; i++) {
      if (sorted[i].start < sorted[i - 1].end) return false;
    }
  }
  return true;
}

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

  it("daily cap is dynamic: high weekly hours spread over usable days, max 6h/day", () => {
    // one 6-hour gap every day (weekdays-only usable: 5 days), 40h/week:
    // dailyCap = ceil(40/5) = 8 -> clamped to the 6h absolute max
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
      expect(h).toBeLessThanOrEqual(6.001); // absolute daily max
      expect(h).toBeGreaterThan(0);
    }
    // every individual session is at most 2 hours
    for (const t of tasks) {
      expect(t.effectiveHours).toBeLessThanOrEqual(2.001);
    }
    // the weekly target is respected
    const week1 = tasks.filter((t) => t.date <= "2026-12-13").reduce((s, t) => s + t.effectiveHours, 0);
    expect(week1).toBeLessThanOrEqual(40.001);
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

  it("splits a long task across multiple gaps and weeks (4-week spread)", () => {
    const gaps: Gap[] = [
      { day: 0, start: "14:00", end: "16:00", minutes: 120 },
      { day: 1, start: "14:00", end: "16:00", minutes: 120 },
    ];
    const tasks = schedule([makeResource("big", "course", 5)], gaps, 40, MONDAY, "Software Developer");
    const bigTasks = tasks.filter((t) => t.resourceId === "big");
    // 5h of content spreads as ~1.25h/week across the 4-week horizon
    expect(bigTasks.length).toBeGreaterThanOrEqual(2);
    expect(bigTasks[0]).toMatchObject({
      date: "2026-12-07",
      start: "14:00",
    });
    // pieces sum back to the full effective hours (up to min-session rounding)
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
    // the user's weekly hours are the target: 10h of content is all placed,
    // across several days, all from the one resource
    const totalAll = tasks.reduce((s, t) => s + t.effectiveHours, 0);
    expect(totalAll).toBeCloseTo(10, 1);
    expect(tasks.every((t) => t.resourceId === "only")).toBe(true);
    // week 1 is capped at 12h and the daily cap of 3h
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    expect(week1.reduce((s, t) => s + t.effectiveHours, 0)).toBeLessThanOrEqual(12.001);
  });

  it("weekly hours are respected: 10h/week and 20h/week give different pacing", () => {
    // 5 resources x 8h = 40h effective; 20h/week must place twice as fast
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "08:00",
      end: "22:00",
      minutes: 840,
    }));
    const resources = ["a", "b", "c", "d", "e"].map((id) => makeResource(id, "course", 8));

    const at10 = schedule(resources, gaps, 10, MONDAY, "Software Developer");
    const at20 = schedule(resources, gaps, 20, MONDAY, "Software Developer");

    const hoursIn = (tasks: ReturnType<typeof schedule>, upto: string) =>
      tasks.filter((t) => t.date <= upto).reduce((s, t) => s + t.effectiveHours, 0);

    // after 1 week: the 10h user placed their full 10h. The 20h user gets
    // the dynamic daily cap: ceil(20/5 weekdays) = 4h/day -> full 20h.
    expect(hoursIn(at10, "2026-12-13")).toBeCloseTo(10, 0);
    expect(hoursIn(at20, "2026-12-13")).toBeCloseTo(20, 0);
    // after 2 weeks the 20h user is further ahead than the 10h user
    expect(hoursIn(at20, "2026-12-20")).toBeGreaterThan(hoursIn(at10, "2026-12-20"));
    // never over the weekly cap
    const perWeek = new Map<string, number>();
    for (const t of at10) perWeek.set(weekOf(t.date), (perWeek.get(weekOf(t.date)) ?? 0) + t.effectiveHours);
    for (const h of Array.from(perWeek.values())) expect(h).toBeLessThanOrEqual(10.001);
    // never overlapping
    expect(noOverlaps(at10)).toBe(true);
    expect(noOverlaps(at20)).toBe(true);
  });

  it("content runs out before week 4 when weekly hours are high: the plan just ends", () => {
    // 20h/week requested, only ~16h of content -> all 16h placed, in < 4 weeks
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "08:00",
      end: "22:00",
      minutes: 840,
    }));
    const resources = ["a", "b", "c", "d"].map((id) => makeResource(id, "course", 4));
    const tasks = schedule(resources, gaps, 20, MONDAY, "Software Developer");

    const total = tasks.reduce((s, t) => s + t.effectiveHours, 0);
    expect(total).toBeCloseTo(16, 1);
    const weekKeys = new Set(tasks.map((t) => weekOf(t.date)));
    expect(weekKeys.size).toBeLessThan(4);
    expect(noOverlaps(tasks)).toBe(true);
  });

  it("10h/week and 20h/week on a lab-heavy role: effective hours and no overlap", () => {
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "08:00",
      end: "22:00",
      minutes: 840,
    }));
    // 6 labs x 3h base = 3h*1.5 = 4.5h effective each = 27h total
    const resources = ["l1", "l2", "l3", "l4", "l5", "l6"].map((id) => makeResource(id, "lab", 3));
    for (const weeklyHours of [10, 20]) {
      const tasks = schedule(resources, gaps, weeklyHours, MONDAY, "Software Developer");
      const perWeek = new Map<string, number>();
      for (const t of tasks) perWeek.set(weekOf(t.date), (perWeek.get(weekOf(t.date)) ?? 0) + t.effectiveHours);
      for (const h of Array.from(perWeek.values())) {
        expect(h).toBeLessThanOrEqual(weeklyHours + 0.001);
      }
      expect(noOverlaps(tasks)).toBe(true);
    }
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
    // 30-min gap: too short for the 45-min minimum session (and too short
    // even for a 30-min remainder session since the gap ends at 30)
    const shortGap: Gap[] = [{ day: 0, start: "14:00", end: "14:30", minutes: 30 }];
    expect(schedule([makeResource("a", "course", 1)], shortGap, 40, MONDAY, "Software Developer")).toHaveLength(0);

    // 45-min gap: exactly at the minimum, gets a 45-min session; the 15-min
    // leftover of the 1h resource lands as a 30-min remainder next week
    const okGap: Gap[] = [{ day: 0, start: "14:00", end: "14:45", minutes: 45 }];
    const tasks = schedule([makeResource("b", "course", 1)], okGap, 40, MONDAY, "Software Developer");
    expect(tasks).toHaveLength(2);
    expect(tasks[0]).toMatchObject({
      date: "2026-12-07",
      start: "14:00",
      end: "14:45",
      effectiveHours: 0.75,
    });
    expect(tasks[1]).toMatchObject({
      date: "2026-12-14",
      start: "14:00",
      end: "14:30",
      effectiveHours: 0.25,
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
  it("N2: 'not before now' clips only TODAY; later days start at 08:00", () => {
    // 19:07 on Mon 7 Dec -> nowMin rounds up to 19:15
    const gaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
      day,
      start: "08:00",
      end: "22:00",
      minutes: 840,
    }));
    const tasks = schedule(
      [makeResource("a", "course", 20)],
      gaps,
      10,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      19 * 60 + 15, // 19:15
    );
    // today's tasks start at/after 19:15
    const today = tasks.filter((t) => t.date === "2026-12-07");
    expect(today.length).toBeGreaterThan(0);
    for (const t of today) {
      const [h, m] = t.start.split(":").map(Number);
      expect(h * 60 + m).toBeGreaterThanOrEqual(19 * 60 + 15);
    }
    // Tuesday's first task can start at 08:00
    const tue = tasks.filter((t) => t.date === "2026-12-08");
    expect(tue.length).toBeGreaterThan(0);
    expect(tue[0].start).toBe("08:00");
    // and the week beyond: Mon 14 Dec also starts at 08:00
    const nextMon = tasks.filter((t) => t.date === "2026-12-14");
    expect(nextMon.length).toBeGreaterThan(0);
    expect(nextMon[0].start).toBe("08:00");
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

describe("include weekends", () => {
  // gaps only on Saturday (day 5) and Sunday (day 6)
  const weekendGaps: Gap[] = [
    { day: 5, start: "09:00", end: "13:00", minutes: 240 }, // Saturday
    { day: 6, start: "09:00", end: "13:00", minutes: 240 }, // Sunday
  ];

  it("never places tasks on weekends by default", () => {
    const tasks = schedule(
      [makeResource("r", "course", 3)],
      weekendGaps,
      10,
      MONDAY,
      "Software Developer",
    );
    expect(tasks).toHaveLength(0);
  });

  it("uses Saturday and Sunday gaps when includeWeekends is true", () => {
    // 2.5h is below the 4-week even-spread threshold, so all of it
    // lands in the first weekend
    const tasks = schedule(
      [makeResource("r", "course", 2.5)],
      weekendGaps,
      10,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      true,
    );
    expect(tasks.length).toBeGreaterThan(0);
    // every task lands on the first Saturday (2026-12-12) or Sunday (2026-12-13)
    for (const t of tasks) {
      expect(["2026-12-12", "2026-12-13"]).toContain(t.date);
    }
  });

  it("respects the weekly cap across all 7 days when weekends are included", () => {
    // weekday + weekend gaps with plenty of room; weekly target 5h
    const allWeekGaps: Gap[] = [
      { day: 0, start: "09:00", end: "13:00", minutes: 240 },
      { day: 5, start: "09:00", end: "13:00", minutes: 240 },
      { day: 6, start: "09:00", end: "13:00", minutes: 240 },
    ];
    const tasks = schedule(
      [makeResource("r", "course", 30)],
      allWeekGaps,
      5,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      true,
    );
    const week1 = tasks.filter((t) => t.date <= "2026-12-13");
    const hours = week1.reduce((s, t) => s + t.effectiveHours, 0);
    // daily cap is 3h: Sat + Sun + Mon can host at most 9h, but the
    // weekly 5h target must still be honoured exactly-ish
    expect(hours).toBeLessThanOrEqual(5 + 0.01);
    expect(hours).toBeGreaterThan(0);
  });

  it("keeps weekend days free on the same gaps without the flag", () => {
    const allWeekGaps: Gap[] = [
      { day: 0, start: "09:00", end: "13:00", minutes: 240 },
      { day: 5, start: "09:00", end: "13:00", minutes: 240 },
      { day: 6, start: "09:00", end: "13:00", minutes: 240 },
    ];
    const tasks = schedule(
      [makeResource("r", "course", 30)],
      allWeekGaps,
      5,
      MONDAY,
      "Software Developer",
    );
    expect(tasks.some((t) => t.date === "2026-12-12")).toBe(false); // Sat
    expect(tasks.some((t) => t.date === "2026-12-13")).toBe(false); // Sun
  });

  it("reschedule skips weekend gaps by default and uses them when enabled", () => {
    // today is Friday; the missed task can only fit on the weekend
    const today = Temporal.PlainDate.from("2026-12-11"); // Friday
    const task: ExistingTask = {
      id: "t1",
      resourceId: "r1",
      date: "2026-12-10",
      start: "10:00",
      end: "12:00",
      effectiveHours: 2,
      status: "todo",
    };

    // without weekends: weekend-only gaps are unusable, so the task
    // keeps its original (missed) placement
    const without = reschedule([task], weekendGaps, today);
    expect(without.find((t) => t.id === "t1")!.date).toBe("2026-12-10");

    // with weekends: this Saturday (2026-12-12)
    const withWeekends = reschedule([task], weekendGaps, today, undefined, true);
    const moved = withWeekends.find((t) => t.id === "t1")!;
    expect(moved.date).toBe("2026-12-12");
    expect(moved.start).toBe("09:00");
  });
});

describe("role-specific resources come first", () => {
  it("single-tag resources are scheduled before multi-tag ones", () => {
    const gaps: Gap[] = [{ day: 0, start: "08:00", end: "22:00", minutes: 840 }];
    const resources = [
      makeResource("shared-sql", "course", 4, ["Data Analyst", "Cybersecurity Analyst"]),
      makeResource("role-tryhackme", "lab", 4, ["Cybersecurity Analyst"]),
      makeResource("shared-python", "course", 4, ["Cybersecurity Analyst", "AI/ML Engineer"]),
      makeResource("role-linux", "lab", 4, ["Cybersecurity Analyst"]),
    ];
    const tasks = schedule(resources, gaps, 40, MONDAY, "Cybersecurity Analyst");
    // first session on the first day must be a role-specific resource
    const first = tasks.filter((t) => t.date === MONDAY.toString()).sort((a, b) => a.start.localeCompare(b.start))[0];
    expect(["role-tryhackme", "role-linux"]).toContain(first.resourceId);
    // and both role-specific ones appear before either shared one overall
    const order = tasks.map((t) => t.resourceId);
    const firstShared = Math.min(order.indexOf("shared-sql"), order.indexOf("shared-python"));
    const lastRoleSpecific = Math.max(order.indexOf("role-tryhackme"), order.indexOf("role-linux"));
    expect(lastRoleSpecific).toBeLessThan(firstShared);
  });
});

describe("content loss and exact weekly totals", () => {
  // weekday gaps 08:00-22:00
  const gaps: Gap[] = Array.from({ length: 5 }, (_, day) => ({
    day,
    start: "08:00",
    end: "22:00",
    minutes: 840,
  }));

  it("no content is lost: small remainders become their own short sessions", () => {
    // the live bug: SD had 29.5h of content but only 22.1h scheduled because
    // resources with < 45 min left were skipped and the gap abandoned.
    // Simulate: several resources whose totals leave awkward remainders.
    const resources = [
      makeResource("a", "course", 3.7), // 3.7h
      makeResource("b", "course", 2.4),
      makeResource("c", "lab", 1.8),
      makeResource("d", "article", 1.1),
      makeResource("e", "video", 1.25),
      makeResource("f", "course", 0.75),
    ];
    const tasks = schedule(resources, gaps, 40, MONDAY, "Software Developer");
    const total = tasks.reduce((s, t) => s + t.effectiveHours, 0);
    const expected = 3.7 + 2.4 + 1.8 * 1.5 + 1.1 + 1.25 * 1.25 + 0.75;
    // invariant: everything (or everything the weekly targets allow) is placed
    expect(total).toBeCloseTo(expected, 1);
  });

  it("a tiny resource (< 45 min) is fully scheduled", () => {
    const tasks = schedule([makeResource("tiny", "course", 0.4)], gaps, 40, MONDAY, "Software Developer");
    const total = tasks.reduce((s, t) => s + t.effectiveHours, 0);
    expect(total).toBeCloseTo(0.4, 1);
    expect(tasks.length).toBeGreaterThan(0);
    // the calendar slot is at least 30 minutes (padded), even though the
    // credited effective hours are the true content amount
    const toMin = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
    for (const t of tasks) expect(toMin(t.end) - toMin(t.start)).toBeGreaterThanOrEqual(30);
  });

  it("each week's total equals the weekly hours (no 45-min overshoot)", () => {
    // 5h/week with all-day gaps: exactly 5.0h per week, not 5.3h/5.75h
    const tasks = schedule(
      Array.from({ length: 8 }, (_, i) => makeResource("r" + i, "course", 5)),
      gaps,
      5,
      MONDAY,
      "Software Developer",
    );
    const perWeek = new Map<string, number>();
    for (const t of tasks) perWeek.set(weekOf(t.date), (perWeek.get(weekOf(t.date)) ?? 0) + t.effectiveHours);
    for (const [wk, h] of Array.from(perWeek)) {
      if (wk === weekOf("2027-01-04")) continue; // final partial week
      expect(h).toBeLessThanOrEqual(5.001);
      expect(h).toBeGreaterThan(4.0); // and close to the target, not far under
    }
  });
});
