"use client";

import { useEffect } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";
import { useT } from "@/components/i18n/provider";

export default function AppError({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  const t = useT();
  useEffect(() => { console.error(error); }, [error]);
  return (
    <div className="surface mx-auto mt-10 max-w-lg p-8 text-center">
      <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-destructive/10 text-destructive"><AlertTriangle className="size-6" /></div>
      <h1 className="mt-4 text-lg font-semibold">{t("Something went wrong")}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("This page hit an unexpected error. Your progress is saved. Try again, and if it keeps happening, reload the page.")}</p>
      {error.digest && <p className="mt-2 font-mono text-xs text-muted-foreground" dir="ltr">Ref: {error.digest}</p>}
      <button onClick={reset} className="mt-6 inline-flex h-10 items-center gap-2 rounded-xl bg-primary px-5 text-sm font-medium text-primary-foreground"><RotateCcw className="size-4" />{t("Try again")}</button>
    </div>
  );
}
