import { LogOut, ShieldCheck } from "lucide-react";
import { requireUser } from "@/lib/auth/session";
import { availableVoices } from "@/lib/tts/providers";
import { PageHeader } from "@/components/shell/topbar";
import { Chip, Panel, btn } from "@/components/ui-kit";
import { EmailForm, PasswordForm, ProfileForm } from "@/components/settings/forms";
import { signOutEverywhereAction } from "@/app/actions/settings";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Settings");

export default async function SettingsPage() {
  const { user, profile } = await requireUser();
  const { t, dateLocale } = await getT();
  return (
    <>
      <PageHeader eyebrow={t("Account")} title={t("Settings")} description={t("Manage your profile, study preferences and account security.")} />
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[1fr_340px]">
        <div className="space-y-5">
          <Panel title={t("Profile & preferences")}>
            <ProfileForm fullName={profile.full_name} language={profile.preferred_language} voice={profile.preferred_voice} voices={availableVoices().map(({ id, label, lang }) => ({ id, label, lang }))} />
          </Panel>
          <Panel title={t("Email address")} description={t("For security, both your current and new address must confirm the change.")}>
            <EmailForm email={user.email ?? ""} />
          </Panel>
          <Panel title={t("Password")} description={t("Changing your password signs you out on every other device.")}>
            <PasswordForm />
          </Panel>
        </div>
        <div className="space-y-5">
          <Panel title={<span className="flex items-center gap-2"><ShieldCheck className="size-4 text-primary" />{t("Account")}</span>}>
            <dl className="space-y-3 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("Role")}</dt><dd><Chip tone={profile.role === "admin" ? "primary" : "neutral"}>{profile.role === "admin" ? t("Administrator") : t("Student")}</Chip></dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("Email verified")}</dt><dd>{user.email_confirmed_at ? <Chip tone="success">{t("Verified")}</Chip> : <Chip tone="warning">{t("Pending")}</Chip>}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("Member since")}</dt><dd>{new Date(profile.created_at).toLocaleDateString(dateLocale, { dateStyle: "medium" })}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">{t("Last sign-in")}</dt><dd>{user.last_sign_in_at ? new Date(user.last_sign_in_at).toLocaleString(dateLocale, { dateStyle: "medium", timeStyle: "short" }) : "—"}</dd></div>
            </dl>
          </Panel>
          <Panel title={t("Sessions")} description={t("Signed in somewhere you don't recognise? End every session, including this one.")}>
            <form action={signOutEverywhereAction}>
              <button className={btn("danger")}><LogOut className="size-4" />{t("Sign out of all devices")}</button>
            </form>
          </Panel>
        </div>
      </div>
    </>
  );
}
