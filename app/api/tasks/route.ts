import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { todayInKl } from "@/lib/timezone";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function GET(req: NextRequest) {
  const userId = req.nextUrl.searchParams.get("userId");
  if (!userId || !/^[0-9a-f-]{36}$/i.test(userId)) {
    return NextResponse.json(
      { error: "Missing or invalid userId" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    const today = todayInKl().toString();
    const { data, error } = await getSupabase()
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

    return NextResponse.json({ tasks }, { headers: NO_STORE });
  } catch (e) {
    console.error("[api/tasks] GET failed:", e);
    return NextResponse.json(
      { error: "Could not load tasks" },
      { status: 500, headers: NO_STORE },
    );
  }
}
