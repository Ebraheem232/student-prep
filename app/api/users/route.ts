import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const ALLOWED_ROLES = [
  "AI/ML Engineer",
  "Software Developer",
  "Data Analyst",
  "Cybersecurity Analyst",
] as const;

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export async function POST(req: NextRequest) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const uni = typeof body.uni === "string" ? body.uni.trim() : "";
  const yearRaw = body.year;
  const major = typeof body.major === "string" ? body.major.trim() : "";
  const targetRole = typeof body.target_role === "string" ? body.target_role : "";
  const weeklyHoursRaw = body.weekly_hours;

  const errors: string[] = [];
  if (name.length < 2) errors.push("Name must be at least 2 characters");
  if (!EMAIL_RE.test(email)) errors.push("Invalid email address");
  const year =
    typeof yearRaw === "number"
      ? yearRaw
      : typeof yearRaw === "string" && yearRaw !== ""
        ? Number(yearRaw)
        : null;
  if (year === null || !Number.isInteger(year) || year < 1 || year > 8) {
    errors.push("Year must be an integer between 1 and 8");
  }
  if (!ALLOWED_ROLES.includes(targetRole as (typeof ALLOWED_ROLES)[number])) {
    errors.push("Target role must be one of the 4 supported roles");
  }
  const weeklyHours =
    typeof weeklyHoursRaw === "number"
      ? weeklyHoursRaw
      : typeof weeklyHoursRaw === "string" && weeklyHoursRaw !== ""
        ? Number(weeklyHoursRaw)
        : NaN;
  if (!Number.isFinite(weeklyHours) || weeklyHours < 1 || weeklyHours > 40) {
    errors.push("Weekly hours must be between 1 and 40");
  }

  if (errors.length > 0) {
    return NextResponse.json(
      { error: errors.join("; ") },
      { status: 400, headers: { "Cache-Control": "no-store" } },
    );
  }

  try {
    const { data, error } = await getSupabase()
      .from("users")
      .upsert(
        {
          name,
          email,
          uni,
          year: year as number,
          major,
          target_role: targetRole,
          weekly_hours: weeklyHours as number,
        },
        { onConflict: "email" },
      )
      .select("id, email")
      .single();

    if (error) throw error;

    return NextResponse.json(
      { user_id: data.id, email: data.email },
      { status: 201, headers: { "Cache-Control": "no-store" } },
    );
  } catch (e) {
    console.error("[api/users] upsert failed:", e);
    const message =
      e && typeof e === "object" && "message" in e
        ? String((e as { message?: unknown }).message)
        : "Unexpected error";
    return NextResponse.json(
      { error: `Could not save user: ${message}` },
      { status: 500, headers: { "Cache-Control": "no-store" } },
    );
  }
}
