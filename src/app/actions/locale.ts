"use server";

import { cookies } from "next/headers";
import { revalidatePath } from "next/cache";
import { getActiveUser } from "@/lib/auth/session";
import { LOCALE_COOKIE, isLocale } from "@/lib/i18n/core";

export async function setLocaleAction(locale: string) {
  if (!isLocale(locale)) return;
  (await cookies()).set(LOCALE_COOKIE, locale, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  const session = await getActiveUser();
  // Own row only (RLS + column grant); also drives the default explanation language.
  if (session) await session.supabase.from("profiles").update({ preferred_language: locale }).eq("id", session.user.id);
  revalidatePath("/", "layout");
}
