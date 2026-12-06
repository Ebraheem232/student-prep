import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { todayInKl } from "@/lib/timezone";
import { sendEmail, maskEmail, escapeHtml, EmailConfigError, EmailSendError } from "@/lib/email";

export const dynamic = "force-dynamic";
export const revalidate = 0;
export const maxDuration = 30;

const NO_STORE = { "Cache-Control": "no-store" };

const DAY_LABELS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function formatDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return `${DAY_LABELS[dt.getUTCDay()]} ${d}/${m}`;
}

function addDays(iso: string, days: number): string {
  const [y, m, d] = iso.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  dt.setUTCDate(dt.getUTCDate() + days);
  return dt.toISOString().slice(0, 10);
}

export async function POST(req: NextRequest) {
  let body: { userId?: unknown };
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

  try {
    const sb = getSupabase();
    const today = todayInKl().toString();

    // recipient always comes from the user's record, never the request
    const { data: user, error: userErr } = await sb
      .from("users")
      .select("id, name, email")
      .eq("id", userId)
      .single();
    if (userErr || !user) {
      return NextResponse.json(
        { error: "User not found" },
        { status: 404, headers: NO_STORE },
      );
    }

    // rate limit: 3 sends per user per day
    const { count, error: rlErr } = await sb
      .from("email_sends")
      .select("*", { count: "exact", head: true })
      .eq("user_id", userId)
      .gte("sent_at", new Date(new Date().setUTCHours(0, 0, 0, 0)).toISOString());
    if (rlErr) throw rlErr;
    if ((count ?? 0) >= 3) {
      return NextResponse.json(
        { error: "Daily email limit reached (3 per day). Try again tomorrow." },
        { status: 429, headers: NO_STORE },
      );
    }

    // tasks for the email: today + next 3 days
    const { data: rawTasks, error: tasksErr } = await sb
      .from("tasks")
      .select(
        "scheduled_date, start_time, end_time, effective_hours, status, resources(title, url)",
      )
      .eq("user_id", userId)
      .gte("scheduled_date", today)
      .lte("scheduled_date", addDays(today, 3))
      .order("scheduled_date")
      .order("start_time");
    if (tasksErr) throw tasksErr;

    const tasks = (rawTasks ?? []).map((t) => {
      const res = Array.isArray(t.resources) ? t.resources[0] : t.resources;
      return {
        date: String(t.scheduled_date),
        start: String(t.start_time).slice(0, 5),
        end: String(t.end_time).slice(0, 5),
        hours: Number(t.effective_hours),
        status: t.status as "todo" | "done",
        title: res?.title ?? "",
        url: res?.url ?? "",
      };
    });

    // progress across the whole current plan
    const { data: allTasks, error: allErr } = await sb
      .from("tasks")
      .select("effective_hours, status")
      .eq("user_id", userId)
      .gte("scheduled_date", today);
    if (allErr) throw allErr;
    const doneH = (allTasks ?? [])
      .filter((t) => t.status === "done")
      .reduce((s, t) => s + Number(t.effective_hours), 0);
    const totalH = (allTasks ?? []).reduce((s, t) => s + Number(t.effective_hours), 0);
    const pct = totalH > 0 ? Math.round((doneH / totalH) * 100) : 0;

    // site link: env first, then request origin
    const siteUrl =
      process.env.NEXT_PUBLIC_SITE_URL ||
      process.env.VERCEL_PROJECT_PRODUCTION_URL ||
      req.nextUrl.origin;

    const todayTasks = tasks.filter((t) => t.date === today);
    const nextTasks = tasks.filter((t) => t.date > today && t.date <= addDays(today, 3));

    // ---------- build both bodies ----------
    const greeting = `Hi ${user.name},`;
    const progressLine = `Your career-readiness progress: ${pct}% (${doneH.toFixed(1)}h done of ${totalH.toFixed(1)}h in your 4-week plan).`;

    const textParts: string[] = [greeting, "", progressLine, ""];
    textParts.push(`TODAY (${formatDate(today)})`);
    if (todayTasks.length === 0) textParts.push("  No tasks scheduled today.");
    for (const t of todayTasks) {
      textParts.push(`  ${t.start}-${t.end}  ${t.title}${t.status === "done" ? " (done)" : ""} — ${t.url}`);
    }
    textParts.push("");
    textParts.push("NEXT 3 DAYS");
    if (nextTasks.length === 0) textParts.push("  No tasks scheduled.");
    for (const t of nextTasks) {
      textParts.push(`  ${formatDate(t.date)} ${t.start}-${t.end}  ${t.title}${t.status === "done" ? " (done)" : ""} — ${t.url}`);
    }
    textParts.push("", "Open your dashboard: " + siteUrl, "", "— Student Workplace Prep");

    const li = (t: { start: string; end: string; title: string; url: string; status: string }) =>
      `<li style="margin:6px 0;"><span style="color:#64748b;font-family:monospace;">${escapeHtml(t.start)}–${escapeHtml(t.end)}</span> <a href="${escapeHtml(t.url)}" style="color:#4f46e5;">${escapeHtml(t.title)}</a>${t.status === "done" ? ' <span style="color:#059669;">✓ done</span>' : ""}</li>`;

    const html = `<div style="font-family:Arial,Helvetica,sans-serif;max-width:560px;margin:0 auto;color:#0f172a;">
<p>${escapeHtml(greeting)}</p>
<p style="font-size:15px;">${escapeHtml(progressLine)}</p>
<div style="background:#e2e8f0;border-radius:8px;height:12px;margin:12px 0;"><div style="background:#4f46e5;border-radius:8px;height:12px;width:${pct}%;"></div></div>
<h3 style="margin:16px 0 4px;font-size:15px;">Today — ${escapeHtml(formatDate(today))}</h3>
<ul style="padding-left:18px;list-style:none;margin:0;">${
      todayTasks.length === 0 ? '<li style="color:#64748b;">No tasks scheduled today.</li>' : todayTasks.map(li).join("")
    }</ul>
<h3 style="margin:16px 0 4px;font-size:15px;">Next 3 days</h3>
<ul style="padding-left:18px;list-style:none;margin:0;">${
      nextTasks.length === 0 ? '<li style="color:#64748b;">No tasks scheduled.</li>' : nextTasks.map(li).join("")
    }</ul>
<p style="margin:20px 0 8px;"><a href="${escapeHtml(siteUrl)}" style="background:#4f46e5;color:#ffffff;padding:10px 18px;border-radius:8px;text-decoration:none;display:inline-block;">Open my dashboard</a></p>
<p style="color:#64748b;font-size:13px;">— Student Workplace Prep · times shown in Malaysia time (Asia/Kuala_Lumpur)</p>
</div>`;

    await sendEmail({
      to: user.email,
      toName: user.name,
      subject: `Your action plan — ${formatDate(today)} · ${pct}% ready`,
      html,
      text: textParts.join("\n"),
    });

    // record the send (best effort; a failure here shouldn't fail the request)
    const { error: recErr } = await sb
      .from("email_sends")
      .insert({ user_id: userId });
    if (recErr) console.error("[api/email] could not record send:", recErr.message);

    return NextResponse.json(
      { sent: true, to: maskEmail(user.email) },
      { headers: NO_STORE },
    );
  } catch (e) {
    if (e instanceof EmailConfigError) {
      console.error("[api/email] config error");
      return NextResponse.json(
        { error: e.message },
        { status: 500, headers: NO_STORE },
      );
    }
    if (e instanceof EmailSendError) {
      console.error("[api/email] provider error, status", e.status);
      return NextResponse.json(
        { error: e.message },
        { status: 502, headers: NO_STORE },
      );
    }
    console.error("[api/email] failed:", String(e).slice(0, 200));
    return NextResponse.json(
      { error: "Could not send email. Please try again." },
      { status: 500, headers: NO_STORE },
    );
  }
}
