import { describe, it, expect } from "vitest";
import { parseTimetableText } from "@/lib/parseTimetable";

// Invented APSpace-style sample (no real names).
const SAMPLE = `Class Timetable — Semester A

Mon, 7 Dec
TP101 Data Structures    08:30 AM (GMT+8) - 10:30 AM (GMT+8)
TP102 Operating Systems  11:00 AM (GMT+8) - 12:30 PM (GMT+8)
TP103 Online Class       02:00 PM (GMT+8) - 04:00 PM (GMT+8)

Tues, 8 Dec
TP104 Tutorial           09:00 AM (GMT+8) - 10:00 AM (GMT+8)
TP105 Calculus           10:15 AM (GMT+8) - 11:45 AM (GMT+8)
TP106 Lab                01:30 PM (GMT+8) - 03:30 PM (GMT+8)

Wednesday, 9 Dec
TP107 English            08:00 AM (GMT+8) - 09:30 AM (GMT+8)
TP108 Online Class       10:00 AM (GMT+8) - 11:00 AM (GMT+8)

Thu, 10 Dec
TP109 Databases          12:00 PM (GMT+8) - 01:00 PM (GMT+8)
TP110 AI Intro           03:00 PM (GMT+8) - 05:00 PM (GMT+8)
TP111 Night Lab          11:30 PM (GMT+8) - 12:30 AM (GMT+8)

Friday, 11 Dec
TP112 Statistics         08:45 AM (GMT+8) - 10:15 AM (GMT+8)

Sat, 12 Dec
(no classes)

Sun, 13 Dec
TP113 Weekend Class      09:15 AM (GMT+8) - 10:45 AM (GMT+8)`;

describe("parseTimetableText", () => {
  it("parses 12 entries across 6 days from APSpace-style text", () => {
    const entries = parseTimetableText(SAMPLE);
    // 13 class lines total; the night lab 23:30-00:30 wraps past midnight
    // (end < start after 12 AM conversion) and is dropped -> 12 entries
    expect(entries).toHaveLength(12);
    const days = new Set(entries.map((e) => e.day));
    expect(days).toEqual(new Set([0, 1, 2, 3, 4, 6]));
  });

  it("keeps exact minutes (no 30-minute rounding)", () => {
    const entries = parseTimetableText(SAMPLE);
    const fri = entries.find((e) => e.day === 4)!;
    expect(fri.start).toBe("08:45");
    expect(fri.end).toBe("10:15");
    const tue2 = entries.filter((e) => e.day === 1);
    expect(tue2.some((e) => e.start === "10:15" && e.end === "11:45")).toBe(true);
  });

  it("handles 12:00 PM correctly (noon, not midnight)", () => {
    const entries = parseTimetableText(SAMPLE);
    const thu = entries.filter((e) => e.day === 3);
    expect(thu.some((e) => e.start === "12:00" && e.end === "13:00")).toBe(true);
  });

  it("handles 12:30 AM end time (wraps past midnight -> dropped as end<start)", () => {
    // 11:30 PM - 12:30 AM is a real overnight class; since our grid is
    // 08:00-22:00, end<start ranges are dropped by the parser
    const entries = parseTimetableText(SAMPLE);
    const overnight = entries.filter((e) => e.start === "23:30");
    expect(overnight).toHaveLength(0);
  });

  it("parses 24-hour format and bare times without (GMT+8)", () => {
    const text = `Mon, 7 Dec
CS101 Lecture  08:30 - 10:30
CS102 Lab      13:15 - 15:45`;
    const entries = parseTimetableText(text);
    expect(entries).toEqual([
      { day: 0, start: "08:30", end: "10:30", label: "CS101 Lecture" },
      { day: 0, start: "13:15", end: "15:45", label: "CS102 Lab" },
    ]);
  });

  it("accepts full day names and lines with other junk", () => {
    const text = `Monday
Room B-12, Lecturer: Dr. X  09:00 AM - 10:00 AM (room and names ignored)
Tuesday
random text with no times here
Wednesday
CS 14:00 - 16:00`;
    const entries = parseTimetableText(text);
    expect(entries).toEqual([
      { day: 0, start: "09:00", end: "10:00", label: ", Lecturer: Dr. X" },
      { day: 2, start: "14:00", end: "16:00", label: "CS" },
    ]);
  });

  it("merges true overlaps but keeps adjacent classes separate", () => {
    const text = `Mon
A 09:00 - 10:00
B 09:30 - 11:00   (overlaps A)
C 11:00 - 12:00   (adjacent to merged, stays separate)
D 13:00 - 14:00`;
    const entries = parseTimetableText(text);
    expect(entries).toEqual([
      { day: 0, start: "09:00", end: "11:00" }, // A+B merged
      { day: 0, start: "11:00", end: "12:00" }, // C adjacent, separate
      { day: 0, start: "13:00", end: "14:00" },
    ]);
  });

  it("returns empty for text without day headers or times", () => {
    expect(parseTimetableText("hello world\nno timetable here")).toEqual([]);
    expect(parseTimetableText("")).toEqual([]);
  });

  it("ignores times before any day header", () => {
    const text = `Title with 09:00 - 10:00 embedded
Mon
Class 10:00 - 11:00`;
    const entries = parseTimetableText(text);
    expect(entries).toEqual([{ day: 0, start: "10:00", end: "11:00", label: "Class" }]);
  });

  it("drops invalid times (end <= start) and keeps valid ones", () => {
    const text = `Mon
Bad 10:00 - 09:00
Good 10:00 - 11:00
AlsoBad 25:00 - 26:00`;
    const entries = parseTimetableText(text);
    expect(entries).toEqual([{ day: 0, start: "10:00", end: "11:00", label: "Good" }]);
  });
});

describe("label from the following line", () => {
  it("a time-only line followed by a course-name line gets that label", () => {
    const text = [
      "Mon, 7 Dec",
      "08:30 AM (GMT+8) - 10:30 AM (GMT+8)",
      "CT127-3-2-PFDA-L-6 / PROGRAMMING FOR DATA ANALYSIS",
      "",
      "Tues, 8 Dec",
      "11:00 AM (GMT+8) - 12:30 PM (GMT+8)",
      "Introduction to Databases",
    ].join("\n");
    const entries = parseTimetableText(text);
    expect(entries).toHaveLength(2);
    expect(entries[0].label).toBe("CT127-3-2-PFDA-L-6 / PROGRAMMING FOR DATA ANALYSIS".slice(0, 40));
    expect(entries[0]).toMatchObject({ day: 0, start: "08:30", end: "10:30" });
    expect(entries[1].label).toBe("Introduction to Databases");
    expect(entries[1]).toMatchObject({ day: 1, start: "11:00", end: "12:30" });
  });

  it("a label BEFORE the time on the same line still wins", () => {
    const text = ["Wednesday", "Physics 08:00 - 09:30", "Whatever comes after"].join("\n");
    const entries = parseTimetableText(text);
    expect(entries[0].label).toBe("Physics");
  });
});
