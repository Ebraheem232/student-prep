import { describe, it, expect } from "vitest";
import { isHoliday, HOLIDAYS, Holiday, STATES } from "@/lib/holidays";
import { schedule, reschedule } from "@/lib/schedule";
import { Gap, Resource, ExistingTask } from "@/lib/types";
import { Temporal } from "@js-temporal/polyfill";

function makeResource(
  id: string,
  baseHours: number,
  roleTags = ["Software Developer"],
): Resource {
  return {
    id,
    title: `Resource ${id}`,
    url: "https://example.com",
    type: "course",
    baseHours,
    roleTags,
    skillTag: "skill",
  };
}

// Monday 2026-12-21 — the week containing Christmas (Fri 2026-12-25)
const MONDAY = Temporal.PlainDate.from("2026-12-21");

/** weekday gaps: Mon-Fri 08:00-20:00 */
const weekdayGaps: Gap[] = [
  { day: 0, start: "08:00", end: "20:00", minutes: 720 },
  { day: 1, start: "08:00", end: "20:00", minutes: 720 },
  { day: 2, start: "08:00", end: "20:00", minutes: 720 },
  { day: 3, start: "08:00", end: "20:00", minutes: 720 },
  { day: 4, start: "08:00", end: "20:00", minutes: 720 },
];

function holidaysFor(dates: string[]): Map<string, Holiday> {
  const m = new Map<string, Holiday>();
  for (const d of dates) {
    const h = HOLIDAYS.find((x) => x.date === d);
    if (h) m.set(d, h);
  }
  return m;
}

describe("isHoliday", () => {
  it("Christmas Day applies to every state", () => {
    for (const s of STATES) {
      expect(isHoliday("2026-12-25", s)?.name).toBe("Christmas Day");
    }
    expect(isHoliday("2026-12-25", "Selangor")?.name).toBe("Christmas Day");
  });

  it("New Year's Day excludes Johor, Kedah, Kelantan, Perlis, Terengganu", () => {
    expect(isHoliday("2027-01-01", "Selangor")?.name).toBe("New Year's Day");
    expect(isHoliday("2027-01-01", "Johor")).toBeNull();
    expect(isHoliday("2027-01-01", "Kedah")).toBeNull();
    expect(isHoliday("2027-01-01", "Kelantan")).toBeNull();
    expect(isHoliday("2027-01-01", "Perlis")).toBeNull();
    expect(isHoliday("2027-01-01", "Terengganu")).toBeNull();
  });

  it("Federal Territory Day only for KL, Labuan, Putrajaya", () => {
    expect(isHoliday("2027-02-01", "Kuala Lumpur")?.name).toBe("Federal Territory Day");
    expect(isHoliday("2027-02-01", "Labuan")?.name).toBe("Federal Territory Day");
    expect(isHoliday("2027-02-01", "Putrajaya")?.name).toBe("Federal Territory Day");
    expect(isHoliday("2027-02-01", "Selangor")).toBeNull();
    expect(isHoliday("2027-02-01", "Johor")).toBeNull();
  });

  it("unset state uses nationwide holidays only", () => {
    expect(isHoliday("2026-12-25", "")?.name).toBe("Christmas Day");
    expect(isHoliday("2027-01-01", "")).toBeNull();
    expect(isHoliday("2027-02-01", "")).toBeNull();
    expect(isHoliday("2027-02-01", null)).toBeNull();
    expect(isHoliday("2027-02-01", undefined)).toBeNull();
  });

  it("non-holiday dates return null", () => {
    expect(isHoliday("2026-12-24", "Selangor")).toBeNull();
    expect(isHoliday("2027-03-01", "Kuala Lumpur")).toBeNull();
  });
});

describe("schedule with holidays", () => {
  it("toggle ON: Christmas (all-state) gets full-day sessions", () => {
    // 40h of content with a 40h/week target: the pool still has hours left
    // when Friday (the holiday) arrives; daily cap 3h means Mon-Thu take
    // 12h, so Friday takes the rest
    const tasks = schedule(
      [makeResource("r", 60)],
      weekdayGaps,
      40,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      true, // include weekends & holidays
      holidaysFor(["2026-12-25"]),
    );
    const xmas = tasks.filter((t) => t.date === "2026-12-25");
    expect(xmas.length).toBeGreaterThan(0);
    // the holiday gap spans the whole day 08:00-22:00
    expect(xmas[0].start).toBe("08:00");
  });

  it("toggle OFF: nothing scheduled on the holiday", () => {
    const tasks = schedule(
      [makeResource("r", 2)],
      weekdayGaps,
      40,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      false,
      holidaysFor(["2026-12-25"]),
    );
    expect(tasks.some((t) => t.date === "2026-12-25")).toBe(false);
    // but other weekdays still get sessions
    expect(tasks.length).toBeGreaterThan(0);
  });

  it("holiday overrides that weekday's busy slots: a fully-booked weekday becomes free", () => {
    // no Friday gaps in the weekly pattern AND the holiday is on a Friday;
    // plenty of content so the pool survives to Friday
    const noFridayGaps = weekdayGaps.filter((g) => g.day !== 4);
    const tasks = schedule(
      [makeResource("r", 60)],
      noFridayGaps,
      40,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      true,
      holidaysFor(["2026-12-25"]), // Friday
    );
    const xmas = tasks.filter((t) => t.date === "2026-12-25");
    expect(xmas.length).toBeGreaterThan(0);
    expect(xmas[0].start).toBe("08:00");
  });

  it("toggle OFF with a busy-free weekday pattern still skips the holiday", () => {
    const tasks = schedule(
      [makeResource("r", 2)],
      weekdayGaps,
      40,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      false,
      holidaysFor(["2026-12-25"]),
    );
    expect(tasks.filter((t) => t.date === "2026-12-25")).toHaveLength(0);
  });
});

describe("reschedule with holidays", () => {
  function makeTask(id: string, date: string): ExistingTask {
    return {
      id,
      resourceId: "r1",
      date,
      start: "10:00",
      end: "12:00",
      effectiveHours: 2,
      status: "todo",
    };
  }

  it("missed task moves onto a holiday when the toggle is on", () => {
    // today: Monday 2026-12-21; next weekday gaps are Tue/Wed/Thu
    const today = Temporal.PlainDate.from("2026-12-21");
    const task = makeTask("t1", "2026-12-19"); // Saturday, missed
    const result = reschedule(
      [task],
      weekdayGaps,
      today,
      undefined,
      true,
      holidaysFor(["2026-12-25"]),
    );
    // the task must fit somewhere; with the holiday usable it can land on
    // Tue/Wed/Thu OR the Friday holiday — but never on a weekend (Sat 19th
    // stays past) and the function must return a moved placement
    const moved = result.find((t) => t.id === "t1")!;
    expect(moved.date).not.toBe("2026-12-19");
    expect(moved.date >= "2026-12-21").toBe(true);
  });

  it("holiday is not used when the toggle is off", () => {
    // only Friday gaps in the pattern: holiday Friday 2026-12-25 is unusable
    const fridayOnly: Gap[] = [{ day: 4, start: "08:00", end: "20:00", minutes: 720 }];
    const today = Temporal.PlainDate.from("2026-12-21");
    const task = makeTask("t1", "2026-12-19");
    const result = reschedule([task], fridayOnly, today, undefined, false, holidaysFor(["2026-12-25"]));
    const moved = result.find((t) => t.id === "t1")!;
    // this Friday is a holiday and unusable -> next Friday 2027-01-01 is a
    // New Year holiday for "" state? No: unset state means nationwide only,
    // New Year is NOT nationwide -> next usable Friday is 2027-01-01
    expect(moved.date).toBe("2027-01-01");
  });
});

describe("weekend + holiday usage when the toggle is on", () => {
  // gaps every day Mon-Sun 08:00-20:00; 60h of content so the pool survives
  const allWeekGaps: Gap[] = Array.from({ length: 7 }, (_, day) => ({
    day,
    start: "08:00",
    end: "20:00",
    minutes: 720,
  }));
  // Selangor: 25 Dec (Christmas) and 1 Jan (New Year) are both holidays
  const selangorHolidays = new Map<string, Holiday>();
  for (const h of HOLIDAYS) {
    if (h.date === "2026-12-25" || h.date === "2027-01-01") {
      // New Year needs a matching state to apply
      if (h.date === "2027-01-01" || h.states === null) selangorHolidays.set(h.date, h);
    }
  }

  it("toggle ON with 10h/week: Sat/Sun sessions appear", () => {
    const tasks = schedule(
      [makeResource("r", 60)],
      allWeekGaps,
      10,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      true,
    );
    // MONDAY is 2026-12-21, so week 1's weekend is 26/27 Dec
    const sat = tasks.filter((t) => t.date === "2026-12-26");
    const sun = tasks.filter((t) => t.date === "2026-12-27");
    expect(sat.length + sun.length).toBeGreaterThan(0);
    // and the weekly cap still holds for week 1
    const w1 = tasks.filter((t) => t.date <= "2026-12-27").reduce((s, t) => s + t.effectiveHours, 0);
    expect(w1).toBeLessThanOrEqual(10.01);
  });

  it("toggle ON: 25 Dec and 1 Jan (Selangor) get sessions", () => {
    const tasks = schedule(
      [makeResource("r", 60)],
      allWeekGaps,
      10,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      true,
      selangorHolidays,
    );
    expect(tasks.some((t) => t.date === "2026-12-25")).toBe(true);
    expect(tasks.some((t) => t.date === "2027-01-01")).toBe(true);
  });

  it("toggle OFF: no Sat/Sun and no holiday sessions", () => {
    const tasks = schedule(
      [makeResource("r", 60)],
      allWeekGaps,
      10,
      MONDAY,
      "Software Developer",
      new Map(),
      new Map(),
      undefined,
      false,
      selangorHolidays,
    );
    expect(tasks.some((t) => t.date === "2026-12-26")).toBe(false); // Sat
    expect(tasks.some((t) => t.date === "2026-12-27")).toBe(false); // Sun
    expect(tasks.some((t) => t.date === "2026-12-25")).toBe(false); // Christmas
    expect(tasks.some((t) => t.date === "2027-01-01")).toBe(false); // New Year
  });
});
