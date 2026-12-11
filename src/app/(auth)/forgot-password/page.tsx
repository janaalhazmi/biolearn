import Link from "next/link";
import { ForgotPasswordForm } from "@/components/auth/simple-forms";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Reset password");

export default async function ForgotPasswordPage() {
  const { t } = await getT();
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">{t("Forgot your password?")}</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">{t("Enter your email and we'll send a secure reset link that expires after one hour.")}</p>
      <ForgotPasswordForm />
      <p className="mt-8 text-center text-sm"><Link href="/login" className="font-medium text-primary hover:underline">{t("Back to sign in")}</Link></p>
    </>
  );
}
