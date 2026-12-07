import { NextResponse } from "next/server";
import { getSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const response: Record<string, unknown> = {
    ok: true,
  };

  try {
    const { error } = await getSupabase()
      .from("resources")
      .select("id", { count: "exact", head: true });
    if (error) throw error;
    response.db = "connected";
  } catch (e) {
    console.error("[health] db check failed:", String(e).slice(0, 200));
    response.db = "error";
  }

  return NextResponse.json(response, {
    headers: { "Cache-Control": "no-store" },
  });
}
