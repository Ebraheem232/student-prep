import { NextResponse } from "next/server";
import { aiModelName, chat, AiConfigError, AiRequestError } from "@/lib/ai";
import { getSupabase } from "@/lib/db";

export const dynamic = "force-dynamic";
export const revalidate = 0;

export async function GET() {
  const response: Record<string, unknown> = {
    ok: true,
    ai_model: aiModelName,
  };

  try {
    const reply = await chat([
      { role: "system", content: "You are a terse test endpoint. Reply with valid JSON only." },
      { role: "user", content: 'Reply with exactly this JSON: {"status":"ok","echo":"health-check"}' },
    ]);
    response.ai_call = "success";
    response.ai_raw_response = reply;
  } catch (e) {
    if (e instanceof AiConfigError) {
      response.ai_call = "config-error";
      response.error = e.message;
    } else if (e instanceof AiRequestError) {
      response.ai_call = "request-error";
      response.error = e.message;
    } else {
      response.ai_call = "error";
      response.error = String(e);
    }
  }

  try {
    const { count, error } = await getSupabase()
      .from("resources")
      .select("*", { count: "exact", head: true });
    if (error) throw error;
    response.db = "connected";
    response.resources_count = count;
  } catch (e) {
    console.error("[health] Supabase resources query failed:", e);
    response.db = "error";
    if (e && typeof e === "object" && "message" in e) {
      const err = e as { code?: string; message?: string; details?: string; hint?: string };
      response.db_error = {
        code: err.code ?? null,
        message: err.message ?? null,
        details: err.details ?? null,
        hint: err.hint ?? null,
      };
    } else {
      response.db_error = e instanceof Error ? e.message : String(e);
    }
  }

  return NextResponse.json(response, {
    headers: { "Cache-Control": "no-store" },
  });
}
