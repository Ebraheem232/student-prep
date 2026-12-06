"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getUserId } from "@/lib/session";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const START_MIN = 8 * 60; // 08:00
const END_MIN = 22 * 60; // 22:00
const ROW_MIN = 30;
const ROWS = (END_MIN - START_MIN) / ROW_MIN; // 28

function fmtTime(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, "0")}:${String(min % 60).padStart(2, "0")}`;
}

/** busy[d][row] = true when that 30-min cell is busy. */
type Grid = boolean[][];

function emptyGrid(): Grid {
  return Array.from({ length: 7 }, () => Array<boolean>(ROWS).fill(false));
}

/** Cell states decoded from saved slots (day + "HH:MM" strings). */
function gridFromSlots(slots: { day: number; start_time: string; end_time: string }[]): Grid {
  const grid = emptyGrid();
  for (const s of slots) {
    const start = s.start_time.slice(0, 5);
    const end = s.end_time.slice(0, 5);
    const [sh, sm] = start.split(":").map(Number);
    const [eh, em] = end.split(":").map(Number);
    let r0 = Math.floor(((sh * 60 + sm) - START_MIN) / ROW_MIN);
    let r1 = Math.ceil(((eh * 60 + em) - START_MIN) / ROW_MIN);
    r0 = Math.max(0, r0);
    r1 = Math.min(ROWS, r1);
    for (let r = r0; r < r1; r++) grid[s.day][r] = true;
  }
  return grid;
}

/** Merge consecutive busy cells per day into slots. */
function gridToSlots(grid: Grid): { day: number; start_time: string; end_time: string }[] {
  const slots = [];
  for (let d = 0; d < 7; d++) {
    let r = 0;
    while (r < ROWS) {
      if (!grid[d][r]) {
        r++;
        continue;
      }
      const start = r;
      while (r < ROWS && grid[d][r]) r++;
      slots.push({
        day: d,
        start_time: fmtTime(START_MIN + start * ROW_MIN),
        end_time: fmtTime(START_MIN + r * ROW_MIN),
      });
    }
  }
  return slots;
}

export default function Timetable() {
  const router = useRouter();
  const [grid, setGrid] = useState<Grid>(emptyGrid);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const paintValue = useRef<boolean | null>(null);

  useEffect(() => {
    const userId = getUserId();
    if (!userId) {
      router.replace("/onboarding");
      return;
    }
    fetch(`/api/busy-slots?userId=${encodeURIComponent(userId)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `Load failed (${res.status})`);
        setGrid(gridFromSlots(data.slots ?? []));
      })
      .catch(() => setError("Could not load your saved timetable."))
      .finally(() => setLoading(false));
  }, [router]);

  function cellDown(d: number, r: number) {
    const next = !grid[d][r];
    paintValue.current = next;
    setGrid((g) => {
      const copy = g.map((col) => col.slice());
      copy[d][r] = next;
      return copy;
    });
  }

  function cellEnter(d: number, r: number) {
    if (paintValue.current === null) return;
    setGrid((g) => {
      if (g[d][r] === paintValue.current) return g;
      const copy = g.map((col) => col.slice());
      copy[d][r] = paintValue.current!;
      return copy;
    });
  }

  function cellUp() {
    paintValue.current = null;
  }

  async function save() {
    setError(null);
    const userId = getUserId();
    if (!userId) {
      router.replace("/onboarding");
      return;
    }
    setSaving(true);
    try {
      const saveRes = await fetch("/api/busy-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, slots: gridToSlots(grid) }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        setError(saveData.error ?? `Save failed (${saveRes.status})`);
        return;
      }
      const planRes = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId }),
      });
      const planData = await planRes.json();
      if (!planRes.ok) {
        // slots were saved; show plan error but still let them see the dashboard
        console.error("[timetable] plan generation failed:", planData.error);
        router.push("/dashboard");
        return;
      }
      router.push("/dashboard");
    } catch {
      setError("Network error — could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  const busyCount = grid.flat().filter(Boolean).length;
  const freeHours = ((7 * ROWS - busyCount) * 0.5).toFixed(0);
  const [confirmClear, setConfirmClear] = useState(false);

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Your weekly timetable</h1>
          <p className="mt-1 text-sm text-muted">
            Tap or drag cells to mark classes and commitments. Everything else is study time.
          </p>
        </div>
        <div className="flex items-center gap-4 text-xs font-medium">
          <span className="flex items-center gap-1.5 text-rose-600 dark:text-rose-400">
            <span className="h-3 w-3 rounded-sm border border-rose-300 bg-rose-500/20 dark:border-rose-800" aria-hidden="true" />
            Busy
          </span>
          <span className="flex items-center gap-1.5 text-emerald-600 dark:text-emerald-400">
            <span className="h-3 w-3 rounded-sm border border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-500/10" aria-hidden="true" />
            Free
          </span>
        </div>
      </div>

      {error && (
        <div role="alert" className="mt-4 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 text-sm text-muted">Loading your timetable…</div>
      ) : (
        <>
          <div
            className="mt-6 max-h-[70vh] overflow-auto rounded-2xl border border-line bg-card shadow-sm dark:shadow-none"
            style={{ touchAction: "pan-x pan-y" }}
            onPointerUp={cellUp}
            onPointerLeave={cellUp}
          >
            <table className="select-none border-collapse text-xs">
              <thead className="sticky top-0 z-20">
                <tr>
                  <th className="sticky left-0 z-30 border-b border-r border-line bg-card px-2 py-2.5 font-medium text-muted" />
                  {DAYS.map((d) => (
                    <th
                      key={d}
                      className="border-b border-l border-line bg-card px-3 py-2.5 font-semibold text-ink"
                    >
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: ROWS }, (_, r) => (
                  <tr key={r}>
                    <td className="sticky left-0 z-10 whitespace-nowrap border-b border-r border-line bg-card px-2 py-1 text-right text-muted">
                      {fmtTime(START_MIN + r * ROW_MIN)}
                    </td>
                    {DAYS.map((_, d) => (
                      <td
                        key={d}
                        onPointerDown={(e) => {
                          e.preventDefault();
                          cellDown(d, r);
                        }}
                        onPointerEnter={() => cellEnter(d, r)}
                        className={`h-6 w-12 cursor-pointer border-b border-l border-line/50 transition-colors duration-150 ${
                          grid[d][r]
                            ? "border-rose-300 bg-rose-500/20 dark:border-rose-800"
                            : "bg-card hover:bg-emerald-100/70 dark:hover:bg-emerald-500/10"
                        }`}
                        aria-label={`${DAYS[d]} ${fmtTime(START_MIN + r * ROW_MIN)} ${
                          grid[d][r] ? "busy" : "free"
                        }`}
                      />
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
              {freeHours} free hours per week
              <span className="ml-2 font-normal text-muted">
                ({gridToSlots(grid).length} busy slot{gridToSlots(grid).length === 1 ? "" : "s"})
              </span>
            </p>
            <div className="flex flex-wrap items-center gap-2">
              {confirmClear ? (
                <>
                  <span className="text-sm text-muted">Clear everything?</span>
                  <button
                    onClick={() => {
                      setGrid(emptyGrid());
                      setConfirmClear(false);
                    }}
                    className="min-h-11 rounded-xl border border-rose-300 px-4 py-2.5 text-sm font-semibold text-rose-600 transition-colors duration-150 hover:bg-rose-50 dark:border-rose-800 dark:text-rose-400 dark:hover:bg-rose-950"
                  >
                    Yes, clear
                  </button>
                  <button
                    onClick={() => setConfirmClear(false)}
                    className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
                  >
                    Keep
                  </button>
                </>
              ) : (
                busyCount > 0 && (
                  <button
                    onClick={() => setConfirmClear(true)}
                    className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:border-rose-300 hover:text-rose-600 dark:hover:border-rose-700"
                  >
                    Clear all
                  </button>
                )
              )}
              <button
                onClick={save}
                disabled={saving}
                className="min-h-11 rounded-xl bg-indigo-600 px-6 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                {saving ? "Saving and planning…" : "Save and generate my plan"}
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
