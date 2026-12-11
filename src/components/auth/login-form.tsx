"use client";

import Link from "next/link";
import { useActionState } from "react";
import { signInAction, type FormState } from "@/app/(auth)/actions";
import { Field, FormAlert, PasswordField, SubmitButton } from "./fields";
import { useT } from "@/components/i18n/provider";

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [state, action] = useActionState<FormState, FormData>(signInAction, {});
  const t = useT();
  return (
    <form action={action} className="space-y-5" noValidate>
      {notice && !state.message && <FormAlert tone="info" message={notice} />}
      <FormAlert message={state.message} />
      <input type="hidden" name="next" value={next ?? ""} />
      <Field label={t("Email address")} name="email" type="email" autoComplete="email" required defaultValue={state.email} error={state.fieldErrors?.email} placeholder="you@example.com" />
      <PasswordField
        label={t("Password")}
        name="password"
        error={state.fieldErrors?.password}
        hint={<Link href="/forgot-password" className="text-xs font-medium text-primary hover:underline">{t("Forgot password?")}</Link>}
      />
      <label className="flex items-center gap-2.5 text-sm text-muted-foreground">
        <input type="checkbox" name="remember" defaultChecked className="size-4 rounded accent-[var(--primary)]" />
        {t("Remember me on this device")}
      </label>
      <SubmitButton pendingText={t("Signing in…")}>{t("Sign in securely")}</SubmitButton>
    </form>
  );
}
