/** Exams (and admin tools) are English-only by design, so they keep left-to-right layout in the Arabic site. */
export default function EnglishOnlyLayout({ children }: { children: React.ReactNode }) {
  return <div lang="en" dir="ltr">{children}</div>;
}
