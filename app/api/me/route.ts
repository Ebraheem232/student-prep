import { NextRequest, NextResponse } from "next/server";
import { getSessionUser, unauthorized } from "@/lib/sessionUser";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE = { "Cache-Control": "no-store" };

/** Who am I? Used by page guards; 401 when not logged in. */
export async function GET(req: NextRequest) {
  const user = await getSessionUser(req);
  if (!user) return unauthorized();
  return NextResponse.json(
    { userId: user.id, name: user.name, email: user.email },
    { headers: NO_STORE },
  );
}
