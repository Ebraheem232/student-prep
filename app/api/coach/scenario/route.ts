import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";
import { chat, AiConfigError } from "@/lib/ai";
import { signScenario } from "@/lib/scenarioSignature";
import { checkDailyCap, TRY_TOMORROW } from "@/lib/globalLimits";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "no-store" };

const ALLOWED_ROLES = [
  "AI/ML Engineer",
  "Software Developer",
  "Data Analyst",
  "Cybersecurity Analyst",
] as const;

const SYSTEM_PROMPT = `You invent ONE realistic workplace communication scenario for a Malaysian university student, for practising professional messages.

IMPORTANT: respond ONLY with the JSON object described below. No other text.

The scenario must:
- be set in a MALAYSIAN or regional workplace the student could realistically be in: an internship, a part-time job, a final-year project team, or their first job after graduating
- fit the student's target role and year of study
- be a situation that requires WRITING a short professional message (email, chat message, or reply)
- be specific and concrete: named roles (manager, supervisor, teammate), a real-ish task, a real deadline
- be safe for work: no romance, violence, illegal activity, slurs, or personal data of real people

Respond ONLY with JSON in exactly this shape:
{"title": "<max 60 characters>", "situation": "<2-4 sentences, ending with what the student must write>"}`;

interface GeneratedScenario {
  title: string;
  situation: string;
}

function yearPhrase(year: number | null): string {
  if (year === null) return "unknown year of study";
  if (year >= 4) return `final-year student (year ${year})`;
  if (year === 1) return "first-year student";
  return `year ${year} student`;
}

function extractJson(text: string): unknown {
  let t = text.trim();
  const fence = t.match(/```(?:json)?\s*([\s\S]*?)```/);
  if (fence) t = fence[1].trim();
  const start = t.indexOf("{");
  const end = t.lastIndexOf("}");
  if (start !== -1 && end > start) t = t.slice(start, end + 1);
  return JSON.parse(t);
}

/** Structural validation: lengths, types, safety keywords. */
function validateScenario(raw: unknown): GeneratedScenario | null {
  if (!raw || typeof raw !== "object") return null;
  const title = (raw as { title?: unknown }).title;
  const situation = (raw as { situation?: unknown }).situation;
  if (typeof title !== "string" || typeof situation !== "string") return null;
  const t = title.trim();
  const s = situation.trim();
  if (t.length === 0 || t.length > 60) return null;
  if (s.length < 40 || s.length > 700) return null;
  // safety: reject obvious off-topic or unsafe output
  const lower = s.toLowerCase();
  const banned = ["password", "credit card", "ic number", "nric", "kill", "weapon", "drug deal"];
  if (banned.some((w) => lower.includes(w))) return null;
  if (lower.includes("write your answer") === false && !/[.!?]\s*$/.test(s)) return null;
  return { title: t, situation: s };
}

export async function POST(req: NextRequest) {
  // body is ignored; the scenario is always generated for the session user
  await req.json().catch(() => null);

  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  const userId = session.id;

  try {
    const sb = getSupabase();

    const { data: user, error: userErr } = await sb
      .from("users")
      .select("target_role, year")
      .eq("id", userId)
      .single();
    if (userErr || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }
    const role =
      typeof user.target_role === "string" &&
      (ALLOWED_ROLES as readonly string[]).includes(user.target_role)
        ? user.target_role
        : "Software Developer";
    const year = typeof user.year === "number" ? user.year : null;

    // rate limit: generation counts against the same coach limits
    const oneHourAgo = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const { count, error: countErr } = await sb
      .from("sim_attempts")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("created_at", oneHourAgo);
    if (countErr) throw countErr;
    if ((count ?? 0) >= 10) {
      return NextResponse.json(
        { error: "Too many coach attempts — try again in an hour." },
        { status: 429, headers: NO_STORE },
      );
    }
    if (!checkDailyCap("coach", 150)) {
      return NextResponse.json(
        { error: TRY_TOMORROW },
        { status: 429, headers: NO_STORE },
      );
    }

    // generate, retry once on bad JSON or invalid output
    let scenario: GeneratedScenario | null = null;
    for (let attempt = 0; attempt < 2; attempt++) {
      const userPrompt =
        attempt === 0
          ? `Target role: ${role}. The student is a ${yearPhrase(year)} at a Malaysian university.`
          : `Target role: ${role}. The student is a ${yearPhrase(year)}. Previous attempt was invalid — output ONLY the JSON object with title (max 60 chars) and situation (2-4 sentences ending with what to write).`;
      try {
        const raw = await chat([
          { role: "system", content: SYSTEM_PROMPT },
          { role: "user", content: userPrompt },
        ]);
        scenario = validateScenario(extractJson(raw));
        if (scenario) break;
      } catch (e) {
        if (e instanceof AiConfigError) throw e;
        console.error("[api/coach/scenario] attempt failed:", String(e).slice(0, 200));
      }
    }

    if (!scenario) {
      return NextResponse.json(
        { error: "The scenario generator is busy right now. Please try again in a minute." },
        { status: 502, headers: NO_STORE },
      );
    }

    const signature = signScenario(scenario.title, scenario.situation, userId);
    return NextResponse.json(
      { title: scenario.title, situation: scenario.situation, signature },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/coach/scenario] failed:", String(e).slice(0, 300));
    return NextResponse.json(
      {
        error:
          e instanceof AiConfigError
            ? "AI is not configured on the server"
            : "Could not generate a scenario. Please try again.",
      },
      { status: 500, headers: NO_STORE },
    );
  }
}
