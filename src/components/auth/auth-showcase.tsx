import Link from "next/link";
import { Brain, Headphones, LineChart, ShieldCheck } from "lucide-react";
import { Logo } from "@/components/brand/logo";
import { getT } from "@/lib/i18n/server";

const points = [
  { icon: Brain, title: "Every slide, explained", text: "Clear, exam-focused explanations traced back to your lecture slides." },
  { icon: Headphones, title: "Listen while you study", text: "Neural voice narration in English and Arabic with live highlighting." },
  { icon: LineChart, title: "Know when you're ready", text: "Readiness scores built from coverage, accuracy, difficulty and consistency." },
];

export async function AuthShowcase() {
  const { t } = await getT();
  return (
    <aside className="relative hidden overflow-hidden border-e bg-[#05201d] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
      <div className="absolute inset-0 opacity-60 [background:radial-gradient(60%_50%_at_20%_10%,rgba(45,212,191,0.35),transparent_70%),radial-gradient(50%_50%_at_90%_90%,rgba(99,102,241,0.35),transparent_70%)]" />
      <div className="absolute inset-0 bg-grid opacity-[0.35] [--grid-line:rgba(255,255,255,0.06)]" />
      <Molecule />
      <Link href="/" className="relative"><Logo className="[&_span.text-primary]:text-teal-300" /></Link>
      <div className="relative max-w-md">
        <p className="text-sm font-medium uppercase tracking-[0.2em] text-teal-300/80">{t("University learning, reimagined")}</p>
        <h2 className="font-display mt-4 text-4xl leading-tight font-semibold">
          {t("Turn your lecture slides into real exam confidence.")}
        </h2>
        <ul className="mt-10 space-y-6">
          {points.map(({ icon: Icon, title, text }) => (
            <li key={title} className="flex gap-4">
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-white/10 ring-1 ring-white/15"><Icon className="size-5 text-teal-200" /></span>
              <div>
                <p className="font-medium">{t(title)}</p>
                <p className="text-sm text-white/65">{t(text)}</p>
              </div>
            </li>
          ))}
        </ul>
      </div>
      <p className="relative flex items-center gap-2 text-xs text-white/55">
        <ShieldCheck className="size-4" /> {t("Your progress and grades are private to you — protected by row-level security.")}
      </p>
    </aside>
  );
}

function Molecule() {
  const nodes = [
    [420, 120, 16], [520, 190, 11], [470, 300, 20], [580, 340, 9], [380, 240, 8], [560, 90, 7], [640, 230, 13],
  ] as const;
  const edges = [[0, 1], [1, 2], [2, 3], [2, 4], [0, 4], [1, 5], [1, 6], [3, 6]];
  return (
    <svg className="pointer-events-none absolute -end-24 top-24 h-[420px] w-[520px] animate-float opacity-70" viewBox="340 60 340 320" aria-hidden>
      {edges.map(([a, b]) => (
        <line key={`${a}-${b}`} x1={nodes[a][0]} y1={nodes[a][1]} x2={nodes[b][0]} y2={nodes[b][1]} stroke="rgba(153,246,228,0.35)" strokeWidth="2" />
      ))}
      {nodes.map(([x, y, r], i) => (
        <circle key={i} cx={x} cy={y} r={r} fill={i % 3 === 0 ? "rgba(45,212,191,0.55)" : "rgba(129,140,248,0.5)"} stroke="rgba(255,255,255,0.4)" />
      ))}
    </svg>
  );
}
