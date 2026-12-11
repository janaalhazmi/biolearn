"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { LogOut } from "lucide-react";
import { ADMIN_NAV, NAV } from "@/lib/nav";
import { Logo } from "@/components/brand/logo";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/provider";
import { LanguageToggle } from "@/components/i18n/language-toggle";

export function Sidebar({ isAdmin, name, email }: { isAdmin: boolean; name: string; email: string }) {
  const pathname = usePathname();
  const t = useT();
  const items = isAdmin ? [...NAV, ADMIN_NAV] : NAV;
  return (
    <aside className="sticky top-0 hidden h-screen w-64 shrink-0 flex-col border-e bg-card/60 backdrop-blur lg:flex">
      <div className="px-6 py-6"><Link href="/dashboard"><Logo /></Link></div>
      <nav className="flex-1 space-y-1 px-3" aria-label="Main">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`) || (href === "/courses" && pathname.startsWith("/lectures"));
          return (
            <Link
              key={href}
              href={href}
              aria-current={active ? "page" : undefined}
              className={cn(
                "group flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition",
                active ? "bg-accent text-accent-foreground" : "text-muted-foreground hover:bg-muted hover:text-foreground",
              )}
            >
              <Icon className={cn("size-[18px]", active ? "text-primary" : "opacity-70 group-hover:opacity-100")} />
              {t(label)}
            </Link>
          );
        })}
      </nav>
      <div className="px-3 pb-1"><LanguageToggle className="w-full justify-center" /></div>
      <div className="m-3 rounded-2xl border bg-background/60 p-3">
        <div className="flex items-center gap-3">
          <span className="grid size-9 place-items-center rounded-full bg-gradient-to-br from-primary to-[var(--chart-2)] text-sm font-semibold text-white">
            {name.trim().charAt(0).toUpperCase() || "S"}
          </span>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-medium">{name || t("Student")}</p>
            <p className="truncate text-xs text-muted-foreground">{email}</p>
          </div>
          <form action="/auth/signout" method="post">
            <button className="grid size-8 place-items-center rounded-lg text-muted-foreground hover:bg-muted hover:text-foreground" aria-label={t("Sign out")} title={t("Sign out")}>
              <LogOut className="size-4" />
            </button>
          </form>
        </div>
      </div>
    </aside>
  );
}

export function MobileNav({ isAdmin }: { isAdmin: boolean }) {
  const pathname = usePathname();
  const t = useT();
  const items = (isAdmin ? [...NAV, ADMIN_NAV] : NAV).filter((i) => i.href !== "/settings");
  return (
    <nav className="fixed inset-x-0 bottom-0 z-40 border-t bg-card/90 backdrop-blur lg:hidden" aria-label="Main">
      <div className="mx-auto flex max-w-xl justify-around px-2 pb-[env(safe-area-inset-bottom)]">
        {items.map(({ href, label, icon: Icon }) => {
          const active = pathname === href || pathname.startsWith(`${href}/`) || (href === "/courses" && pathname.startsWith("/lectures"));
          return (
            <Link key={href} href={href} className={cn("flex flex-1 flex-col items-center gap-1 py-2.5 text-[10px] font-medium", active ? "text-primary" : "text-muted-foreground")}>
              <Icon className="size-5" />
              <span className="truncate">{t(label === "Study Assistant" ? "Assistant" : label)}</span>
            </Link>
          );
        })}
      </div>
    </nav>
  );
}
