"use client";

import { useState } from "react";
import { useFormStatus } from "react-dom";
import { Check, Eye, EyeOff, Loader2, X } from "lucide-react";
import { PASSWORD_RULES } from "@/lib/auth/validation";
import { cn } from "@/lib/utils";
import { useT } from "@/components/i18n/provider";

const inputClass =
  "h-11 w-full rounded-xl border bg-card px-3.5 text-[15px] outline-none transition placeholder:text-muted-foreground/70 focus:border-primary focus:ring-4 focus:ring-primary/15 aria-invalid:border-destructive aria-invalid:ring-destructive/10";

export function Field({
  label,
  name,
  error,
  hint,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string; name: string; error?: string; hint?: React.ReactNode }) {
  const id = `f-${name}`;
  const t = useT();
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {hint}
      </div>
      <input id={id} name={name} aria-invalid={!!error || undefined} aria-describedby={error ? `${id}-err` : undefined} className={inputClass} {...props} />
      {error && <p id={`${id}-err`} className="text-xs text-destructive">{t(error)}</p>}
    </div>
  );
}

export function PasswordField({
  label,
  name,
  error,
  showRules,
  hint,
  autoComplete = "current-password",
}: {
  label: string;
  name: string;
  error?: string;
  showRules?: boolean;
  hint?: React.ReactNode;
  autoComplete?: string;
}) {
  const [visible, setVisible] = useState(false);
  const t = useT();
  const [value, setValue] = useState("");
  const id = `f-${name}`;
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-sm font-medium">{label}</label>
        {hint}
      </div>
      <div className="relative">
        <input
          id={id}
          name={name}
          type={visible ? "text" : "password"}
          autoComplete={autoComplete}
          required
          maxLength={128}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          aria-invalid={!!error || undefined}
          dir="ltr"
          className={cn(inputClass, "pe-11")}
        />
        <button
          type="button"
          onClick={() => setVisible((v) => !v)}
          className="absolute inset-y-0 end-0 grid w-11 place-items-center text-muted-foreground hover:text-foreground"
          aria-label={visible ? t("Hide password") : t("Show password")}
        >
          {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </div>
      {error && <p className="text-xs text-destructive">{t(error)}</p>}
      {showRules && (
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1 pt-1">
          {PASSWORD_RULES.map((r) => {
            const ok = r.test(value);
            return (
              <li key={r.id} className={cn("flex items-center gap-1.5 text-xs transition", ok ? "text-success" : "text-muted-foreground")}>
                {ok ? <Check className="size-3.5" /> : <X className="size-3.5 opacity-60" />} {t(r.label)}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

export function SubmitButton({ children, pendingText }: { children: React.ReactNode; pendingText: string }) {
  const { pending } = useFormStatus();
  return (
    <button
      type="submit"
      disabled={pending}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-primary font-medium text-primary-foreground shadow-[0_8px_24px_-12px_var(--primary)] transition hover:brightness-110 disabled:opacity-70"
    >
      {pending && <Loader2 className="size-4 animate-spin" />}
      {pending ? pendingText : children}
    </button>
  );
}

export function FormAlert({ message, tone = "error" }: { message?: string; tone?: "error" | "success" | "info" }) {
  const t = useT();
  if (!message) return null;
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={cn(
        "rounded-xl border px-3.5 py-3 text-sm",
        tone === "error" && "border-destructive/30 bg-destructive/8 text-destructive",
        tone === "success" && "border-success/30 bg-success/10 text-success",
        tone === "info" && "border-primary/30 bg-accent text-accent-foreground",
      )}
    >
      {t(message)}
    </div>
  );
}
