import { NextRequest, NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";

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

  let body: { userId?: unknown; status?: unknown };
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

  if (body.status !== "todo" && body.status !== "done") {
    return NextResponse.json(
      { error: "status must be 'todo' or 'done'" },
      { status: 400, headers: NO_STORE },
    );
  }

  try {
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
