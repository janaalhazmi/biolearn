"use client";

import { useT } from "@/components/i18n/provider";

import { useState } from "react";
import { EmptyChart } from "./trend";

/** Vertical single-series bars (e.g. minutes per day) with hover tooltips. */
export function ColumnBars({ data, height = 160, unit = "min", color = "var(--chart-2)" }: {
  data: { label: string; value: number; full?: string }[]; height?: number; unit?: string; color?: string;
}) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const max = Math.max(...data.map((d) => d.value), 1);
  if (!data.some((d) => d.value > 0)) return <EmptyChart height={height} text={t("Your study time will appear here as you study.")} />;
  return (
    <div className="relative">
      <div className="flex items-end gap-[2px]" style={{ height }} onPointerLeave={() => setHover(null)}>
        {data.map((d, i) => (
          <div key={i} className="group relative flex h-full flex-1 items-end" onPointerEnter={() => setHover(i)}>
            <div
              className="w-full rounded-t-[4px] transition-all"
              style={{ height: `${Math.max(d.value ? 3 : 0, (d.value / max) * 100)}%`, background: color, opacity: hover === null || hover === i ? 1 : 0.45 }}
            />
            {hover === i && (
              <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-2 -translate-x-1/2 whitespace-nowrap rounded-lg border bg-popover px-2.5 py-1.5 text-xs shadow-lg">
                <span className="font-semibold tabular-nums">{Math.round(d.value)} {t(unit)}</span>
                <span className="text-muted-foreground"> · {d.full ?? d.label}</span>
              </div>
            )}
          </div>
        ))}
      </div>
      <div className="mt-2 flex justify-between text-[11px] text-muted-foreground">
        <span>{data[0]?.label}</span>
        <span>{data[data.length - 1]?.label}</span>
      </div>
    </div>
  );
}

/** Horizontal labelled bars (0–100), each row named so identity is never color-only. */
export function BarRows({ rows }: { rows: { label: string; value: number; color?: string; hint?: string }[] }) {
  return (
    <ul className="space-y-4">
      {rows.map((r) => (
        <li key={r.label} title={r.hint}>
          <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
            <span className="flex min-w-0 items-center gap-2 font-medium">
              <span className="size-2.5 shrink-0 rounded-full" style={{ background: r.color ?? "var(--primary)" }} />
              <span className="truncate">{r.label}</span>
            </span>
            <span className="font-semibold tabular-nums">{r.value}%</span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full transition-[width] duration-700" style={{ width: `${r.value}%`, background: r.color ?? "var(--primary)" }} />
          </div>
        </li>
      ))}
    </ul>
  );
}
