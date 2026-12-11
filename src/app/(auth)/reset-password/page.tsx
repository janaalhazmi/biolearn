import Link from "next/link";
import { ResetPasswordForm } from "@/components/auth/simple-forms";
import { createClient } from "@/lib/supabase/server";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Choose a new password");

export default async function ResetPasswordPage() {
  const supabase = await createClient();
  const { t } = await getT();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return (
      <div className="text-center">
        <h1 className="font-display text-3xl font-semibold">{t("Link expired")}</h1>
        <p className="mt-3 text-sm text-muted-foreground">{t("Password reset links expire after one hour and can only be used once.")}</p>
        <Link href="/forgot-password" className="mt-6 inline-block font-medium text-primary hover:underline">{t("Request a new link")}</Link>
      </div>
    );
  }
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">{t("Choose a new password")}</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">{t("You'll be signed out of every other device.")}</p>
      <ResetPasswordForm />
    </>
  );
}
