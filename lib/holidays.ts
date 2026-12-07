/**
 * Malaysian public holidays by state, used by the scheduler.
 *
 * HOLIDAYS is the single source of truth — add a row to extend.
 * `states: null` means the holiday applies nationwide (all states).
 * Otherwise it applies only to the listed states.
 *
 * State names match the profile "State" dropdown values.
 */

export const STATES = [
  "Johor",
  "Kedah",
  "Kelantan",
  "Melaka",
  "Negeri Sembilan",
  "Pahang",
  "Penang",
  "Perak",
  "Perlis",
  "Sabah",
  "Sarawak",
  "Selangor",
  "Terengganu",
  "Kuala Lumpur",
  "Labuan",
  "Putrajaya",
] as const;

export type State = (typeof STATES)[number];

export interface Holiday {
  /** ISO date, e.g. "2026-12-25" */
  date: string;
  name: string;
  /** null = nationwide; otherwise the states it applies to */
  states: readonly string[] | null;
  /** alternative to states: nationwide EXCEPT these states (a set state
   *  is required — unset states never match except-holidays) */
  except?: readonly string[];
}

export const HOLIDAYS: Holiday[] = [
  // 2026
  { date: "2026-12-25", name: "Christmas Day", states: null },

  // 2027
  {
    date: "2027-01-01",
    name: "New Year's Day",
    states: null,
    except: ["Johor", "Kedah", "Kelantan", "Perlis", "Terengganu"],
  },
  { date: "2027-02-01", name: "Federal Territory Day", states: ["Kuala Lumpur", "Labuan", "Putrajaya"] },
];

/**
 * Is `date` a public holiday for the given state?
 * All-state holidays apply to everyone; state-specific ones only on a
 * match. An unset state ("") uses nationwide holidays only.
 */
export function isHoliday(date: string, state: string | null | undefined): Holiday | null {
  const st = typeof state === "string" && state.trim() !== "" ? state.trim() : "";
  for (const h of HOLIDAYS) {
    if (h.date !== date) continue;
    if (h.except) {
      // nationwide except some states; needs a set state to match
      if (st !== "" && !h.except.includes(st)) return h;
      continue;
    }
    if (h.states === null) return h;
    if (st !== "" && h.states.includes(st)) return h;
  }
  return null;
}
