"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { getUserId } from "@/lib/session";
import { parseTimetableText } from "@/lib/parseTimetable";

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
  const [parsing, setParsing] = useState(false);
  const [parseNote, setParseNote] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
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

  /**
   * Downscale to at most 1600px wide / 4000px tall, add white padding
   * (120px bottom, 20px other sides) and a neutral footer line inside the
   * bottom padding — the vision model tends to drop the last line of
   * content, so the footer acts as a decoy after the real last class.
   * Re-encodes as JPEG (0.85), returns a data URL.
   */
  async function compressImage(file: File): Promise<string> {
    const bitmap = await createImageBitmap(file);
    const PAD_BOTTOM = 120;
    const PAD_SIDE = 20;
    const scale = Math.min(
      1,
      1600 / (bitmap.width + 2 * PAD_SIDE),
      4000 / (bitmap.height + PAD_BOTTOM + PAD_SIDE),
    );
    const w = Math.max(1, Math.round(bitmap.width * scale));
    const h = Math.max(1, Math.round(bitmap.height * scale));
    const side = Math.round(PAD_SIDE * scale);
    const bottom = Math.round(PAD_BOTTOM * scale);
    const canvas = document.createElement("canvas");
    canvas.width = w + 2 * side;
    canvas.height = h + bottom + side;
    const ctx = canvas.getContext("2d");
    if (!ctx) throw new Error("canvas unavailable");
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, side, side, w, h);
    bitmap.close();
    // decoy footer inside the bottom padding
    ctx.fillStyle = "#9ca3af";
    ctx.font = `${Math.max(12, Math.round(14 * scale))}px sans-serif`;
    ctx.fillText("end of timetable", side, side + h + Math.round(bottom / 2));
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = ""; // allow re-selecting the same file
    if (!file) return;
    const userId = getUserId();
    if (!userId) {
      router.replace("/onboarding");
      return;
    }
    if (file.size > 8 * 1024 * 1024) {
      setError("That image is over 8MB. Try a smaller screenshot.");
      return;
    }
    if (!/^image\/(png|jpeg|webp)$/.test(file.type)) {
      setError("Please pick a PNG, JPEG or WebP image.");
      return;
    }

    setError(null);
    setParseNote(null);
    setParsing(true);
    try {
      const dataUrl = await compressImage(file);
      const res = await fetch("/api/timetable/parse", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ userId, image: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        // leave the grid unchanged on failure
        setError(data.error ?? `Could not read the timetable (${res.status}).`);
        return;
      }
      const found: { day: number; start_time: string; end_time: string }[] = data.slots ?? [];
      if (found.length === 0) {
        setError("No class blocks were found in that image. You can still tap cells manually.");
        return;
      }
      setGrid(gridFromSlots(found));
      const entries: { day: string; start: string; end: string }[] = data.transcribed ?? [];
      const entryList = entries
        .map((t) => `${t.day} ${t.start}-${t.end}`)
        .join(", ");
      setParseNote(
        `We found ${found.length} class block${found.length === 1 ? "" : "s"}. Check them and fix any mistakes before saving. Check that the last class of the week is listed.` +
          (entryList ? ` Transcribed: ${entryList}` : ""),
      );
    } catch (err) {
      setError(
        err instanceof Error && err.message === "canvas unavailable"
          ? "Your browser could not process the image."
          : "Network error while reading the timetable. Try again.",
      );
    } finally {
      setParsing(false);
    }
  }

  /** Parse pasted text locally (no AI, no network) and fill the grid. */
  function applyPastedText() {
    if (pasteText.trim().length === 0) return;
    const entries = parseTimetableText(pasteText);
    if (entries.length === 0) {
      setError("No class times found in that text. Day headers like \"Mon, 7 Dec\" must appear above the times.");
      return;
    }
    setError(null);
    // fill the grid from exact-minute entries (grid is 30-min cells; the
    // entry list below shows the exact times for verification)
    setGrid(gridFromSlots(entries.map((e) => ({ day: e.day, start_time: e.start, end_time: e.end }))));
    const entryList = entries
      .map((e) => `${DAYS[e.day]} ${e.start}-${e.end}`)
      .join(", ");
    setParseNote(
      `We found ${entries.length} class block${entries.length === 1 ? "" : "s"} from the pasted text. Check them and fix any mistakes before saving. Check that the last class of the week is listed. Transcribed: ${entryList}`,
    );
    setPasteOpen(false);
    setPasteText("");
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

      {parseNote && (
        <div className="mt-4 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
          {parseNote}
        </div>
      )}

      <input
        ref={fileInput}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        className="hidden"
        onChange={onUpload}
        aria-label="Upload timetable screenshot"
      />
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <button
          onClick={() => fileInput.current?.click()}
          disabled={parsing || loading}
          className="min-h-11 rounded-xl border border-indigo-300 px-4 py-2.5 text-sm font-semibold text-indigo-700 transition-colors duration-150 hover:bg-indigo-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:border-indigo-600 dark:text-indigo-300 dark:hover:bg-indigo-500/10"
        >
          {parsing ? "Reading your timetable…" : "Upload timetable screenshot"}
        </button>
        <button
          onClick={() => setPasteOpen(true)}
          disabled={parsing || loading}
          className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-semibold text-ink transition-colors duration-150 hover:border-indigo-300 hover:text-indigo-600 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-indigo-600 dark:hover:text-indigo-400"
        >
          Paste timetable text
        </button>
        <p className="max-w-md text-xs text-muted">
          Crop out your name and student ID first. Your image is sent to the AI
          to read the classes, is not stored, and is deleted right after. Pasted
          text is parsed on your device and never sent anywhere.
        </p>
      </div>

      {/* paste modal */}
      {pasteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Paste timetable text"
          onClick={() => setPasteOpen(false)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-line bg-card p-5 shadow-lg sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-ink">Paste timetable text</h2>
            <p className="mt-1 text-sm text-muted">
              Select your timetable on APSpace, copy it, and paste it here.
              Parsed entirely on your device — nothing is sent or stored.
            </p>
            <textarea
              id="paste-area"
              value={pasteText}
              onChange={(e) => setPasteText(e.target.value)}
              rows={10}
              placeholder={`Mon, 7 Dec\n08:30 AM (GMT+8) - 10:30 AM (GMT+8)\n11:00 AM (GMT+8) - 12:30 PM (GMT+8)\n\nTues, 8 Dec\n...`}
              className="mt-3 w-full rounded-xl border border-line bg-background px-3.5 py-2.5 font-mono text-sm text-ink placeholder:text-muted/60 focus:border-indigo-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                onClick={() => setPasteOpen(false)}
                className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
              >
                Cancel
              </button>
              <button
                onClick={applyPastedText}
                disabled={pasteText.trim().length === 0}
                className="min-h-11 rounded-xl bg-indigo-600 px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-indigo-700 focus:outline-none focus-visible:ring-2 focus-visible:ring-indigo-600 disabled:cursor-not-allowed disabled:opacity-60 dark:bg-indigo-500 dark:hover:bg-indigo-400"
              >
                Parse text
              </button>
            </div>
          </div>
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
