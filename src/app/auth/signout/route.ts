import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { LAST_SEEN_COOKIE, SESSION_ONLY_COOKIE } from "@/lib/supabase/cookie-policy";

// POST only: a GET sign-out could be triggered by a malicious <img> (CSRF).
export async function POST(request: NextRequest) {
  const origin = request.headers.get("origin");
  if (origin && origin !== request.nextUrl.origin) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }
  const supabase = await createClient();
  await supabase.auth.signOut();
  const res = NextResponse.redirect(new URL("/login?reason=signedout", request.url), { status: 303 });
  res.cookies.delete(LAST_SEEN_COOKIE);
  res.cookies.delete(SESSION_ONLY_COOKIE);
  return res;
}
