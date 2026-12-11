import "server-only";
import { cache } from "react";
import { cookies, headers } from "next/headers";
import { getSession } from "@/lib/auth/session";
import { LOCALE_COOKIE, isLocale, makeT, intlLocale, type Locale } from "./core";

/** Cookie (explicit choice) → signed-in profile preference → browser language → English. */
export const getLocale = cache(async (): Promise<Locale> => {
  const c = (await cookies()).get(LOCALE_COOKIE)?.value;
  if (isLocale(c)) return c;
  const session = await getSession().catch(() => null);
  if (session) return session.profile.preferred_language;
  const accept = (await headers()).get("accept-language") ?? "";
  return /^\s*ar\b/i.test(accept) ? "ar" : "en";
});

export async function getT() {
  const locale = await getLocale();
  return { locale, t: makeT(locale), dateLocale: intlLocale(locale), dir: locale === "ar" ? ("rtl" as const) : ("ltr" as const) };
}
