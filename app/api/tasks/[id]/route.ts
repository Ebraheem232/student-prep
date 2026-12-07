import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";
import { nowInKl } from "@/lib/timezone";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

export async function PATCH(
  req: NextRequest,
  { params }: { params: { id: string } },
) {
  const taskId = params.id;
  if (!taskId || !/^[0-9a-f-]{36}$/i.test(taskId)) {
    return NextResponse.json(
      { error: "Invalid task id" },
      { status: 400, headers: NO_STORE },
    );
  }

  let body: { status?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body" },
      { status: 400, headers: NO_STORE },
    );
  }

  const session = await getSessionUser(req);
  if (!session) return unauthorized();
  const userId = session.id;

  if (body.status !== "todo" && body.status !== "done") {
    return NextResponse.json(
      { error: "status must be 'todo' or 'done'" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
    // M2: fetch the task first to check its start time (Malaysia)
    const { data: existing, error: fetchErr } = await getSupabase()
      .from("tasks")
      .select("id, scheduled_date, start_time, status")
      .eq("id", taskId)
      .eq("user_id", userId)
      .single();
    if (fetchErr || !existing) {
      return NextResponse.json(
        { error: "Task not found for this user" },
        { status: 404, headers: NO_STORE },
      );
    }

    // M2: reject "done" for tasks that haven't started yet (> 15 min from
    // now, Malaysia time). Undoing to "todo" is always allowed.
    if (body.status === "done") {
      const nowDt = nowInKl();
      const todayStr = nowDt.toPlainDate().toString();
      const nowMin = nowDt.hour * 60 + nowDt.minute;
      const startHHMM = String(existing.start_time).slice(0, 5);
      const [sh, sm] = startHHMM.split(":").map(Number);
      const startMin = sh * 60 + sm;
      const startsMoreThan15MinAhead =
        String(existing.scheduled_date) > todayStr ||
        (String(existing.scheduled_date) === todayStr &&
          startMin - nowMin > 15);
      if (startsMoreThan15MinAhead) {
        return NextResponse.json(
          { error: "This task hasn't started yet" },
          { status: 400, headers: NO_STORE },
        );
      }
    }

    // update only when the task belongs to this user
    const { data, error } = await getSupabase()
      .from("tasks")
      .update({ status: body.status })
      .eq("id", taskId)
      .eq("user_id", userId)
      .select("id, status")
      .single();

    if (error || !data) {
      return NextResponse.json(
        { error: "Task not found for this user" },
        { status: 404, headers: NO_STORE },
      );
    }

    return NextResponse.json(
      { id: data.id, status: data.status },
      { headers: NO_STORE },
    );
  } catch (e) {
    console.error("[api/tasks/:id] PATCH failed:", e);
    return NextResponse.json(
      { error: "Could not update task" },
      { status: 500, headers: NO_STORE },
    );
  }
}
