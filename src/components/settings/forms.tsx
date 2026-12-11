"use client";

import { useActionState } from "react";
import { Field, FormAlert, PasswordField, SubmitButton } from "@/components/auth/fields";
import { changeEmailAction, changePasswordAction, updateProfileAction, type SettingsState } from "@/app/actions/settings";
import { useT } from "@/components/i18n/provider";

const selectClass = "h-11 w-full rounded-xl border bg-card px-3 text-[15px] outline-none focus:border-primary focus:ring-4 focus:ring-primary/15";

export function ProfileForm(p: { fullName: string; language: "en" | "ar"; voice: string | null; voices: { id: string; label: string; lang: string }[] }) {
  const [state, action] = useActionState<SettingsState, FormData>(updateProfileAction, {});
  const t = useT();
  return (
    <form action={action} className="space-y-4">
      <FormAlert message={state.message} tone={state.ok ? "success" : "error"} />
      <Field label={t("Full name")} name="fullName" defaultValue={p.fullName} required maxLength={120} autoComplete="name" error={state.fieldErrors?.fullName} />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <label htmlFor="f-lang" className="text-sm font-medium">{t("Site & explanation language")}</label>
          <select id="f-lang" name="preferredLanguage" defaultValue={p.language} className={selectClass}>
            <option value="en">English</option>
            <option value="ar">العربية (Arabic)</option>
          </select>
        </div>
        <div className="space-y-1.5">
          <label htmlFor="f-voice" className="text-sm font-medium">{t("Narration voice")}</label>
          <select id="f-voice" name="preferredVoice" defaultValue={p.voice ?? ""} className={selectClass} disabled={!p.voices.length}>
            <option value="">{p.voices.length ? t("Automatic (matches language)") : t("Best voice on your device (no neural provider configured)")}</option>
            {p.voices.map((v) => <option key={`${v.id}-${v.lang}`} value={v.id}>{v.label} · {v.lang === "ar" ? "العربية" : "English"}</option>)}
          </select>
          {state.fieldErrors?.preferredVoice && <p className="text-xs text-destructive">{t(state.fieldErrors.preferredVoice)}</p>}
        </div>
      </div>
      <div className="sm:w-48"><SubmitButton pendingText={t("Saving…")}>{t("Save profile")}</SubmitButton></div>
    </form>
  );
}

export function EmailForm({ email }: { email: string }) {
  const [state, action] = useActionState<SettingsState, FormData>(changeEmailAction, {});
  const t = useT();
  return (
    <form action={action} className="space-y-4">
      <p className="text-sm text-muted-foreground">{t("Current email:")} <b className="text-foreground" dir="ltr">{email}</b></p>
      <FormAlert message={state.message} tone={state.ok ? "success" : "error"} />
      <Field label={t("New email")} dir="ltr" name="email" type="email" required autoComplete="email" maxLength={254} error={state.fieldErrors?.email} />
      <PasswordField label={t("Current password")} name="currentPassword" error={state.fieldErrors?.currentPassword} />
      <div className="sm:w-48"><SubmitButton pendingText={t("Sending…")}>{t("Change email")}</SubmitButton></div>
    </form>
  );
}

export function PasswordForm() {
  const [state, action] = useActionState<SettingsState, FormData>(changePasswordAction, {});
  const t = useT();
  return (
    <form action={action} className="space-y-4" key={state.ok ? "done" : "form"}>
      <FormAlert message={state.message} tone={state.ok ? "success" : "error"} />
      <PasswordField label={t("Current password")} name="currentPassword" error={state.fieldErrors?.currentPassword} />
      <PasswordField label={t("New password")} name="password" autoComplete="new-password" showRules error={state.fieldErrors?.password} />
      <PasswordField label={t("Confirm new password")} name="confirmPassword" autoComplete="new-password" error={state.fieldErrors?.confirmPassword} />
      <div className="sm:w-48"><SubmitButton pendingText={t("Updating…")}>{t("Change password")}</SubmitButton></div>
    </form>
  );
}
