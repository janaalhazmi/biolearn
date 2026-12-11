import { Fragment } from "react";
import Link from "next/link";

type Cite = { label: string; href: string };

/** Minimal, XSS-safe markdown renderer (no HTML injection): headings, lists, bold, italics, code, citations. */
function inline(text: string, cites: Cite[], key: string) {
  const parts = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\[[A-Z]{3} \d{3} · L\d+ · slide \d+\]|_[^_]+_)/g);
  return parts.map((part, i) => {
    const k = `${key}-${i}`;
    if (/^\*\*.+\*\*$/.test(part)) return <strong key={k}>{part.slice(2, -2)}</strong>;
    if (/^`.+`$/.test(part)) return <code key={k} className="rounded bg-muted px-1 py-0.5 text-[0.85em]">{part.slice(1, -1)}</code>;
    if (/^_.+_$/.test(part)) return <em key={k}>{part.slice(1, -1)}</em>;
    const m = part.match(/^\[(.+)\]$/);
    if (m) {
      const c = cites.find((x) => x.label === m[1]);
      return c ? (
        <Link key={k} href={c.href} className="mx-0.5 inline-flex items-center rounded-md bg-primary/10 px-1.5 py-0.5 text-[0.75em] font-semibold text-primary hover:bg-primary/20">{m[1]}</Link>
      ) : <span key={k} className="mx-0.5 rounded-md bg-muted px-1.5 py-0.5 text-[0.75em] font-medium">{m[1]}</span>;
    }
    return <Fragment key={k}>{part}</Fragment>;
  });
}

export function Markdown({ text, cites = [] }: { text: string; cites?: Cite[] }) {
  const lines = text.split("\n");
  const out: React.ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  const flush = () => {
    if (!list) return;
    const items = list.items.map((it, i) => <li key={i}>{inline(it, cites, `l${out.length}-${i}`)}</li>);
    out.push(list.ordered ? <ol key={out.length}>{items}</ol> : <ul key={out.length}>{items}</ul>);
    list = null;
  };
  lines.forEach((raw, i) => {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const num = line.match(/^\s*\d+[.)]\s+(.*)$/);
    if (bullet || num) {
      const ordered = !!num;
      if (!list || list.ordered !== ordered) { flush(); list = { ordered, items: [] }; }
      list.items.push((bullet ?? num)![1]);
      return;
    }
    flush();
    if (!line.trim()) return;
    const h = line.match(/^(#{1,4})\s+(.*)$/);
    if (h) out.push(<h4 key={i} className="mt-3 font-semibold">{inline(h[2], cites, `h${i}`)}</h4>);
    else out.push(<p key={i}>{inline(line, cites, `p${i}`)}</p>);
  });
  flush();
  return <div className="prose-study text-[15px]" dir="auto">{out}</div>;
}
