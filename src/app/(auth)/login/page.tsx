import Link from "next/link";
import { LoginForm } from "@/components/auth/login-form";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Sign in");

const NOTICES: Record<string, string> = {
  expired: "Your session expired after a period of inactivity. Please sign in again.",
  signedout: "You've been signed out securely.",
  "signed-out-all": "You have been signed out on all devices.",
  link: "That link is invalid or has expired. Request a new one and try again.",
  verified: "Email verified — you can now sign in.",
};

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reason?: string }> }) {
  const { next, reason } = await searchParams;
  const { t } = await getT();
  return (
    <>
      <h1 className="font-display text-3xl font-semibold">{t("Welcome back")}</h1>
      <p className="mt-2 mb-8 text-sm text-muted-foreground">{t("Sign in to continue your study plan.")}</p>
      <LoginForm next={next} notice={reason && NOTICES[reason] ? t(NOTICES[reason]) : undefined} />
      <p className="mt-8 text-center text-sm text-muted-foreground">
        {t("New to BioLearn?")} <Link href="/signup" className="font-medium text-primary hover:underline">{t("Create an account")}</Link>
      </p>
    </>
  );
}
