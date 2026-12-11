import Link from "next/link";
import { Logo } from "@/components/brand/logo";
import { ThemeToggle } from "@/components/theme/theme-toggle";
import { AuthShowcase } from "@/components/auth/auth-showcase";
import { LanguageToggle } from "@/components/i18n/language-toggle";

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid grid-cols-1 min-h-screen lg:grid-cols-[1.05fr_1fr]">
      <AuthShowcase />
      <div className="relative flex flex-col">
        <div className="flex items-center justify-between p-6">
          <Link href="/" className="lg:invisible"><Logo /></Link>
          <div className="flex items-center gap-2"><LanguageToggle /><ThemeToggle /></div>
        </div>
        <div className="flex flex-1 items-center justify-center px-6 pb-16">
          <div className="w-full max-w-[420px] animate-fade-up">{children}</div>
        </div>
      </div>
    </div>
  );
}
