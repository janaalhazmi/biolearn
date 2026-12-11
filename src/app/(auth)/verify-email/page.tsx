import Link from "next/link";
import { MailCheck } from "lucide-react";
import { ResendVerificationForm } from "@/components/auth/simple-forms";
import { emailSchema } from "@/lib/auth/validation";
import { getT } from "@/lib/i18n/server";
import { titled } from "@/lib/i18n/metadata";

export const generateMetadata = titled("Verify your email");

export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ email?: string }> }) {
  const { email } = await searchParams;
  const { t } = await getT();
  const parsed = emailSchema.safeParse(email);
  const safeEmail = parsed.success ? parsed.data : undefined;
  return (
    <div className="text-center">
      <span className="mx-auto grid size-14 place-items-center rounded-2xl bg-accent text-primary"><MailCheck className="size-7" /></span>
      <h1 className="font-display mt-6 text-3xl font-semibold">{t("Check your inbox")}</h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {t("If this email isn't already registered, we've sent a verification link to")}{" "}
        <span className="font-medium text-foreground" dir="ltr">{safeEmail ?? t("your email")}</span>. {t("Your account activates once you confirm it.")}
      </p>
      <div className="mt-8 text-start"><ResendVerificationForm email={safeEmail} /></div>
      <p className="mt-8 text-sm"><Link href="/login" className="font-medium text-primary hover:underline">{t("Back to sign in")}</Link></p>
    </div>
  );
}
