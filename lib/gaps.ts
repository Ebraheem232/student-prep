import { BusySlot, Gap } from "./types";
import { toMinutes, fromMinutes } from "./timezone";

export interface GapOptions {
  dayStart?: string; // default "08:00"
  dayEnd?: string; // default "22:00"
  minGapMinutes?: number; // default 30
}

/**
 * Free gaps per weekday, 0 = Monday ... 6 = Sunday.
 * Handles overlapping slots, adjacent slots (back-to-back busy blocks
 * leave no gap), and slots that fall outside the day bounds.
 */
export function computeGaps(
  busySlots: BusySlot[],
  opts: GapOptions = {},
): Gap[] {
  const dayStart = toMinutes(opts.dayStart ?? "08:00");
  const dayEnd = toMinutes(opts.dayEnd ?? "22:00");
  const minGap = opts.minGapMinutes ?? 30;

  const gaps: Gap[] = [];

  for (let day = 0; day <= 6; day++) {
    const slots = busySlots
      .filter((s) => s.day === day)
      .map((s) => ({
        start: Math.max(toMinutes(s.start), dayStart),
        end: Math.min(toMinutes(s.end), dayEnd),
      }))
      .filter((s) => s.end > s.start)
      .sort((a, b) => a.start - b.start);

    // merge overlapping/adjacent intervals
    const merged: { start: number; end: number }[] = [];
    for (const s of slots) {
      const last = merged[merged.length - 1];
      if (last && s.start <= last.end) {
        last.end = Math.max(last.end, s.end);
      } else {
        merged.push({ ...s });
      }
    }

    let cursor = dayStart;
    for (const s of merged) {
      if (s.start - cursor >= minGap) {
        gaps.push({
          day,
          start: fromMinutes(cursor),
          end: fromMinutes(s.start),
          minutes: s.start - cursor,
        });
      }
      cursor = Math.max(cursor, s.end);
    }
    if (dayEnd - cursor >= minGap) {
      gaps.push({
        day,
        start: fromMinutes(cursor),
        end: fromMinutes(dayEnd),
        minutes: dayEnd - cursor,
      });
    }
  }

  return gaps;
}
