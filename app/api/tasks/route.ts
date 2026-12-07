import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";
import { todayInKl } from "@/lib/timezone";
import { buildPlanNote } from "@/lib/planNote";
import { Resource } from "@/lib/types";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  const userId = session.id;

  try {
    const today = todayInKl().toString();
    const sb = getSupabase();
    const { data, error } = await sb
      .from("tasks")
      .select(
        "id, resource_id, scheduled_date, start_time, end_time, effective_hours, status, resources(title, url, type)",
      )
      .eq("user_id", userId)
      .gte("scheduled_date", today)
      .order("scheduled_date")
      .order("start_time");

    if (error) throw error;

    const tasks = (data ?? []).map((t) => {
      const res = Array.isArray(t.resources) ? t.resources[0] : t.resources;
      return {
        id: t.id,
        resourceId: t.resource_id,
        date: t.scheduled_date,
        start: String(t.start_time).slice(0, 5),
        end: String(t.end_time).slice(0, 5),
        effective_hours: Number(t.effective_hours),
        status: t.status,
        title: res?.title ?? "",
        url: res?.url ?? "",
        type: res?.type ?? "",
      };
    });

    // the SAME note the plan API computed, so dashboard/roadmap never
    // recompute it differently (non-critical: hidden when anything fails)
    let plan_note: string | null = null;
    try {
      const [userRes, resRes, doneRes] = await Promise.all([
        sb.from("users").select("weekly_hours, target_role").eq("id", userId).single(),
        sb.from("resources").select("id, title, url, type, base_hours, role_tags, skill_tag"),
        sb.from("tasks")
          .select("resource_id, effective_hours")
          .eq("user_id", userId)
          .eq("status", "done"),
      ]);
      const user = userRes.data as { weekly_hours?: number; target_role?: string } | null;
      const resources: Resource[] = (resRes.data ?? []).map((r: Record<string, unknown>) => ({
        id: r.id as string,
        title: r.title as string,
        url: r.url as string,
        type: r.type as Resource["type"],
        baseHours: Number(r.base_hours),
        roleTags: (r.role_tags as string[]) ?? [],
        skillTag: (r.skill_tag as string) ?? "",
      }));
      const doneHoursByResource = new Map<string, number>();
      for (const d of doneRes.data ?? []) {
        doneHoursByResource.set(
          d.resource_id,
          (doneHoursByResource.get(d.resource_id) ?? 0) + Number(d.effective_hours),
        );
      }
      if (user?.weekly_hours && user.target_role && tasks.length > 0) {
        plan_note = buildPlanNote({
          weeklyHours: Number(user.weekly_hours),
          targetRole: user.target_role,
          resources,
          tasks: tasks.map((t) => ({ date: t.date, effectiveHours: t.effective_hours })),
          doneHoursByResource,
        });
      }
    } catch {
      // note is non-critical
    }

    return NextResponse.json({ tasks, plan_note }, { headers: NO_STORE });
  } catch (e) {
    console.error("[api/tasks] GET failed:", e);
    return NextResponse.json(
      { error: "Could not load tasks" },
      { status: 500, headers: NO_STORE },
    );
  }
}
