"use server";

import { revalidatePath } from "next/cache";
import { cookies } from "next/headers";
import { LOCALE_COOKIE } from "@/lib/i18n/core";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getActiveUser } from "@/lib/auth/session";
import { emailSchema, fullNameSchema, passwordSchema } from "@/lib/auth/validation";
import { hashKey, rateLimit, recordHit } from "@/lib/rate-limit";
import { availableVoices } from "@/lib/tts/providers";

export type SettingsState = { ok?: boolean; message?: string; fieldErrors?: Record<string, string> };

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
const errs = (e: z.ZodError) => Object.fromEntries(e.issues.map((i) => [String(i.path[0] ?? "form"), i.message]));

export async function updateProfileAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const session = await getActiveUser();
  if (!session) return { message: "Your session has expired. Please sign in again." };
  const voices = availableVoices().map((v) => v.id);
  const parsed = z
    .object({
      fullName: fullNameSchema,
      preferredLanguage: z.enum(["en", "ar"]),
      preferredVoice: z.string().max(80).refine((v) => v === "" || voices.includes(v), "Unknown voice"),
    })
    .safeParse({ fullName: form.get("fullName"), preferredLanguage: form.get("preferredLanguage"), preferredVoice: form.get("preferredVoice") ?? "" });
  if (!parsed.success) return { fieldErrors: errs(parsed.error) };
  // Column-level grants only allow these three columns; RLS restricts to own row.
  const { error } = await session.supabase
    .from("profiles")
    .update({ full_name: parsed.data.fullName, preferred_language: parsed.data.preferredLanguage, preferred_voice: parsed.data.preferredVoice || null })
    .eq("id", session.user.id);
  if (error) return { message: "Couldn't save your profile. Please try again." };
  (await cookies()).set(LOCALE_COOKIE, parsed.data.preferredLanguage, { path: "/", maxAge: 60 * 60 * 24 * 365, sameSite: "lax", httpOnly: true, secure: process.env.NODE_ENV === "production" });
  revalidatePath("/", "layout");
  return { ok: true, message: "Profile saved." };
}

/** Re-verifies the current password on the user's own session (also counts as a recent sign-in). */
async function verifyCurrentPassword(session: NonNullable<Awaited<ReturnType<typeof getActiveUser>>>, password: string) {
  const key = hashKey("reauth", session.user.id);
  const limit = await rateLimit(key, { max: 5, windowSeconds: 900, record: false });
  if (!limit.allowed) return "Too many attempts. Please wait 15 minutes and try again.";
  const { error } = await session.supabase.auth.signInWithPassword({ email: session.user.email!, password });
  if (error) {
    await recordHit(key);
    return "Your current password is incorrect.";
  }
  return null;
}

export async function changeEmailAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const session = await getActiveUser();
  if (!session) return { message: "Your session has expired. Please sign in again." };
  const parsed = z.object({ email: emailSchema, currentPassword: z.string().min(1, "Enter your current password").max(128) }).safeParse({ email: form.get("email"), currentPassword: form.get("currentPassword") });
  if (!parsed.success) return { fieldErrors: errs(parsed.error) };
  if (parsed.data.email === session.user.email) return { fieldErrors: { email: "That's already your email address." } };
  const bad = await verifyCurrentPassword(session, parsed.data.currentPassword);
  if (bad) return { fieldErrors: { currentPassword: bad } };
  const { error } = await session.supabase.auth.updateUser({ email: parsed.data.email }, { emailRedirectTo: `${siteUrl()}/auth/confirm?next=/settings` });
  if (error && error.status === 429) return { message: "Too many requests. Please wait a moment and try again." };
  // Generic response either way: never reveal whether the new address is already registered.
  return { ok: true, message: "If that address can be used, we've sent confirmation links to both your current and new address. The change takes effect after both are confirmed." };
}

export async function changePasswordAction(_: SettingsState, form: FormData): Promise<SettingsState> {
  const session = await getActiveUser();
  if (!session) return { message: "Your session has expired. Please sign in again." };
  const parsed = z
    .object({ currentPassword: z.string().min(1, "Enter your current password").max(128), password: passwordSchema, confirmPassword: z.string() })
    .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] })
    .refine((d) => d.password !== d.currentPassword, { message: "Choose a password different from your current one", path: ["password"] })
    .safeParse({ currentPassword: form.get("currentPassword"), password: form.get("password"), confirmPassword: form.get("confirmPassword") });
  if (!parsed.success) return { fieldErrors: errs(parsed.error) };
  const bad = await verifyCurrentPassword(session, parsed.data.currentPassword);
  if (bad) return { fieldErrors: { currentPassword: bad } };
  const { error } = await session.supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "weak_password") return { fieldErrors: { password: "This password is too weak or has appeared in a data breach." } };
    return { message: "Couldn't change your password. Please try again." };
  }
  await session.supabase.auth.signOut({ scope: "others" });
  return { ok: true, message: "Password changed. You've been signed out on all other devices." };
}

export async function signOutEverywhereAction() {
  const session = await getActiveUser();
  if (session) await session.supabase.auth.signOut({ scope: "global" });
  redirect("/login?reason=signed-out-all");
}
