import Link from "next/link";
import { SignupForm } from "@/components/auth/signup-form";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Create account");

export default async function SignupPage() {
  const { t } = await getT();
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">{t("Create your account")}</h1>
      <p className="mt-2 mb-7 text-sm text-muted-foreground">{t("Use any email address. We'll send a link to verify it.")}</p>
      <SignupForm />
      <p className="mt-7 text-center text-sm text-muted-foreground">
        {t("Already have an account?")} <Link href="/login" className="font-medium text-primary hover:underline">{t("Sign in")}</Link>
      </p>
    </>
  );
}
