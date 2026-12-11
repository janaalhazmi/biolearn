import { requireUser } from "@/lib/auth/session";
import { MobileNav, Sidebar } from "@/components/shell/sidebar";
import { Topbar } from "@/components/shell/topbar";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { StudyTimer } from "@/components/common/study-timer";
import { getT } from "@/lib/i18n/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, profile } = await requireUser();
  const isAdmin = profile.role === "admin";
  const { t } = await getT();
  return (
    <div className="flex min-h-screen bg-aurora">
      <Sidebar isAdmin={isAdmin} name={profile.full_name} email={user.email ?? ""} />
      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar settingsLabel={t("Settings")} />
        <div className="absolute end-6 top-6 hidden lg:block"><ThemeToggle /></div>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-6 pb-28 md:px-8 lg:pt-10 lg:pb-12">{children}</main>
      </div>
      <MobileNav isAdmin={isAdmin} />
      <StudyTimer />
    </div>
  );
}
