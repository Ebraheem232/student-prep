import { Temporal } from "@js-temporal/polyfill";

export const TZ = "Asia/Kuala_Lumpur";

/** Current date/time in Asia/Kuala_Lumpur. */
export function nowInKl(): Temporal.PlainDateTime {
  return Temporal.Now.zonedDateTimeISO(TZ).toPlainDateTime();
}

/**
 * Today's date in Asia/Kuala_Lumpur. Default values come from the
 * user's local clock and are converted, so it is correct even when the
 * process runs in UTC (e.g. on Vercel).
 */
export function todayInKl(): Temporal.PlainDate {
  return Temporal.Now.plainDateISO(TZ);
}

/** Weekday index of a date: 0 = Monday ... 6 = Sunday. */
export function dayOfWeek(date: Temporal.PlainDate): number {
  return (date.dayOfWeek - 1) as 0 | 1 | 2 | 3 | 4 | 5 | 6;
}

/** Monday of the week containing `date`. */
export function startOfWeek(date: Temporal.PlainDate): Temporal.PlainDate {
  return date.subtract({ days: dayOfWeek(date) });
}

/** Parse "HH:MM" into minutes since midnight. Throws on bad input. */
export function toMinutes(time: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(time);
  if (!m) throw new Error(`Invalid time: ${time}`);
  const h = Number(m[1]);
  const min = Number(m[2]);
  if (h > 23 || min > 59) throw new Error(`Invalid time: ${time}`);
  return h * 60 + min;
}

/** Format minutes since midnight as "HH:MM" (floor to whole minutes). */
export function fromMinutes(mins: number): string {
  const m = Math.max(0, Math.floor(mins));
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

/** ISO "YYYY-MM-DD" string for a Temporal.PlainDate. */
export function toISODate(d: Temporal.PlainDate): string {
  return d.toString();
}
