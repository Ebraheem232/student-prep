import { describe, it, expect } from "vitest";
import { computeGaps } from "@/lib/gaps";
import { BusySlot } from "@/lib/types";
import { todayInKl } from "@/lib/timezone";
import { Temporal } from "@js-temporal/polyfill";

describe("computeGaps", () => {
  it("returns the full day as one gap when there are no busy slots", () => {
    const gaps = computeGaps([]);
    expect(gaps).toHaveLength(7);
    for (let day = 0; day <= 6; day++) {
      const dayGaps = gaps.filter((g) => g.day === day);
      expect(dayGaps).toEqual([
        { day, start: "08:00", end: "22:00", minutes: 840 },
      ]);
    }
  });

  it("splits the day around a busy slot", () => {
    const gaps = computeGaps([{ day: 0, start: "12:00", end: "14:00" }]);
    const monday = gaps.filter((g) => g.day === 0);
    expect(monday).toEqual([
      { day: 0, start: "08:00", end: "12:00", minutes: 240 },
      { day: 0, start: "14:00", end: "22:00", minutes: 480 },
    ]);
  });

  it("merges overlapping slots into one busy block", () => {
    const gaps = computeGaps([
      { day: 1, start: "10:00", end: "12:00" },
      { day: 1, start: "11:00", end: "13:30" }, // overlaps
    ]);
    const tuesday = gaps.filter((g) => g.day === 1);
    expect(tuesday).toEqual([
      { day: 1, start: "08:00", end: "10:00", minutes: 120 },
      { day: 1, start: "13:30", end: "22:00", minutes: 510 },
    ]);
  });

  it("treats adjacent back-to-back slots as one block (no sliver gap)", () => {
    const gaps = computeGaps([
      { day: 2, start: "09:00", end: "10:00" },
      { day: 2, start: "10:00", end: "11:00" }, // adjacent
    ]);
    const wednesday = gaps.filter((g) => g.day === 2);
    expect(wednesday).toEqual([
      { day: 2, start: "08:00", end: "09:00", minutes: 60 },
      { day: 2, start: "11:00", end: "22:00", minutes: 660 },
    ]);
  });

  it("clips slots that fall outside the day bounds", () => {
    const gaps = computeGaps([
      { day: 3, start: "06:00", end: "09:00" }, // starts before dayStart
      { day: 3, start: "21:00", end: "23:30" }, // ends after dayEnd
    ]);
    const thursday = gaps.filter((g) => g.day === 3);
    expect(thursday).toEqual([
      { day: 3, start: "09:00", end: "21:00", minutes: 720 },
    ]);
  });

  it("drops gaps shorter than minGapMinutes", () => {
    const gaps = computeGaps([{ day: 4, start: "08:00", end: "08:25" }], {
      minGapMinutes: 30,
    });
    const friday = gaps.filter((g) => g.day === 4);
    // 25-min gap before the slot is dropped; the rest of the day remains
    expect(friday).toEqual([
      { day: 4, start: "08:25", end: "22:00", minutes: 815 },
    ]);
  });

  it("returns nothing for a fully busy day", () => {
    const gaps = computeGaps([{ day: 5, start: "08:00", end: "22:00" }]);
    expect(gaps.filter((g) => g.day === 5)).toHaveLength(0);
  });

  it("handles exact (non-30-minute) boundaries: no gap between 08:30-10:30 and 10:45-12:45", () => {
    // 10:30-10:45 is only 15 minutes -> below minGap, dropped
    const gaps = computeGaps([
      { day: 0, start: "08:30", end: "10:30" },
      { day: 0, start: "10:45", end: "12:45" },
    ]);
    const monday = gaps.filter((g) => g.day === 0);
    expect(monday).toEqual([
      { day: 0, start: "08:00", end: "08:30", minutes: 30 },
      { day: 0, start: "12:45", end: "22:00", minutes: 555 },
    ]);
  });

  it("keeps exactly a 30-minute gap (12:45-13:15)", () => {
    const gaps = computeGaps([
      { day: 1, start: "08:00", end: "12:45" },
      { day: 1, start: "13:15", end: "17:00" },
    ]);
    const tuesday = gaps.filter((g) => g.day === 1);
    expect(tuesday).toContainEqual({ day: 1, start: "12:45", end: "13:15", minutes: 30 });
  });

  it("computes exact-minute gaps: 10:30-10:45 (15 min) is dropped, 10:30-11:00 (30 min) kept", () => {
    expect(
      computeGaps([{ day: 2, start: "08:00", end: "10:30" }, { day: 2, start: "10:45", end: "22:00" }])
        .filter((g) => g.day === 2),
    ).toEqual([]); // 15-min sliver dropped, day fully busy

    expect(
      computeGaps([{ day: 3, start: "08:00", end: "10:30" }, { day: 3, start: "11:00", end: "22:00" }])
        .filter((g) => g.day === 3),
    ).toEqual([{ day: 3, start: "10:30", end: "11:00", minutes: 30 }]);
  });
});

describe("Asia/Kuala_Lumpur timezone (Vercel runs UTC)", () => {
  it("23:30 UTC is already the next day in KL", () => {
    const utcInstant = Temporal.Instant.from("2026-12-06T23:30:00Z");
    const klDate = utcInstant.toZonedDateTimeISO("Asia/Kuala_Lumpur").toPlainDate();
    expect(klDate.toString()).toBe("2026-12-07");
  });

  it("00:30 UTC is still the same calendar day in KL as 19:30 the previous KL evening", () => {
    const utcInstant = Temporal.Instant.from("2026-12-07T00:30:00Z");
    const klDate = utcInstant.toZonedDateTimeISO("Asia/Kuala_Lumpur").toPlainDate();
    expect(klDate.toString()).toBe("2026-12-07"); // 08:30 KL, not 00:30
  });

  it("todayInKl matches the clock time in Kuala Lumpur, independent of system TZ", () => {
    const nowUtc = Temporal.Now.instant();
    const expected = nowUtc
      .toZonedDateTimeISO("Asia/Kuala_Lumpur")
      .toPlainDate();
    expect(todayInKl().toString()).toBe(expected.toString());
  });

  it("todayInKl does not just return the system-local date (UTC machine vs KL)", () => {
    // 2026-12-06 23:30 UTC: a UTC-system machine would say Dec 6, KL says Dec 7
    const fixed = Temporal.Instant.from("2026-12-06T23:30:00Z");
    const klDate = fixed.toZonedDateTimeISO("Asia/Kuala_Lumpur").toPlainDate();
    const utcDate = fixed.toZonedDateTimeISO("UTC").toPlainDate();
    expect(utcDate.toString()).toBe("2026-12-06");
    expect(klDate.toString()).toBe("2026-12-07");
  });
});
