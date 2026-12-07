import { describe, it, expect } from "vitest";
import { buildIcs, escapeText, foldLine } from "@/lib/ics";
import { IcsTask } from "@/lib/ics";

function task(over: Partial<IcsTask> = {}): IcsTask {
  return {
    id: "abc-123",
    resourceId: "res-1",
    date: "2026-12-07",
    start: "08:00",
    end: "10:00",
    title: "Kaggle Learn: Intro to SQL",
    url: "https://www.kaggle.com/learn/intro-to-sql",
    type: "course",
    ...over,
  };
}

describe("escapeText", () => {
  it("escapes commas, semicolons, backslashes and newlines", () => {
    expect(escapeText("a,b;c\\d")).toBe("a\\,b\\;c\\\\d");
    expect(escapeText("line1\nline2")).toBe("line1\\nline2");
    expect(escapeText("line1\r\nline2")).toBe("line1\\nline2");
  });
});

describe("foldLine", () => {
  it("leaves short lines alone and appends CRLF", () => {
    expect(foldLine("BEGIN:VCALENDAR")).toBe("BEGIN:VCALENDAR\r\n");
  });
  it("folds at 75 octets with a leading space on continuations", () => {
    const long = "X".repeat(160);
    const folded = foldLine(long);
    const lines = folded.split("\r\n").filter((l) => l.length > 0);
    expect(lines[0].length).toBe(75);
    for (const l of lines.slice(1)) {
      expect(l.startsWith(" ")).toBe(true);
      expect(l.length).toBeLessThanOrEqual(75);
    }
    // unfold (join continuations) restores the original line
    expect(folded.trimEnd().split("\r\n ").join("")).toBe(long);
  });
});

describe("buildIcs", () => {
  const ics = buildIcs([task()], "2026-12-07T01:02:03Z");

  it("uses CRLF line endings throughout", () => {
    expect(ics.includes("\n")).toBe(true);
    expect(ics.match(/[^\r]\n/)).toBeNull();
  });

  it("includes PRODID, VERSION, CALSCALE and a VTIMEZONE for Asia/Kuala_Lumpur", () => {
    expect(ics).toContain("PRODID:-//Student Workplace Prep//EN\r\n");
    expect(ics).toContain("VERSION:2.0\r\n");
    expect(ics).toContain("CALSCALE:GREGORIAN\r\n");
    expect(ics).toContain("BEGIN:VTIMEZONE\r\n");
    expect(ics).toContain("TZID:Asia/Kuala_Lumpur\r\n");
    expect(ics).toContain("TZOFFSETFROM:+0800\r\n");
    expect(ics).toContain("TZOFFSETTO:+0800\r\n");
  });

  it("emits one VEVENT with TZID times, UID, DTSTAMP, SUMMARY, URL, DESCRIPTION and a VALARM", () => {
    expect(ics).toContain("BEGIN:VEVENT\r\n");
    expect(ics).toContain("UID:abc-123@student-prep\r\n");
    expect(ics).toContain("DTSTAMP:20261207T010203Z\r\n");
    expect(ics).toContain("DTSTART;TZID=Asia/Kuala_Lumpur:20261207T080000\r\n");
    expect(ics).toContain("DTEND;TZID=Asia/Kuala_Lumpur:20261207T100000\r\n");
    expect(ics).toContain("SUMMARY:Study: Kaggle Learn: Intro to SQL\r\n");
    expect(ics).toContain("URL:https://www.kaggle.com/learn/intro-to-sql\r\n");
    // DESCRIPTION is long and gets folded; unfold before asserting content
    const unfolded = ics.split("\r\n ").join("");
    expect(unfolded).toContain("DESCRIPTION:Kaggle Learn: Intro to SQL (course) — https://www.kaggle.com/learn/intro-to-sql");
    expect(ics).toContain("BEGIN:VALARM\r\n");
    expect(ics).toContain("ACTION:DISPLAY\r\n");
    expect(ics).toContain("TRIGGER:-PT10M\r\n");
    expect(ics).toContain("END:VALARM\r\n");
    expect(ics.match(/BEGIN:VEVENT/g)?.length).toBe(1);
  });

  it("labels parts for repeated sessions of the same resource", () => {
    const two = buildIcs(
      [
        task({ id: "t1", start: "08:00", end: "10:00" }),
        task({ id: "t2", start: "10:00", end: "12:00", date: "2026-12-08", title: "Same again" }),
      ],
      "2026-12-07T00:00:00Z",
    );
    expect(two).toContain("SUMMARY:Study: Kaggle Learn\\: Intro to SQL (part 1/2)\r\n".replace("Kaggle Learn\\:", "Kaggle Learn:"));
    expect(two).toContain("SUMMARY:Study: Same again (part 2/2)\r\n");
    expect(two.match(/BEGIN:VEVENT/g)?.length).toBe(2);
  });

  it("supports back-to-back events: one ends exactly when the next starts", () => {
    const two = buildIcs(
      [task({ id: "t1", end: "10:00", resourceId: "r1" }), task({ id: "t2", start: "10:00", end: "12:00", resourceId: "r2", title: "Next" })],
      "2026-12-07T00:00:00Z",
    );
    expect(two).toContain("DTEND;TZID=Asia/Kuala_Lumpur:20261207T100000\r\n");
    expect(two).toContain("DTSTART;TZID=Asia/Kuala_Lumpur:20261207T100000\r\n");
    expect(two.match(/BEGIN:VEVENT/g)?.length).toBe(2);
  });

  it("escapes commas and semicolons in titles", () => {
    const tricky = buildIcs([task({ title: "Math, Logic; and Proof" })], "2026-12-07T00:00:00Z");
    expect(tricky).toContain("SUMMARY:Study: Math\\, Logic\\; and Proof\r\n");
  });
});
