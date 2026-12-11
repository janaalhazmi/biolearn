import type { CookieOptions } from "@supabase/ssr";

/** When set to "1", auth cookies are browser-session cookies ("Remember me" off). */
export const SESSION_ONLY_COOKIE = "bl_session_only";
/** Timestamp (ms) of the last authenticated request, for idle-timeout enforcement. */
export const LAST_SEEN_COOKIE = "bl_last_seen";

/** Idle limits: shorter when the student did not tick "Remember me". */
export const IDLE_LIMIT_MS = {
  sessionOnly: 2 * 60 * 60 * 1000, // 2 hours
  remembered: 14 * 24 * 60 * 60 * 1000, // 14 days
};

export function stripPersistence(options: CookieOptions = {}): CookieOptions {
  const { maxAge: _maxAge, expires: _expires, ...rest } = options;
  void _maxAge;
  void _expires;
  return rest;
}

export const secureCookieDefaults = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
};
