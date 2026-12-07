import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { hashPassword, passwordError } from "@/lib/password";
import { checkIpHourly } from "@/lib/globalLimits";
import { createSessionValue } from "@/lib/serverSession";
import { buildSessionCookie } from "@/lib/sessionUser";
import { YEAR_MIN, YEAR_MAX, NAME_MAX, EMAIL_MAX, UNI_MAX, MAJOR_MAX } from "@/lib/constants";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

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
      { status: 400, headers: NO_STORE },
    );
  }

  const name = typeof body.name === "string" ? body.name.trim() : "";
  const email = typeof body.email === "string" ? body.email.trim().toLowerCase() : "";
  const uni = typeof body.uni === "string" ? body.uni.trim() : "";
  const yearRaw = body.year;
  const major = typeof body.major === "string" ? body.major.trim() : "";
  const targetRole = typeof body.target_role === "string" ? body.target_role : "";
  const weeklyHoursRaw = body.weekly_hours;
  const password = typeof body.password === "string" ? body.password : "";

  const errors: string[] = [];
  if (name.length < 2) errors.push("Name must be at least 2 characters");
  if (name.length > NAME_MAX) errors.push(`Name must be at most ${NAME_MAX} characters`);
  if (email.length > EMAIL_MAX) errors.push(`Email must be at most ${EMAIL_MAX} characters`);
  if (uni.length > UNI_MAX) errors.push(`University must be at most ${UNI_MAX} characters`);
  if (major.length > MAJOR_MAX) errors.push(`Major must be at most ${MAJOR_MAX} characters`);
  if (!EMAIL_RE.test(email)) errors.push("Invalid email address");
  const year =
    typeof yearRaw === "number"
      ? yearRaw
      : typeof yearRaw === "string" && yearRaw !== ""
        ? Number(yearRaw)
        : null;
  if (year === null || !Number.isInteger(year) || year < YEAR_MIN || year > YEAR_MAX) {
    errors.push(`Year must be an integer between ${YEAR_MIN} and ${YEAR_MAX}`);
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
  } else if (!Number.isInteger(weeklyHours)) {
    errors.push("Weekly hours must be a whole number");
  }
  const pwError = passwordError(password);
  if (pwError) errors.push(pwError);

  if (errors.length > 0) {
    return NextResponse.json(
      { error: errors.join("; ") },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    // best-effort limit: 20 new signups per IP per hour
    const ip =
      req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
    if (!checkIpHourly("signup", ip, 20)) {
      return NextResponse.json(
        { error: "Too many signups from this network. Try again later." },
        { status: 429, headers: NO_STORE },
      );
    }

    const sb = getSupabase();

    // signup only: an existing email must never be upserted or leak its id
    const { data: existing } = await sb
      .from("users")
      .select("id")
      .eq("email", email)
      .maybeSingle();
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in." },
        { status: 409, headers: NO_STORE },
      );
    }

    const passwordHash = await hashPassword(password);

    const { data, error } = await sb
      .from("users")
      .insert({
        name,
        email,
        uni,
        year: year as number,
        major,
        target_role: targetRole,
        weekly_hours: weeklyHours as number,
        password_hash: passwordHash,
      })
      .select("id, email, name, session_version")
      .single();

    if (error) {
      // unique race on concurrent signups
      if (error.code === "23505") {
        return NextResponse.json(
          { error: "An account with this email already exists. Please log in." },
          { status: 409, headers: NO_STORE },
        );
      }
      throw error;
    }

    // sign the new user in (session cookie, 14 days)
    const cookie = createSessionValue(data.id, data.session_version ?? 0);
    return new NextResponse(
      JSON.stringify({ user_id: data.id, email: data.email, name: data.name }),
      {
        status: 201,
        headers: {
          "Content-Type": "application/json",
          "Cache-Control": "no-store",
          "Set-Cookie": buildSessionCookie(cookie, 14 * 24 * 60 * 60),
        },
      },
    );
  } catch (e) {
    console.error("[api/users] signup failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not create the account" },
      { status: 500, headers: NO_STORE },
    );
  }
}
