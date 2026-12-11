import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { getT } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getT();
  return (
    <main className="bg-aurora grid min-h-dvh place-items-center p-6 text-center">
      <div>
        <Logo />
        <p className="mt-10 font-display text-7xl text-gradient">404</p>
        <h1 className="mt-3 text-xl font-semibold">{t("We couldn't find that page")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">{t("It may have moved, or the link may be wrong.")}</p>
        <Link href="/dashboard" className="mt-6 inline-flex h-10 items-center rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground">{t("Back to dashboard")}</Link>
      </div>
    </main>
  );
}
