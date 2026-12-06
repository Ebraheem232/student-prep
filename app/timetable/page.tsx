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

  return (
    <div>
      <h1 className="text-2xl font-bold text-slate-900">Your weekly timetable</h1>
      <p className="mt-1 text-slate-700">
        Tap or click-and-drag cells to mark classes, labs and commitments as busy.
        Everything else is treated as free time for your study plan.
      </p>

      {error && (
        <div role="alert" className="mt-4 rounded-lg border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="mt-8 text-slate-700">Loading your timetable…</div>
      ) : (
        <>
          <div
            className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white shadow-sm"
            style={{ touchAction: "pan-x pan-y" }}
            onPointerUp={cellUp}
            onPointerLeave={cellUp}
          >
            <table className="select-none border-collapse text-xs">
              <thead>
                <tr>
                  <th className="sticky left-0 z-10 border-b border-slate-200 bg-white px-2 py-2 font-medium text-slate-600" />
                  {DAYS.map((d) => (
                    <th
                      key={d}
                      className="border-b border-l border-slate-200 bg-white px-3 py-2 font-semibold text-slate-900"
                    >
                      {d}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {Array.from({ length: ROWS }, (_, r) => (
                  <tr key={r}>
                    <td className="sticky left-0 z-10 whitespace-nowrap border-b border-slate-100 bg-white px-2 py-1 text-right text-slate-600">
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
                        className={`h-6 w-12 cursor-pointer border-b border-l border-slate-100 ${
                          grid[d][r] ? "bg-indigo-600" : "bg-white hover:bg-indigo-100"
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
            <p className="text-sm text-slate-700">
              {busyCount === 0
                ? "No busy slots yet."
                : `${busyCount} half-hour cells marked busy (${gridToSlots(grid).length} slots).`}
            </p>
            <button
              onClick={save}
              disabled={saving}
              className="rounded-lg bg-indigo-600 px-6 py-3 font-semibold text-white hover:bg-indigo-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {saving ? "Saving and planning…" : "Save and generate my plan"}
            </button>
          </div>
        </>
      )}
    </div>
  );
}
