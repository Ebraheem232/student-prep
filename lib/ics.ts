export interface IcsTask {
  id: string;
  resourceId: string;
  date: string; // ISO "YYYY-MM-DD"
  start: string; // "HH:MM"
  end: string; // "HH:MM"
  title: string;
  url: string;
  type: string;
}

/** Escape iCalendar text: backslash, semicolon, comma, newline. */
export function escapeText(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n/g, "\\n")
    .replace(/\n/g, "\\n");
}

/** Fold a content line at 75 octets with a leading space on continuation lines. */
export function foldLine(line: string): string {
  // RFC 5545 counts octets, not characters; escapeText output is ASCII-safe
  // except titles may contain non-ASCII. Approximate 1 char = 1 octet when
  // ASCII, else fold conservatively at 75 characters.
  const out: string[] = [];
  let rest = line;
  if (rest.length <= 75) return rest + "\r\n";
  out.push(rest.slice(0, 75));
  rest = rest.slice(75);
  while (rest.length > 74) {
    out.push(" " + rest.slice(0, 74));
    rest = rest.slice(74);
  }
  if (rest.length > 0) out.push(" " + rest);
  return out.join("\r\n") + "\r\n";
}

/** "Part i of n" for a task, computed from ordered sessions of its resource. */
function partLabel(task: IcsTask, all: IcsTask[]): string | null {
  const sessions = all
    .filter((t) => t.resourceId === task.resourceId)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start.localeCompare(b.start));
  const n = sessions.length;
  if (n <= 1) return null;
  const i = sessions.findIndex((t) => t.id === task.id) + 1;
  return `part ${i}/${n}`;
}

/**
 * Build a complete VCALENDAR string for the given tasks.
 * Times use TZID=Asia/Kuala_Lumpur; the embedded VTIMEZONE defines
 * UTC+8 with no DST. `now` (ISO or Date) is used for DTSTAMP.
 * Each VEVENT carries a 10-minute DISPLAY VALARM and a URL property.
 */
export function buildIcs(tasks: IcsTask[], now: Date | string): string {
  const stamp = (now instanceof Date ? now : new Date(now))
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, ""); // YYYYMMDDTHHMMSSZ

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "PRODID:-//Student Workplace Prep//EN",
    "VERSION:2.0",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VTIMEZONE",
    "TZID:Asia/Kuala_Lumpur",
    "BEGIN:STANDARD",
    "DTSTART:19700101T000000",
    "TZOFFSETFROM:+0800",
    "TZOFFSETTO:+0800",
    "TZNAME:MYT",
    "END:STANDARD",
    "END:VTIMEZONE",
  ];

  for (const t of tasks) {
    const part = partLabel(t, tasks);
    const summary = `Study: ${t.title}${part ? ` (${part})` : ""}`;
    lines.push(
      "BEGIN:VEVENT",
      `UID:${t.id}@student-prep`,
      `DTSTAMP:${stamp}`,
      `DTSTART;TZID=Asia/Kuala_Lumpur:${t.date.replace(/-/g, "")}T${t.start.replace(":", "")}00`,
      `DTEND;TZID=Asia/Kuala_Lumpur:${t.date.replace(/-/g, "")}T${t.end.replace(":", "")}00`,
      `SUMMARY:${escapeText(summary)}`,
      `URL:${t.url}`,
      `DESCRIPTION:${escapeText(`${t.title} (${t.type})${part ? ` — ${part}` : ""} — ${t.url}`)}`,
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      "DESCRIPTION:Study session reminder",
      "TRIGGER:-PT10M",
      "END:VALARM",
      "END:VEVENT",
    );
  }

  lines.push("END:VCALENDAR");
  return lines.map(foldLine).join("");
}
