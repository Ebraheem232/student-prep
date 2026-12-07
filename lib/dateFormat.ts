/**
 * Shared date formatting for display, anchored to Asia/Kuala_Lumpur so
 * every page matches. Pure string math on ISO dates — no clock reads.
 */

const MONTHS_SHORT = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const DAY_NAMES = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function parseIso(iso: string): { y: number; m: number; d: number; dow: number } {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return { y, m, d, dow: dt.getUTCDay() };
}

/** "Mon 7 Dec" from "2026-12-07". */
export function formatDay(iso: string): string {
  const { dow, d, m } = parseIso(iso);
  return `${DAY_NAMES[dow]} ${d} ${MONTHS_SHORT[m - 1]}`;
}

/** "Mon 7 Dec" from "2026-12-07" for the roadmap day headers (uppercase style is applied by the caller). */
export function formatDayHeader(iso: string): string {
  return formatDay(iso).toUpperCase();
}

/** "7 – 13 Dec" from a Monday week-start ISO date (same month),
 *  "29 Dec – 4 Jan" when the range crosses a month. */
export function formatWeekRange(weekStartIso: string): string {
  const start = parseIso(weekStartIso);
  const endMs = Date.UTC(start.y, start.m - 1, start.d) + 6 * 86400000;
  const end = new Date(endMs);
  const endD = end.getUTCDate();
  const endM = end.getUTCMonth();
  if (endM === start.m - 1) {
    return `${start.d} – ${endD} ${MONTHS_SHORT[start.m - 1]}`;
  }
  return `${start.d} ${MONTHS_SHORT[start.m - 1]} – ${endD} ${MONTHS_SHORT[endM]}`;
}
