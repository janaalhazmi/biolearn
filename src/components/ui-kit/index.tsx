import Link from "next/link";
import { cn } from "@/lib/utils";

export function Panel({ className, children, title, action, description }: { className?: string; children: React.ReactNode; title?: React.ReactNode; action?: React.ReactNode; description?: React.ReactNode }) {
  return (
    <section className={cn("surface p-5 md:p-6", className)}>
      {(title || action) && (
        <div className="mb-5 flex items-start justify-between gap-4">
          <div>
            {title && <h2 className="font-semibold tracking-tight">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
          </div>
          {action}
        </div>
      )}
      {children}
    </section>
  );
}

export function StatTile({ label, value, sub, icon: Icon, accent = "var(--primary)" }: { label: string; value: React.ReactNode; sub?: React.ReactNode; icon: React.ComponentType<{ className?: string }>; accent?: string }) {
  return (
    <div className="surface relative overflow-hidden p-5">
      <div className="absolute -end-6 -top-6 size-24 rounded-full opacity-10" style={{ background: accent }} />
      <div className="flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="size-4" />
        {label}
      </div>
      <div className="font-display mt-3 text-3xl font-semibold tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-muted-foreground">{sub}</div>}
    </div>
  );
}

export function LinkButton({ href, children, variant = "primary", className }: { href: string; children: React.ReactNode; variant?: "primary" | "outline" | "ghost"; className?: string }) {
  return (
    <Link href={href} className={cn(btn(variant), className)}>{children}</Link>
  );
}

export function btn(variant: "primary" | "outline" | "ghost" | "danger" = "primary", size: "md" | "sm" | "lg" = "md") {
  return cn(
    "inline-flex items-center justify-center gap-2 rounded-xl font-medium transition disabled:pointer-events-none disabled:opacity-50 focus-visible:outline-none focus-visible:ring-4 focus-visible:ring-ring/30",
    size === "sm" && "h-8 px-3 text-xs",
    size === "md" && "h-10 px-4 text-sm",
    size === "lg" && "h-12 px-6 text-[15px]",
    variant === "primary" && "bg-primary text-primary-foreground shadow-[0_8px_20px_-10px_var(--primary)] hover:brightness-110",
    variant === "outline" && "border bg-card hover:border-primary/40 hover:bg-accent/60",
    variant === "ghost" && "text-muted-foreground hover:bg-muted hover:text-foreground",
    variant === "danger" && "bg-destructive text-white hover:brightness-110",
  );
}

export function Chip({ children, className, tone = "neutral" }: { children: React.ReactNode; className?: string; tone?: "neutral" | "primary" | "success" | "warning" | "danger" }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-medium",
        tone === "neutral" && "bg-muted text-muted-foreground",
        tone === "primary" && "bg-accent text-accent-foreground",
        tone === "success" && "bg-success/12 text-success",
        tone === "warning" && "bg-warning/12 text-warning",
        tone === "danger" && "bg-destructive/12 text-destructive",
        className,
      )}
    >
      {children}
    </span>
  );
}

export const STATUS_META = {
  "not-started": { label: "Not started", tone: "neutral" },
  "needs-work": { label: "Needs work", tone: "danger" },
  developing: { label: "Developing", tone: "warning" },
  ready: { label: "Ready", tone: "primary" },
  mastered: { label: "Mastered", tone: "success" },
} as const;

export function EmptyState({ icon: Icon, title, text, action }: { icon: React.ComponentType<{ className?: string }>; title: string; text: string; action?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center rounded-2xl border border-dashed px-6 py-12 text-center">
      <span className="grid size-12 place-items-center rounded-2xl bg-accent text-primary"><Icon className="size-6" /></span>
      <p className="mt-4 font-medium">{title}</p>
      <p className="mt-1 max-w-sm text-sm text-muted-foreground">{text}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}
