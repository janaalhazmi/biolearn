import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 40 40" className={cn("size-8", className)} aria-hidden>
      <defs>
        <linearGradient id="bl-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--primary)" />
          <stop offset="1" stopColor="var(--chart-2)" />
        </linearGradient>
      </defs>
      <rect width="40" height="40" rx="12" fill="url(#bl-g)" />
      {/* stylised DNA helix */}
      <path d="M13 9c0 7 14 8 14 15s-14 8-14 15" stroke="white" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.95" />
      <path d="M27 9c0 7-14 8-14 15s14 8 14 15" stroke="white" strokeWidth="2.4" fill="none" strokeLinecap="round" opacity="0.55" />
      <path d="M15.5 14h9M15.5 34h9M17 24h6" stroke="white" strokeWidth="2" strokeLinecap="round" opacity="0.8" />
    </svg>
  );
}

export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <LogoMark />
      <span className="font-display text-xl font-semibold tracking-tight">
        Bio<span className="text-primary">Learn</span>
      </span>
    </span>
  );
}
