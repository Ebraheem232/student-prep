import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";
import { YEAR_MIN, YEAR_MAX, NAME_MAX, UNI_MAX, MAJOR_MAX } from "@/lib/constants";
import { STATES } from "@/lib/holidays";
import { effectiveHours } from "@/lib/schedule";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

const ALLOWED_ROLES = [
  "AI/ML Engineer",
  "Software Developer",
  "Data Analyst",
  "Cybersecurity Analyst",
] as const;

export async function GET(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  if (params.id !== session.id) {
    return NextResponse.json(
      { error: "User not found" },
      { status: 404, headers: NO_STORE },
    );
  }
  try {
    let { data, error } = await getSupabase()
      .from("users")
      .select("id, name, email, uni, year, major, target_role, weekly_hours, level, include_weekends, state")
      .eq("id", session.id)
      .single();
    // degrade safely when the newer columns are not applied yet
    if (error && (error.code === "42703" || error.code === "PGRST204")) {
      const retry = await getSupabase()
        .from("users")
        .select("id, name, email, uni, year, major, target_role, weekly_hours, level")
        .eq("id", session.id)
        .single();
      data = retry.data as typeof data;
      error = retry.error;
    }
    if (error || !data) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }
    // include_weekends/state are undefined until the schema patch is applied
    const withFlag = {
      ...data,
      include_weekends: (data as { include_weekends?: boolean }).include_weekends === true,
      state: typeof (data as { state?: unknown }).state === "string" ? (data as { state: string }).state : "",
    };

    // total effective study hours for the user's track (profile hint);
    // ?role= overrides the track (used when previewing a role switch).
    // Non-critical: null when the lookup fails.
    const roleParam = new URL(req.url).searchParams.get("role");
    const roleForHint =
      roleParam && (ALLOWED_ROLES as readonly string[]).includes(roleParam)
        ? roleParam
        : data.target_role;
    let contentHours: number | null = null;
    try {
      const { data: rawRes, error: resErr } = await getSupabase()
        .from("resources")
        .select("type, base_hours")
        .contains("role_tags", [roleForHint]);
      if (!resErr && rawRes) {
        contentHours = rawRes.reduce(
          (s: number, r: { type: string; base_hours: number }) =>
            s + effectiveHours(Number(r.base_hours), r.type as "course" | "lab" | "video" | "article"),
          0,
        );
      }
    } catch {
      // hint stays hidden
    }

    return NextResponse.json({ ...withFlag, content_hours: contentHours }, { headers: NO_STORE });
  } catch (e) {
    console.error("[api/users/:id] GET failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not load profile" },
      { status: 500, headers: NO_STORE },
    );
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  if (params.id !== session.id) {
    return NextResponse.json(
      { error: "User not found" },
      { status: 404, headers: NO_STORE },
    );
  }
  const userId = session.id;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_STORE },
    );
  }

  // whitelist: only these fields are updatable; email and id are ignored
  const updates: Partial<{
    name: string;
    uni: string;
    year: number;
    major: string;
    target_role: string;
    weekly_hours: number;
    include_weekends: boolean;
    state: string | null;
  }> = {};

  if (typeof body.name === "string") {
    const name = body.name.trim();
    if (name.length > NAME_MAX) {
      return NextResponse.json(
        { error: `Name must be at most ${NAME_MAX} characters` },
        { status: 400, headers: NO_STORE },
      );
    }
    if (name.length < 2) {
      return NextResponse.json(
        { error: "Name must be at least 2 characters" },
        { status: 400, headers: NO_STORE },
      );
    }
    updates.name = name;
  }
  if (typeof body.uni === "string") updates.uni = body.uni.trim().slice(0, UNI_MAX);
  if (typeof body.major === "string") updates.major = body.major.trim().slice(0, MAJOR_MAX);
  if (body.year !== undefined) {
    const year =
      typeof body.year === "number"
        ? body.year
        : typeof body.year === "string" && body.year !== ""
          ? Number(body.year)
          : NaN;
    if (!Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) {
      return NextResponse.json(
        { error: "Year must be an integer between 1 and 8" },
        { status: 400, headers: NO_STORE },
      );
    }
    updates.year = year;
  }
  if (typeof body.target_role === "string") {
    if (!ALLOWED_ROLES.includes(body.target_role as (typeof ALLOWED_ROLES)[number])) {
      return NextResponse.json(
        { error: "Target role must be one of the 4 supported roles" },
        { status: 400, headers: NO_STORE },
      );
    }
    updates.target_role = body.target_role;
  }
  if (body.weekly_hours !== undefined) {
    const wh =
      typeof body.weekly_hours === "number"
        ? body.weekly_hours
        : typeof body.weekly_hours === "string" && body.weekly_hours !== ""
          ? Number(body.weekly_hours)
          : NaN;
    if (!Number.isFinite(wh) || wh < 1 || wh > 40) {
      return NextResponse.json(
        { error: "Weekly hours must be between 1 and 40" },
        { status: 400, headers: NO_STORE },
      );
    }
    if (!Number.isInteger(wh)) {
      return NextResponse.json(
        { error: "Weekly hours must be a whole number" },
        { status: 400, headers: NO_STORE },
      );
    }
    updates.weekly_hours = wh;
  }
  if (typeof body.include_weekends === "boolean") {
    updates.include_weekends = body.include_weekends;
  }
  if (body.state !== undefined) {
    if (body.state === null || body.state === "") {
      updates.state = null; // "Not set"
    } else if (typeof body.state === "string") {
      const st = body.state.trim();
      if (!(STATES as readonly string[]).includes(st)) {
        return NextResponse.json(
          { error: "State must be a Malaysian state or empty" },
          { status: 400, headers: NO_STORE },
        );
      }
      updates.state = st;
    }
  }

  if (Object.keys(updates).length === 0) {
    return NextResponse.json(
      { error: "No updatable fields provided" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    let { data, error } = await getSupabase()
      .from("users")
      .update(updates)
      .eq("id", userId)
      .select("id, name, uni, year, major, target_role, weekly_hours, level, include_weekends, state")
      .single();

    // degrade safely when the newer columns are not applied yet: retry
    // without the unknown keys/columns
    if (error && (error.code === "42703" || error.code === "PGRST204")) {
      const legacy = { ...updates } as Record<string, unknown>;
      delete legacy.include_weekends;
      delete legacy.state;
      if (Object.keys(legacy).length === 0) {
        // only new-field updates were requested and they can't persist yet
        return NextResponse.json(
          { error: "This setting is not available yet — run the pending schema update." },
          { status: 501, headers: NO_STORE },
        );
      }
      const retry = await getSupabase()
        .from("users")
        .update(legacy)
        .eq("id", userId)
        .select("id, name, uni, year, major, target_role, weekly_hours, level")
        .single();
      data = retry.data as typeof data;
      error = retry.error;
    }

    if (error || !data) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }

    return NextResponse.json(data, { headers: NO_STORE });
  } catch (e) {
    console.error("[api/users/:id] PATCH failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not update profile" },
      { status: 500, headers: NO_STORE },
    );
  }
}
