"use client";

import { useRouter } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { parseTimetableText } from "@/lib/parseTimetable";
import { formatDuration } from "@/lib/duration";
import { computeGaps } from "@/lib/gaps";

const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_FULL = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
// list view range (wider, per spec); grid view keeps the classic 08:00-22:00 cells
const LIST_START = 6 * 60;
const LIST_END = 23 * 60;
const GRID_START = 8 * 60;
const GRID_END = 22 * 60;
const ROW_MIN = 30;
const ROWS = (GRID_END - GRID_START) / ROW_MIN;
const HOUR_PX = 48; // pixel height of one hour row in Grid view
const HOUR_ROWS = (GRID_END - GRID_START) / 60;

interface Slot {
  day: number;
  start: string; // "HH:MM" exact minutes
  end: string;
  label?: string;
}

function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
function fromMin(mins: number): string {
  return `${String(Math.floor(mins / 60)).padStart(2, "0")}:${String(mins % 60).padStart(2, "0")}`;
}

function sortedSlots(slots: Slot[]): Slot[] {
  return [...slots].sort(
    (a, b) => a.day - b.day || toMin(a.start) - toMin(b.start),
  );
}

/** Convert exact-minute slots into the 30-min grid cells (for Grid view). */
function gridFromSlots(slots: Slot[]): boolean[][] {
  const grid = Array.from({ length: 7 }, () => Array<boolean>(ROWS).fill(false));
  for (const s of slots) {
    // clamp slot to the grid window 08:00-22:00
    let r0 = Math.floor((toMin(s.start) - GRID_START) / ROW_MIN);
    let r1 = Math.ceil((toMin(s.end) - GRID_START) / ROW_MIN);
    r0 = Math.max(0, r0);
    r1 = Math.min(ROWS, r1);
    for (let r = r0; r < r1; r++) grid[s.day][r] = true;
  }
  return grid;
}

/** Merge consecutive busy grid cells per day back into (30-min) slots. */
function slotsFromGrid(grid: boolean[][]): Slot[] {
  const slots: Slot[] = [];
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
        start: fromMin(GRID_START + start * ROW_MIN),
        end: fromMin(GRID_START + r * ROW_MIN),
      });
    }
  }
  return slots;
}

export default function Timetable() {
  const router = useRouter();
  const [slots, setSlots] = useState<Slot[]>([]);
  const [view, setView] = useState<"list" | "grid">("grid");
  // small screens prefer List view; set on mount so SSR and client agree
  // (the tab and the rendered content both read `view`)
  useEffect(() => {
    if (window.innerWidth < 640) setView("list");
  }, []);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [parsing, setParsing] = useState(false);
  const [parseNote, setParseNote] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [pasteError, setPasteError] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  // import flow: pending parsed classes awaiting Replace/Add/Cancel
  const [importDialog, setImportDialog] = useState<{
    incoming: Slot[];
    source: string;
  } | null>(null);
  // undo toast: previous slot list restorable for ~10s
  const [undoState, setUndoState] = useState<{ slots: Slot[]; label: string } | null>(null);
  const undoTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [form, setForm] = useState<{
    day: number | null;
    editingIndex: number | null;
    start: string;
    end: string;
    label: string;
  } | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [formWarning, setFormWarning] = useState<string | null>(null);
  const paintValue = useRef<boolean | null>(null);

  useEffect(() => {
    fetch("/api/busy-slots")
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.error ?? `Load failed (${res.status})`);
        setSlots(
          sortedSlots(
            (data.slots ?? []).map(
              (s: { day: number; start_time: string; end_time: string; label?: string }) => ({
                day: s.day,
                start: String(s.start_time).slice(0, 5),
                end: String(s.end_time).slice(0, 5),
                label: s.label ?? undefined,
              }),
            ),
          ),
        );
      })
      .catch(() => setError("Could not load your saved timetable."))
      .finally(() => setLoading(false));
  }, [router]);

  // ---- free gaps per day (the selling point) ----
  const gapsByDay = useMemo(() => {
    const gaps = computeGaps(
      slots.map((s) => ({ day: s.day, start: s.start, end: s.end })),
      { dayStart: "08:00", dayEnd: "22:00", minGapMinutes: 30 },
    );
    const byDay = Array.from({ length: 7 }, () => [] as { start: string; end: string }[]);
    for (const g of gaps) byDay[g.day].push({ start: g.start, end: g.end });
    return byDay;
  }, [slots]);

  const totalFreeHours = useMemo(() => {
    const mins = gapsByDay.flat().reduce((s, g) => s + (toMin(g.end) - toMin(g.start)), 0);
    return (mins / 60).toFixed(1);
  }, [gapsByDay]);

  // ---- grid painting (Grid view) ----
  const grid = useMemo(() => gridFromSlots(slots), [slots]);

  function cellDown(d: number, r: number) {
    const next = !grid[d][r];
    paintValue.current = next;
    const copy = grid.map((col) => col.slice());
    copy[d][r] = next;
    // grid edits replace the slots for that day with 30-min cells
    const kept = slots.filter((s) => s.day !== d);
    const daySlots = slotsFromGrid(copy).filter((s) => s.day === d);
    setSlots(sortedSlots([...kept, ...daySlots]));
  }

  function cellEnter(d: number, r: number) {
    if (paintValue.current === null) return;
    if (grid[d][r] === paintValue.current) return;
    const copy = grid.map((col) => col.slice());
    copy[d][r] = paintValue.current!;
    const kept = slots.filter((s) => s.day !== d);
    const daySlots = slotsFromGrid(copy).filter((s) => s.day === d);
    setSlots(sortedSlots([...kept, ...daySlots]));
  }

  function cellUp() {
    paintValue.current = null;
  }

  // ---- add / edit / delete (List view) ----
  function openAdd(day: number) {
    setFormError(null);
    setForm({ day, editingIndex: null, start: "09:00", end: "10:00", label: "" });
  }

  function openEdit(slot: Slot) {
    setFormError(null);
    setForm({
      day: slot.day,
      editingIndex: slots.indexOf(slot),
      start: slot.start,
      end: slot.end,
      label: slot.label ?? "",
    });
  }

  function submitForm() {
    if (!form || form.day === null) return;
    const startMin = toMin(form.start);
    const endMin = toMin(form.end);
    if (endMin <= startMin) {
      setFormError("End time must be after the start time.");
      return;
    }
    if (startMin < LIST_START || endMin > LIST_END) {
      setFormError("Times must be within 06:00–23:00.");
      return;
    }
    const others = slots.filter(
      (s, i) => form.day === s.day && i !== form.editingIndex,
    );
    const overlaps = others.some(
      (s) => startMin < toMin(s.end) && endMin > toMin(s.start),
    );
    if (overlaps) {
      setFormError("That time overlaps another class on this day.");
      return;
    }
    // outside study hours: allowed but flagged (gaps are computed 08:00-22:00)
    if (endMin <= 8 * 60 || startMin >= 22 * 60) {
      setFormWarning("This is outside study hours (08:00–22:00) and won't affect your plan.");
    } else {
      setFormWarning(null);
    }
    const next: Slot = {
      day: form.day,
      start: form.start,
      end: form.end,
      label: form.label.trim() || undefined,
    };
    if (form.editingIndex === null) {
      setSlots(sortedSlots([...slots, next]));
    } else {
      const copy = slots.slice();
      copy[form.editingIndex] = next;
      setSlots(sortedSlots(copy));
    }
    setForm(null);
    setFormError(null);
  }

  function deleteSlot(slot: Slot) {
    setSlots((ss) => ss.filter((s) => s !== slot));
  }

  // ---- save ----
  async function save() {
    setError(null);
    setSaving(true);
    try {
      const saveRes = await fetch("/api/busy-slots", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          slots: slots.map((s) => ({
            day: s.day,
            start_time: s.start,
            end_time: s.end,
          })),
        }),
      });
      const saveData = await saveRes.json();
      if (!saveRes.ok) {
        setError(saveData.error ?? `Save failed (${saveRes.status})`);
        return;
      }
      const planRes = await fetch("/api/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      if (!planRes.ok) {
        const planData = await planRes.json();
        console.error("[timetable] plan generation failed:", planData.error);
      }
      router.push("/dashboard");
    } catch {
      setError("Network error — could not save. Try again.");
    } finally {
      setSaving(false);
    }
  }

  // ---- imports ----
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
    ctx.fillStyle = "#9ca3af";
    ctx.font = `${Math.max(12, Math.round(14 * scale))}px sans-serif`;
    ctx.fillText("end of timetable", side, side + h + Math.round(bottom / 2));
    return canvas.toDataURL("image/jpeg", 0.85);
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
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
        body: JSON.stringify({ image: dataUrl }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? `Could not read the timetable (${res.status}).`);
        return;
      }
      const found: { day: number; start_time: string; end_time: string }[] = data.slots ?? [];
      if (found.length === 0) {
        setError("No class blocks were found in that image. You can still add classes manually.");
        return;
      }
      beginImport(
        sortedSlots(
          found.map((f) => ({
            day: f.day,
            start: f.start_time.slice(0, 5),
            end: f.end_time.slice(0, 5),
            label: (f as { label?: string }).label,
          })),
        ),
        "screenshot",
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

  /** Common import entry: replace directly when empty, else ask. */
  function beginImport(incoming: Slot[], source: string) {
    if (slots.length === 0) {
      commitImport(incoming, "replace", source);
    } else {
      setImportDialog({ incoming, source });
    }
  }

  /** Apply the chosen import mode; record undo state for ~10s. */
  function commitImport(incoming: Slot[], mode: "replace" | "add", source: string) {
    const previous = slots;
    let next: Slot[];
    let skipped = 0;
    if (mode === "replace") {
      next = incoming;
    } else {
      // merge: skip exact duplicates and overlaps with existing classes
      next = [...previous];
      for (const inc of incoming) {
        const dup = previous.some(
          (s) => s.day === inc.day && s.start === inc.start && s.end === inc.end,
        );
        const overlaps = previous.some(
          (s) =>
            s.day === inc.day &&
            toMin(inc.start) < toMin(s.end) &&
            toMin(inc.end) > toMin(s.start),
        );
        if (dup || overlaps) skipped++;
        else next.push(inc);
      }
      next = sortedSlots(next);
    }
    setSlots(next);
    setImportDialog(null);
    setView("list");
    const skippedNote =
      mode === "add" && skipped > 0 ? ` ${skipped} overlapping class${skipped === 1 ? "" : "es"} skipped.` : "";
    setParseNote(
      `We found ${incoming.length} class${incoming.length === 1 ? "" : "es"} from the ${source}.${skippedNote} Check them and fix any mistakes before saving. Check that the last class of the week is listed.`,
    );
    showUndo(previous, `${mode === "replace" ? "Replaced" : "Added"} — Undo?`);
  }

  /** Show the undo toast for ~10 seconds. */
  function showUndo(previous: Slot[], label: string) {
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setUndoState({ slots: previous, label });
    undoTimer.current = setTimeout(() => setUndoState(null), 10_000);
  }

  function undo() {
    if (!undoState) return;
    if (undoTimer.current) clearTimeout(undoTimer.current);
    setSlots(undoState.slots);
    setUndoState(null);
    setParseNote("Restored the previous timetable.");
  }

  function applyPastedText() {
    if (pasteText.trim().length === 0) return;
    const entries = parseTimetableText(pasteText);
    if (entries.length === 0) {
      // inline error inside the dialog (M3), page state untouched
      setPasteError(
        "No classes found. Copy your timetable from APSpace (select all on the timetable page) and paste it here.",
      );
      return;
    }
    setPasteError(null);
    setError(null);
    beginImport(
      sortedSlots(entries.map((e) => ({ day: e.day, start: e.start, end: e.end, label: e.label }))),
      "pasted text",
    );
    setPasteOpen(false);
    setPasteText("");
  }

  const slotCount = slots.length;

  return (
    <div className="w-full">
      {/* title row: title left, view toggle right */}
      <div className="mb-6 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-ink">Your weekly timetable</h1>
          <p className="mt-2 text-sm text-muted">
            Mark your classes and commitments — everything else is study time.
          </p>
        </div>
        {/* view tabs */}
        <div
          className="flex rounded-xl border border-line bg-card p-1"
          role="tablist"
          aria-label="Timetable view"
        >
          {(["list", "grid"] as const).map((v) => (
            <button
              key={v}
              role="tab"
              aria-selected={view === v}
              onClick={() => setView(v)}
              className={`min-h-9 rounded-lg px-4 py-2 text-sm font-semibold capitalize transition-colors duration-150 ${
                view === v
                  ? "bg-accent-strong text-white dark:bg-accent-strong"
                  : "text-muted hover:text-ink"
              }`}
            >
              {v} view
            </button>
          ))}
        </div>
      </div>

      {error && (
        <div role="alert" className="mb-6 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
          {error}
        </div>
      )}

      {parseNote && (
        <div className="mb-6 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-3 text-sm text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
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
      {/* import buttons row, privacy note under them */}
      <div className="mb-6">
        <div className="flex flex-wrap items-center gap-2">
          <button
            onClick={() => fileInput.current?.click()}
            disabled={parsing || loading}
            className="inline-flex h-11 items-center rounded-xl border border-accent px-4 text-sm font-medium text-accent-strong transition-colors duration-150 hover:bg-accent-soft focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:border-accent-strong dark:text-accent dark:hover:bg-accent-strong/10"
          >
            {parsing ? "Reading your timetable…" : "Upload timetable screenshot"}
          </button>
          <button
            onClick={() => {
              setPasteError(null);
              setPasteOpen(true);
            }}
            disabled={parsing || loading}
            className="inline-flex h-11 items-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:hover:border-accent-strong dark:hover:text-accent"
          >
            Paste timetable text
          </button>
        </div>
        <p className="mt-2 text-xs text-muted">
          Crop out your name and student ID first. Your image is sent to the AI
          to read the classes, is not stored, and is deleted right after. Pasted
          text is parsed on your device and never sent anywhere.
        </p>
      </div>

      {/* paste modal */}
      {pasteOpen && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Paste timetable text"
          onClick={() => setPasteOpen(false)}
        >
          <div
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-5 shadow-lg sm:max-h-none sm:rounded-2xl sm:p-6"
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
              className="mt-3 w-full rounded-xl border border-line bg-background px-3.5 py-2.5 font-mono text-base text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
            />
            {pasteError && (
              <p role="alert" className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-4 py-3 text-sm text-rose-700 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-300">
                {pasteError}
              </p>
            )}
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
                className="min-h-11 rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:bg-accent-strong dark:hover:bg-accent-strong"
              >
                Parse text
              </button>
            </div>
          </div>
        </div>
      )}

      {/* add/edit class modal */}
      {form && form.day !== null && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={form.editingIndex === null ? "Add class" : "Edit class"}
          onClick={() => setForm(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setForm(null);
          }}
        >
          <div
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-5 shadow-lg sm:max-h-none sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-ink">
              {form.editingIndex === null ? `Add class · ${DAY_FULL[form.day]}` : "Edit class"}
            </h2>
            <div className="mt-4 space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="class-start" className="mb-1.5 block text-sm font-medium text-ink">
                    Start time
                  </label>
                  <input
                    id="class-start"
                    type="time"
                    step={300}
                    value={form.start}
                    onChange={(e) => setForm({ ...form, start: e.target.value })}
                    className="w-full rounded-xl border border-line bg-background px-3 py-2.5 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                  />
                </div>
                <div>
                  <label htmlFor="class-end" className="mb-1.5 block text-sm font-medium text-ink">
                    End time
                  </label>
                  <input
                    id="class-end"
                    type="time"
                    step={300}
                    value={form.end}
                    onChange={(e) => setForm({ ...form, end: e.target.value })}
                    className="w-full rounded-xl border border-line bg-background px-3 py-2.5 text-base text-ink focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                  />
                </div>
              </div>
              <div>
                <label htmlFor="class-label" className="mb-1.5 block text-sm font-medium text-ink">
                  Label (optional)
                </label>
                <input
                  id="class-label"
                  value={form.label}
                  onChange={(e) => setForm({ ...form, label: e.target.value })}
                  placeholder="SDM Lecture"
                  className="w-full rounded-xl border border-line bg-background px-3 py-2.5 text-base text-ink placeholder:text-muted/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/30"
                />
              </div>
              {formError && (
                <p role="alert" className="text-sm text-rose-600 dark:text-rose-400">
                  {formError}
                </p>
              )}
              {formWarning && (
                <p className="text-sm text-amber-600 dark:text-amber-400">
                  {formWarning}
                </p>
              )}
              <div className="flex justify-end gap-2">
                <button
                  onClick={() => setForm(null)}
                  className="min-h-11 rounded-xl border border-line px-4 py-2.5 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  onClick={submitForm}
                  className="min-h-11 rounded-xl bg-accent-strong px-5 py-2.5 text-sm font-semibold text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
                >
                  {form.editingIndex === null ? "Add class" : "Save changes"}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* import dialog: replace or add */}
      {importDialog && (
        <div
          className="fixed inset-0 z-50 flex items-end justify-center bg-black/50 sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Import classes"
          onClick={() => setImportDialog(null)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setImportDialog(null);
          }}
        >
          <div
            className="max-h-[90dvh] w-full overflow-y-auto rounded-t-2xl border border-line bg-card p-5 shadow-lg sm:max-h-none sm:rounded-2xl sm:p-6"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-base font-semibold text-ink">
              We found {importDialog.incoming.length} class{importDialog.incoming.length === 1 ? "" : "es"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              Replace your current {slots.length} class{slots.length === 1 ? "" : "es"}, or add{" "}
              {importDialog.incoming.length} to them?
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                onClick={() => commitImport(importDialog.incoming, "add", importDialog.source)}
                className="inline-flex h-11 items-center justify-center rounded-xl bg-accent-strong px-4 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
              >
                Add to my classes
              </button>
              <button
                onClick={() => commitImport(importDialog.incoming, "replace", importDialog.source)}
                className="inline-flex h-11 items-center justify-center rounded-xl border border-line px-4 text-sm font-medium text-ink transition-colors duration-150 hover:border-accent hover:text-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:hover:border-accent-strong dark:hover:text-accent"
              >
                Replace all
              </button>
              <button
                onClick={() => setImportDialog(null)}
                className="inline-flex h-11 items-center justify-center rounded-xl px-4 text-sm font-medium text-muted transition-colors duration-150 hover:text-ink"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}

      {/* undo toast */}
      {undoState && (
        <div className="fixed inset-x-4 bottom-24 z-40 mx-auto flex max-w-sm items-center justify-between gap-3 rounded-xl border border-line bg-card px-4 py-3 shadow-lg md:bottom-6">
          <span className="text-sm text-ink">{undoState.label}</span>
          <button
            onClick={undo}
            className="inline-flex h-9 items-center rounded-lg bg-accent-strong px-3 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong dark:bg-accent-strong dark:hover:bg-accent-strong"
          >
            Undo
          </button>
        </div>
      )}

      {loading ? (
        <div className="mt-8 text-sm text-muted">Loading your timetable…</div>
      ) : view === "list" ? (
        <div className="mt-6 space-y-4">
          {/* summary */}
          <p className="text-sm font-medium text-ink">
            {slotCount} class{slotCount === 1 ? "" : "es"}
            <span className="ml-2 font-normal text-emerald-700 dark:text-emerald-400">
              {totalFreeHours} free hours per week
            </span>
          </p>

          {/* day sections */}
          {DAYS.map((d, di) => {
            const daySlots = slots.filter((s) => s.day === di);
            const dayGaps = gapsByDay[di];
            return (
              <section
                key={d}
                className={`rounded-2xl border p-4 shadow-sm dark:shadow-none sm:p-5 ${
                  daySlots.length === 0
                    ? "border-emerald-200 bg-emerald-50/60 dark:border-emerald-900 dark:bg-emerald-500/5"
                    : "border-line bg-card"
                }`}
              >
                <div className="flex items-center justify-between">
                  <h2 className="text-base font-semibold text-ink">{DAY_FULL[di]}</h2>
                  <button
                    onClick={() => openAdd(di)}
                    className="min-h-9 rounded-lg border border-accent px-3 py-2 text-xs font-semibold text-accent-strong transition-colors duration-150 hover:bg-accent-soft dark:border-accent-strong dark:text-accent dark:hover:bg-accent-strong/10"
                  >
                    + Add class
                  </button>
                </div>

                {daySlots.length === 0 ? (
                  <p className="mt-3 text-sm text-emerald-700 dark:text-emerald-400">
                    No classes: free all day
                  </p>
                ) : (
                  <ul className="mt-3 space-y-2">
                    {daySlots.map((s) => {
                      const durLabel = formatDuration(
                        (toMin(s.end) - toMin(s.start)) / 60,
                      );
                      return (
                        <li
                          key={`${s.day}-${s.start}-${s.end}`}
                          className="flex flex-wrap items-center gap-x-3 gap-y-1.5 rounded-xl border border-line bg-background px-3.5 py-3 dark:bg-background/60"
                        >
                          <span className="font-mono text-sm font-medium text-ink">
                            {s.start} - {s.end}
                          </span>
                          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs text-muted dark:bg-slate-700/60 dark:text-slate-300">
                            {durLabel}
                          </span>
                          {s.label && (
                            <span className="truncate text-sm text-muted">{s.label}</span>
                          )}
                          <span className="ml-auto flex gap-1.5">
                            <button
                              onClick={() => openEdit(s)}
                              aria-label={`Edit ${s.label ?? s.start + " class"}`}
                              className="min-h-9 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-muted transition-colors duration-150 hover:text-accent-strong dark:hover:text-accent"
                            >
                              Edit
                            </button>
                            <button
                              onClick={() => deleteSlot(s)}
                              aria-label={`Delete ${s.label ?? s.start + " class"}`}
                              className="min-h-9 rounded-lg border border-line px-2.5 py-1.5 text-xs font-medium text-muted transition-colors duration-150 hover:border-rose-300 hover:text-rose-600 dark:hover:border-rose-700 dark:hover:text-rose-400"
                            >
                              Delete
                            </button>
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {dayGaps.length > 0 && (
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {dayGaps.map((g) => (
                      <span
                        key={g.start}
                        className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-500/10 dark:text-emerald-400"
                      >
                        Free {g.start} - {g.end}
                      </span>
                    ))}
                  </div>
                )}
              </section>
            );
          })}
        </div>
      ) : (
        <div>
        {/* legend directly above the grid, left-aligned */}
        <div className="mb-2 flex items-center gap-4 text-xs font-medium" aria-label="Grid legend">
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-3 w-3 rounded-sm border border-slate-400 bg-slate-500/40 dark:border-slate-500 dark:bg-slate-500/30" aria-hidden="true" />
            Class
          </span>
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-3 w-3 rounded-sm border border-emerald-300 bg-emerald-100 dark:border-emerald-700 dark:bg-emerald-500/15" aria-hidden="true" />
            Free
          </span>
          <span className="flex items-center gap-1.5 text-muted">
            <span className="h-3 w-3 rounded-sm border border-accent bg-accent-soft dark:border-accent dark:bg-accent/25" aria-hidden="true" />
            Study
          </span>
        </div>
        <div
          className="max-h-[70vh] overflow-auto rounded-2xl border border-line bg-card shadow-sm dark:shadow-none"
          style={{ touchAction: "pan-x pan-y" }}
          onPointerUp={cellUp}
          onPointerLeave={cellUp}
        >
          <div className="relative select-none">
            {/* time gutter + day columns */}
            <div className="sticky top-0 z-20 flex border-b border-line bg-card">
              <div className="sticky left-0 z-30 w-14 shrink-0 border-r border-line bg-card py-2 text-center text-xs font-medium text-muted">
                Time
              </div>
              {DAYS.map((d) => (
                <div
                  key={d}
                  className="flex-1 border-l border-line py-2 text-center text-xs font-semibold text-ink"
                >
                  {d}
                </div>
              ))}
            </div>
            {/* hour rows (background grid + click targets) */}
            {Array.from({ length: HOUR_ROWS }, (_, h) => (
              <div key={h} className="flex border-b border-line/40" style={{ height: HOUR_PX }}>
                <div className="sticky left-0 z-10 w-14 shrink-0 border-r border-line bg-card pr-1 pt-0.5 text-right text-xs text-muted">
                  {fromMin(GRID_START + h * 60)}
                </div>
                {DAYS.map((_, d) => (
                  <div
                    key={d}
                    className="relative flex-1 cursor-pointer border-l border-line/40 bg-emerald-100/50 transition-colors duration-150 hover:bg-emerald-100/70 dark:bg-emerald-500/10 dark:hover:bg-emerald-500/20"
                    onPointerDown={(e) => {
                      e.preventDefault();
                      // toggle the half-hour cell containing the click
                      const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                      const y = e.clientY - rect.top;
                      const half = y < HOUR_PX / 2 ? 0 : 1;
                      cellDown(d, h * 2 + half);
                    }}
                    onPointerEnter={() => cellEnter(d, h * 2)}
                    aria-label={`${DAYS[d]} ${fromMin(GRID_START + h * 60)} hour row`}
                  />
                ))}
              </div>
            ))}
            {/* exact-time class blocks overlay */}
            {slots.map((slot) => {
              const startMin = toMin(slot.start);
              const endMin = toMin(slot.end);
              // clip to the 08:00-22:00 grid window
              const cs = Math.max(GRID_START, startMin);
              const ce = Math.min(GRID_END, endMin);
              if (ce <= cs) return null;
              const top = ((cs - GRID_START) / 60) * HOUR_PX;
              const height = ((ce - cs) / 60) * HOUR_PX;
              return (
                <div
                  key={`${slot.day}-${slot.start}-${slot.end}`}
                  className="pointer-events-none absolute z-10 overflow-hidden rounded-md border border-slate-500/60 bg-slate-500/40 px-1 py-0.5 text-[10px] font-semibold leading-tight text-slate-100 dark:border-slate-600/60 dark:bg-slate-500/30 dark:text-slate-200"
                  style={{
                    top: `${top + 33}px`, // below the sticky header
                    left: `calc(3.5rem + ${slot.day} * (100% - 3.5rem) / 7)`,
                    width: `calc((100% - 3.5rem) / 7 - 2px)`,
                    height: `${height - 2}px`,
                  }}
                  title={`${slot.start}–${slot.end}${slot.label ? ` · ${slot.label}` : ""}`}
                >
                  {slot.label && height >= 44 && (
                    <span className="block truncate">
                      {slot.label}
                    </span>
                  )}
                  {slot.label && height >= 60 ? (
                    <span className="block truncate font-normal opacity-80">
                      {slot.start}–{slot.end}
                    </span>
                  ) : (
                    <span className="block truncate">{slot.start}–{slot.end}</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
        </div>
      )}

      {/* actions */}
      <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-medium text-emerald-700 dark:text-emerald-400">
          {totalFreeHours} free hours per week
          <span className="ml-2 font-normal text-muted">
            ({slotCount} class{slotCount === 1 ? "" : "es"})
          </span>
        </p>
        <div className="flex flex-wrap items-center gap-2">
          {confirmClear ? (
            <>
              <span className="text-sm text-muted">Clear everything?</span>
              <button
                onClick={() => {
                  showUndo(slots, "Cleared — Undo?");
                  setSlots([]);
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
            slotCount > 0 && (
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
            className="inline-flex h-11 items-center rounded-xl bg-accent-strong px-6 text-sm font-medium text-white transition-colors duration-150 hover:bg-accent-strong focus:outline-none focus-visible:ring-2 focus-visible:ring-accent-strong disabled:cursor-not-allowed disabled:opacity-60 dark:bg-accent-strong dark:hover:bg-accent-strong"
          >
            {saving ? "Saving and planning…" : "Save and generate my plan"}
          </button>
        </div>
      </div>
    </div>
  );
}
