import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const DAY_START = "06:00";
const DAY_END = "23:00";
const MAX_SLOTS = 100;

function toMin(t: string): number {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

interface SlotInput {
  day: number;
  start_time: string;
  end_time: string;
}

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json(
      { error: "Missing or invalid userId" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const { data, error } = await getSupabase()
      .from("busy_slots")
      .select("day, start_time, end_time")
      .eq("user_id", userId)
      .order("day")
      .order("start_time");

    if (error) throw error;

    return NextResponse.json(
      { slots: data ?? [] },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/busy-slots] GET failed:", e);
    return NextResponse.json(
      { error: "Could not load slots" },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function POST(req: NextRequest) {
  let body: { userId?: unknown; slots?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_STORE },
    );
  }

  const userId = typeof body.userId === "string" ? body.userId : "";
  if (!/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json(
      { error: "Missing or invalid userId" },
      { status: 400, headers: NO_STORE },
    );
  }

  if (!Array.isArray(body.slots)) {
    return NextResponse.json(
      { error: "slots must be an array" },
      { status: 400, headers: NO_STORE },
    );
  }
  if (body.slots.length > MAX_SLOTS) {
    return NextResponse.json(
      { error: `Too many slots (max ${MAX_SLOTS})` },
      { status: 400, headers: NO_STORE },
    );
  }

  const slots: SlotInput[] = [];
  for (const raw of body.slots) {
    const s = raw as Partial<SlotInput>;
    if (
      typeof s.day !== "number" ||
      !Number.isInteger(s.day) ||
      s.day < 0 ||
      s.day > 6 ||
      typeof s.start_time !== "string" ||
      typeof s.end_time !== "string" ||
      !TIME_RE.test(s.start_time) ||
      !TIME_RE.test(s.end_time)
    ) {
      return NextResponse.json(
        { error: "Each slot needs day (0-6) and HH:MM start_time/end_time" },
        { status: 400, headers: NO_STORE },
      );
    }
    if (toMin(s.end_time) <= toMin(s.start_time)) {
      return NextResponse.json(
        { error: "end_time must be after start_time" },
        { status: 400, headers: NO_STORE },
      );
    }
    if (toMin(s.start_time) < toMin(DAY_START) || toMin(s.end_time) > toMin(DAY_END)) {
      return NextResponse.json(
        { error: `Slots must be within ${DAY_START}-${DAY_END}` },
        { status: 400, headers: NO_STORE },
      );
    }
    slots.push({ day: s.day, start_time: s.start_time, end_time: s.end_time });
  }

  try {
    const sb = getSupabase();

    const { data: user, error: userErr } = await sb
      .from("users")
      .select("id")
      .eq("id", userId)
      .single();
    if (userErr || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }

    // delete-then-insert in one transaction
    const { error: txError } = await sb.rpc("replace_busy_slots", {
      p_user_id: userId,
      p_slots: slots.map((s) => ({
        day: s.day,
        start_time: s.start_time,
        end_time: s.end_time,
      })),
    });
    if (txError) throw txError;

    return NextResponse.json(
      { saved: slots.length },
      { status: 201, headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/busy-slots] POST failed:", e);
    return NextResponse.json(
      { error: "Could not save slots" },
      { status: 500, headers: NO_STORE },
    );
  }
}
