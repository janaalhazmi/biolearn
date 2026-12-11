"use client";

import { useT } from "@/components/i18n/provider";

import { useState } from "react";

export type TrendPoint = { label: string; value: number; detail?: string };

/** Single-series line (0–100) with crosshair + tooltip. */
export function TrendLine({ points, height = 220, unit = "%" }: { points: TrendPoint[]; height?: number; unit?: string }) {
  const t = useT();
  const [hover, setHover] = useState<number | null>(null);
  const W = 640;
  const H = height;
  const pad = { l: 36, r: 12, t: 12, b: 28 };
  if (!points.length) return <EmptyChart height={height} text={t("Complete an exam to see your score trend.")} />;
  const x = (i: number) => pad.l + (points.length === 1 ? (W - pad.l - pad.r) / 2 : (i * (W - pad.l - pad.r)) / (points.length - 1));
  const y = (v: number) => pad.t + (1 - v / 100) * (H - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${x(i)},${y(p.value)}`).join(" ");
  const area = `${path} L${x(points.length - 1)},${y(0)} L${x(0)},${y(0)} Z`;
  const hp = hover !== null ? points[hover] : null;
  return (
    <div className="relative">
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full overflow-visible" role="img" aria-label={t("Exam score trend")}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const rect = (e.currentTarget as SVGSVGElement).getBoundingClientRect();
          const px = ((e.clientX - rect.left) / rect.width) * W;
          let best = 0;
          points.forEach((_, i) => { if (Math.abs(x(i) - px) < Math.abs(x(best) - px)) best = i; });
          setHover(best);
        }}>
        <defs>
          <linearGradient id="trend-fill" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor="var(--primary)" stopOpacity="0.18" />
            <stop offset="1" stopColor="var(--primary)" stopOpacity="0" />
          </linearGradient>
        </defs>
        {[0, 25, 50, 75, 100].map((g) => (
          <g key={g}>
            <line x1={pad.l} x2={W - pad.r} y1={y(g)} y2={y(g)} stroke="var(--border)" strokeDasharray={g ? "3 4" : undefined} />
            <text x={pad.l - 8} y={y(g) + 4} textAnchor="end" className="fill-muted-foreground text-[11px]">{g}</text>
          </g>
        ))}
        <path d={area} fill="url(#trend-fill)" />
        <path d={path} fill="none" stroke="var(--primary)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
        {points.map((p, i) => (
          <circle key={i} cx={x(i)} cy={y(p.value)} r={hover === i ? 5.5 : 4} fill="var(--card)" stroke="var(--primary)" strokeWidth={2} />
        ))}
        {hover !== null && <line x1={x(hover)} x2={x(hover)} y1={pad.t} y2={H - pad.b} stroke="var(--muted-foreground)" strokeOpacity={0.4} />}
        {[0, points.length - 1].filter((v, i, a) => a.indexOf(v) === i).map((i) => (
          <text key={i} x={x(i)} y={H - 8} textAnchor={i === 0 && points.length > 1 ? "start" : "end"} className="fill-muted-foreground text-[11px]">{points[i].label}</text>
        ))}
      </svg>
      {hp && hover !== null && (
        <div className="pointer-events-none absolute top-0 z-10 -translate-x-1/2 rounded-lg border bg-popover px-3 py-2 text-xs shadow-lg" style={{ left: `${(x(hover) / W) * 100}%` }}>
          <div className="font-semibold tabular-nums">{hp.value}{unit}</div>
          <div className="text-muted-foreground">{hp.label}</div>
          {hp.detail && <div className="max-w-48 truncate text-muted-foreground">{hp.detail}</div>}
        </div>
      )}
    </div>
  );
}

export function EmptyChart({ height, text }: { height: number; text: string }) {
  return (
    <div className="grid place-items-center rounded-xl border border-dashed bg-muted/30 text-center text-sm text-muted-foreground" style={{ height }}>
      <p className="max-w-60">{text}</p>
    </div>
  );
}
