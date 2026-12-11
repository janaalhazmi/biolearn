"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { emailSchema, passwordSchema, safeNextPath, signInSchema, signUpSchema } from "@/lib/auth/validation";
import { clearHits, getClientIp, hashKey, rateLimit, recordHit } from "@/lib/rate-limit";
import { LAST_SEEN_COOKIE, SESSION_ONLY_COOKIE, secureCookieDefaults } from "@/lib/supabase/cookie-policy";

export type FormState = {
  ok?: boolean;
  message?: string;
  fieldErrors?: Record<string, string>;
  email?: string;
};

const siteUrl = () => process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

function fieldErrors(error: z.ZodError) {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = String(issue.path[0] ?? "form");
    out[key] ??= issue.message;
  }
  return out;
}

const GENERIC_LOGIN_ERROR = "Incorrect email or password.";
const LOCKOUT = "Too many sign-in attempts. Please wait 15 minutes and try again, or reset your password.";

export async function signUpAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signUpSchema.safeParse({
    fullName: formData.get("fullName"),
    email: formData.get("email"),
    password: formData.get("password"),
    confirmPassword: formData.get("confirmPassword"),
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const ip = await getClientIp();
  const limit = await rateLimit(hashKey("signup", ip), { max: 5, windowSeconds: 3600 });
  if (!limit.allowed) return { message: "Too many sign-up attempts from this network. Please try again later." };

  const supabase = await createClient();
  const { error } = await supabase.auth.signUp({
    email: parsed.data.email,
    password: parsed.data.password,
    options: {
      data: { full_name: parsed.data.fullName },
      emailRedirectTo: `${siteUrl()}/auth/confirm?next=/dashboard`,
    },
  });

  if (error) {
    if (error.code === "weak_password") {
      return { fieldErrors: { password: "This password is too weak or has appeared in a data breach. Choose another." } };
    }
    if (error.status === 429) return { message: "Too many requests. Please wait a moment and try again." };
    // Do not leak whether the email exists; Supabase already prevents duplicates.
    if (error.code !== "user_already_exists") {
      console.error("signup failed", error.code);
      return { message: "We couldn't create your account right now. Please try again." };
    }
  }
  redirect(`/verify-email?email=${encodeURIComponent(parsed.data.email)}`);
}

export async function signInAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = signInSchema.safeParse({
    email: formData.get("email"),
    password: formData.get("password"),
    remember: formData.get("remember") === "on",
  });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };
  const { email, password, remember } = parsed.data;

  const ip = await getClientIp();
  const accountKey = hashKey("login-fail", email, ip);
  const ipKey = hashKey("login-ip", ip);
  const [acct, net] = await Promise.all([
    rateLimit(accountKey, { max: 5, windowSeconds: 900, record: false }),
    rateLimit(ipKey, { max: 30, windowSeconds: 900, record: false }),
  ]);
  if (!acct.allowed || !net.allowed) return { message: LOCKOUT, email };

  const cookieStore = await cookies();
  if (remember) cookieStore.delete(SESSION_ONLY_COOKIE);
  else cookieStore.set(SESSION_ONLY_COOKIE, "1", secureCookieDefaults);

  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email, password });

  if (error) {
    await Promise.all([recordHit(accountKey), recordHit(ipKey)]);
    if (error.code === "email_not_confirmed") {
      return {
        message: "Please verify your email address first. Check your inbox for the confirmation link.",
        email,
        ok: false,
      };
    }
    if (error.status === 429) return { message: LOCKOUT, email };
    return { message: GENERIC_LOGIN_ERROR, email };
  }

  await clearHits(accountKey);
  cookieStore.set(LAST_SEEN_COOKIE, String(Date.now()), secureCookieDefaults);
  redirect(safeNextPath(formData.get("next")?.toString()));
}

export async function resendVerificationAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { message: "Enter a valid email address." };
  const ip = await getClientIp();
  const limit = await rateLimit(hashKey("resend", parsed.data, ip), { max: 3, windowSeconds: 3600 });
  if (limit.allowed) {
    const supabase = await createClient();
    await supabase.auth.resend({
      type: "signup",
      email: parsed.data,
      options: { emailRedirectTo: `${siteUrl()}/auth/confirm?next=/dashboard` },
    });
  }
  return { ok: true, message: "If an unverified account exists for this email, a new verification link is on its way." };
}

export async function forgotPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = emailSchema.safeParse(formData.get("email"));
  if (!parsed.success) return { fieldErrors: { email: "Enter a valid email address." } };
  const ip = await getClientIp();
  const limit = await rateLimit(hashKey("recover", parsed.data, ip), { max: 3, windowSeconds: 3600 });
  if (limit.allowed) {
    const supabase = await createClient();
    await supabase.auth.resetPasswordForEmail(parsed.data, {
      redirectTo: `${siteUrl()}/auth/confirm?next=/reset-password`,
    });
  }
  // Same response whether or not the account exists.
  return { ok: true, message: "If an account exists for that email, we've sent a password reset link. It expires in 1 hour." };
}

export async function resetPasswordAction(_: FormState, formData: FormData): Promise<FormState> {
  const parsed = z
    .object({ password: passwordSchema, confirmPassword: z.string() })
    .refine((d) => d.password === d.confirmPassword, { message: "Passwords do not match", path: ["confirmPassword"] })
    .safeParse({ password: formData.get("password"), confirmPassword: formData.get("confirmPassword") });
  if (!parsed.success) return { fieldErrors: fieldErrors(parsed.error) };

  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return { message: "Your reset link has expired. Please request a new one." };

  const { error } = await supabase.auth.updateUser({ password: parsed.data.password });
  if (error) {
    if (error.code === "same_password") return { fieldErrors: { password: "Choose a password you haven't used before." } };
    if (error.code === "weak_password") return { fieldErrors: { password: "This password is too weak. Choose another." } };
    return { message: "We couldn't update your password. Please request a new reset link." };
  }
  // Invalidate every other session after a password reset.
  await supabase.auth.signOut({ scope: "others" });
  redirect("/dashboard?password=updated");
}
