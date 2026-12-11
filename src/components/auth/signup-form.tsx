"use client";

import { useActionState } from "react";
import { signUpAction, type FormState } from "@/app/(auth)/actions";
import { Field, FormAlert, PasswordField, SubmitButton } from "./fields";
import { useT } from "@/components/i18n/provider";

export function SignupForm() {
  const [state, action] = useActionState<FormState, FormData>(signUpAction, {});
  const e = state.fieldErrors ?? {};
  const t = useT();
  return (
    <form action={action} className="space-y-4" noValidate>
      <FormAlert message={state.message} />
      <Field label={t("Full name")} name="fullName" autoComplete="name" required maxLength={120} error={e.fullName} placeholder={t("Your full name")} />
      <Field label={t("Email address")} name="email" type="email" autoComplete="email" required error={e.email} placeholder={t("Any email — Gmail, Outlook, iCloud…")} dir="ltr" />
      <PasswordField label={t("Password")} name="password" autoComplete="new-password" showRules error={e.password} />
      <PasswordField label={t("Confirm password")} name="confirmPassword" autoComplete="new-password" error={e.confirmPassword} />
      <SubmitButton pendingText={t("Creating account…")}>{t("Create account")}</SubmitButton>
    </form>
  );
}
