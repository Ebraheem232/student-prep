/**
 * Pure parser for pasted APSpace-style timetable text. No AI, no I/O.
 *
 * A day header line looks like "Mon, 7 Dec" or "Monday" (case-insensitive;
 * a trailing date is optional). A class time looks like
 * "08:30 AM (GMT+8) - 10:30 AM (GMT+8)" — 12-hour or 24-hour, with or
 * without the "(GMT+8)" parts. Each time range belongs to the most recent
 * day header above it. A line that is only a time range can be FOLLOWED by
 * a plain course-name line, which becomes that class's label (APSpace
 * lists the course name on the line after the time). Everything else is
 * ignored.
 */

const DAY_NAMES: Record<string, number> = {
  mon: 0, monday: 0,
  tue: 1, tues: 1, tuesday: 1,
  wed: 2, wednesday: 2,
  thu: 3, thur: 3, thurs: 3, thursday: 3,
  fri: 4, friday: 4,
  sat: 5, saturday: 5,
  sun: 6, sunday: 6,
};

// "Mon, 7 Dec" / "Monday" / "TUE 8 DEC" — the day word starts the line
const DAY_HEADER_RE = /^\s*(monday|tuesday|wednesday|thursday|friday|saturday|sunday|mon|tues?|wed|thur?s?|fri|sat|sun)\b/i;

// "08:30 AM (GMT+8) - 10:30 AM (GMT+8)" | "08:30 - 10:30" | "8:30AM-10:30AM"
const TIME_RE = String.raw`(\d{1,2}):(\d{2})\s*(AM|PM)?`;
const GMT = String.raw`(?:\s*\(GMT[+-]?\d+\))?`;
const RANGE_RE = new RegExp(
  `${TIME_RE}${GMT}\\s*[-–toTO]+\\s*${TIME_RE}${GMT}`,
  "i",
);

export interface ParsedEntry {
  day: number; // 0 = Monday
  start: string; // "HH:MM" 24-hour
  end: string; // "HH:MM" 24-hour
  label?: string; // short course title, when recognizable
}

/**
 * Best-effort label from a class line: the text before the time range,
 * reduced to course-title-ish tokens (codes and words), max 40 chars.
 * Returns undefined when nothing recognizable remains.
 */
function labelFromLine(line: string, rangeStart: number): string | undefined {
  const before = line.slice(0, rangeStart);
  if (before.trim().length === 0) return undefined;
  // strip room-like tokens (e.g. "Room B-12") and long digit runs
  const cleaned = before
    .replace(/room\s+[a-z0-9-]+/gi, " ")
    .replace(/\d{4,}/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  if (cleaned.length < 2) return undefined;
  return cleaned.slice(0, 40);
}

/** "08:30 AM" -> minutes since midnight; null if invalid. */
function toMinutes(h: number, m: number, ampm: string | undefined): number | null {
  if (m > 59) return null;
  let hour = h;
  if (ampm) {
    const p = ampm.toLowerCase();
    if (h > 12) return null;
    if (p === "am") {
      if (h === 12) hour = 0; // 12:xx AM -> 0:xx
    } else {
      if (h !== 12) hour = h + 12; // 12:xx PM stays 12
    }
  } else if (h > 23) {
    return null;
  }
  return hour * 60 + m;
}

function fromMinutes(mins: number): string {
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

/**
 * Parse pasted timetable text into entries. Exact minutes kept
 * (no rounding). Overlapping ranges on the same day are merged into
 * one covering range; adjacent (touching) classes stay separate.
 */
export function parseTimetableText(text: string): ParsedEntry[] {
  const lines = text.split(/\r?\n/);
  let currentDay: number | null = null;
  const raw: { day: number; startMin: number; endMin: number; label?: string }[] = [];

  // a line that is ONLY a time range (no other words) may be followed by
  // a plain course-name line; remember such ranges so the next line can
  // become their label
  let pendingTimeOnly: { index: number }[] = [];

  for (let li = 0; li < lines.length; li++) {
    const line = lines[li];
    const headerMatch = DAY_HEADER_RE.exec(line);
    if (headerMatch) {
      const key = headerMatch[1].toLowerCase();
      currentDay = DAY_NAMES[key];
      pendingTimeOnly = [];
      continue; // a header line is not also scanned for times
    }
    if (currentDay === null) continue;

    // find every time range in the line (one class per line normally,
    // but be liberal: grab all non-overlapping matches)
    let rest = line;
    let consumed = 0;
    const matchedHere: { index: number }[] = [];
    for (;;) {
      const m = RANGE_RE.exec(rest);
      if (!m) break;
      const startMin = toMinutes(Number(m[1]), Number(m[2]), m[3]);
      const endMin = toMinutes(Number(m[4]), Number(m[5]), m[6]);
      if (startMin !== null && endMin !== null && endMin > startMin) {
        raw.push({
          day: currentDay,
          startMin,
          endMin,
          label: labelFromLine(line, m.index),
        });
        matchedHere.push({ index: raw.length - 1 });
      }
      rest = rest.slice(m.index + m[0].length);
      consumed += m.index + m[0].length;
      if (consumed > 500) break; // defensive cap
    }

    if (matchedHere.length > 0) {
      // line contained time ranges: if the line was ONLY the range(s) (no
      // label text before the first match), the NEXT non-empty line is
      // probably the course name
      const first = RANGE_RE.exec(line);
      const timeOnly = first !== null && line.slice(0, first.index).trim() === "";
      pendingTimeOnly = timeOnly ? matchedHere : [];
    } else {
      // a plain text line right after a time-only line: label it
      const label = line.trim().slice(0, 40);
      if (label.length >= 2 && pendingTimeOnly.length > 0) {
        for (const { index } of pendingTimeOnly) {
          if (raw[index] && !raw[index].label) raw[index].label = label;
        }
      }
      pendingTimeOnly = [];
    }
  }

  // merge only TRUE overlaps (same day, intersecting ranges); adjacent stay separate
  const out: ParsedEntry[] = [];
  for (let day = 0; day <= 6; day++) {
    const daySlots = raw
      .filter((s) => s.day === day)
      .sort((a, b) => a.startMin - b.startMin);
    let cur: { startMin: number; endMin: number; label?: string } | null = null;
    for (const s of daySlots) {
      if (cur && s.startMin < cur.endMin) {
        // overlap: extend
        cur.endMin = Math.max(cur.endMin, s.endMin);
      } else {
        if (cur) out.push({ day, start: fromMinutes(cur.startMin), end: fromMinutes(cur.endMin), label: cur.label });
        cur = { startMin: s.startMin, endMin: s.endMin, label: s.label };
      }
    }
    if (cur) out.push({ day, start: fromMinutes(cur.startMin), end: fromMinutes(cur.endMin), label: cur.label });
  }
  return out;
}
