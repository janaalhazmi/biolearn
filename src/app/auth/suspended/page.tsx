import { ShieldAlert } from "lucide-react";
import { getT } from "@/lib/i18n/server";

export default async function SuspendedPage() {
  const { t } = await getT();
  return (
    <div className="grid min-h-screen place-items-center p-6">
      <div className="surface max-w-md p-8 text-center">
        <ShieldAlert className="mx-auto size-10 text-destructive" />
        <h1 className="font-display mt-4 text-2xl font-semibold">{t("Account suspended")}</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          {t("Your BioLearn account has been suspended by an administrator. If you believe this is a mistake, contact your course administrator.")}
        </p>
        <form action="/auth/signout" method="post" className="mt-6">
          <button className="rounded-xl border px-4 py-2 text-sm font-medium hover:bg-muted">{t("Sign out")}</button>
        </form>
      </div>
    </div>
  );
}
