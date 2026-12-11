"use client";

import { useActionState } from "react";
import {
  forgotPasswordAction,
  resendVerificationAction,
  resetPasswordAction,
  type FormState,
} from "@/app/(auth)/actions";
import { Field, FormAlert, PasswordField, SubmitButton } from "./fields";
import { useT } from "@/components/i18n/provider";

export function ForgotPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(forgotPasswordAction, {});
  const t = useT();
  if (state.ok) return <FormAlert tone="success" message={state.message} />;
  return (
    <form action={action} className="space-y-5" noValidate>
      <Field label={t("Email address")} name="email" type="email" autoComplete="email" required error={state.fieldErrors?.email} />
      <SubmitButton pendingText={t("Sending…")}>{t("Send reset link")}</SubmitButton>
    </form>
  );
}

export function ResendVerificationForm({ email }: { email?: string }) {
  const [state, action] = useActionState<FormState, FormData>(resendVerificationAction, {});
  const t = useT();
  return (
    <form action={action} className="space-y-3">
      <FormAlert tone={state.ok ? "success" : "error"} message={state.message} />
      <input type="hidden" name="email" value={email ?? ""} />
      {email && <SubmitButton pendingText={t("Sending…")}>{t("Resend verification email")}</SubmitButton>}
    </form>
  );
}

export function ResetPasswordForm() {
  const [state, action] = useActionState<FormState, FormData>(resetPasswordAction, {});
  const t = useT();
  const e = state.fieldErrors ?? {};
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormAlert message={state.message} />
      <PasswordField label={t("New password")} name="password" autoComplete="new-password" showRules error={e.password} />
      <PasswordField label={t("Confirm new password")} name="confirmPassword" autoComplete="new-password" error={e.confirmPassword} />
      <SubmitButton pendingText={t("Updating…")}>{t("Update password")}</SubmitButton>
    </form>
  );
}
