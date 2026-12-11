import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import {
  IDLE_LIMIT_MS,
  LAST_SEEN_COOKIE,
  SESSION_ONLY_COOKIE,
  secureCookieDefaults,
  stripPersistence,
} from "@/lib/supabase/cookie-policy";

const PUBLIC_PREFIXES = ["/login", "/signup", "/forgot-password", "/verify-email", "/auth/", "/reset-password"];
const AUTH_PAGES = ["/login", "/signup", "/forgot-password", "/verify-email"];

export async function proxy(request: NextRequest) {
  const sessionOnly = request.cookies.get(SESSION_ONLY_COOKIE)?.value === "1";
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, sessionOnly ? stripPersistence(options) : options),
          );
        },
      },
    },
  );

  // getUser() validates the JWT with Supabase Auth (never trust the cookie alone).
  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = pathname === "/" || PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));

  if (user) {
    // Automatic session expiry after inactivity.
    const lastSeen = Number(request.cookies.get(LAST_SEEN_COOKIE)?.value ?? 0);
    const limit = sessionOnly ? IDLE_LIMIT_MS.sessionOnly : IDLE_LIMIT_MS.remembered;
    if (lastSeen && Date.now() - lastSeen > limit) {
      await supabase.auth.signOut({ scope: "local" });
      const url = new URL("/login", request.url);
      url.searchParams.set("reason", "expired");
      const redirect = NextResponse.redirect(url);
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      redirect.cookies.delete(LAST_SEEN_COOKIE);
      return redirect;
    }
    response.cookies.set(LAST_SEEN_COOKIE, String(Date.now()), {
      ...secureCookieDefaults,
      ...(sessionOnly ? {} : { maxAge: IDLE_LIMIT_MS.remembered / 1000 }),
    });

    if (AUTH_PAGES.some((p) => pathname.startsWith(p))) {
      const redirect = NextResponse.redirect(new URL("/dashboard", request.url));
      response.cookies.getAll().forEach((c) => redirect.cookies.set(c));
      return redirect;
    }
    return response;
  }

  if (!isPublic) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const url = new URL("/login", request.url);
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|icon.svg|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
