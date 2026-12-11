"use client";

import { useTransition } from "react";
import { Languages, Loader2 } from "lucide-react";
import { setLocaleAction } from "@/app/actions/locale";
import { useLocale } from "./provider";
import { cn } from "@/lib/utils";

export function LanguageToggle({ className }: { className?: string }) {
  const locale = useLocale();
  const [pending, start] = useTransition();
  const next = locale === "ar" ? "en" : "ar";
  return (
    <button
      type="button"
      onClick={() => start(() => setLocaleAction(next))}
      disabled={pending}
      lang={next}
      aria-label={next === "ar" ? "التبديل إلى العربية" : "Switch to English"}
      className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl border bg-card px-3 text-sm font-medium text-muted-foreground transition hover:text-foreground", className)}
    >
      {pending ? <Loader2 className="size-4 animate-spin" /> : <Languages className="size-4" />}
      {next === "ar" ? "العربية" : "English"}
    </button>
  );
}
