export default function Loading() {
  return (
    <div className="animate-pulse space-y-5" aria-busy="true" aria-label="Loading">
      <div className="h-4 w-32 rounded bg-muted" />
      <div className="h-9 w-72 rounded-lg bg-muted" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">{[0, 1, 2, 3].map((i) => <div key={i} className="h-28 rounded-2xl bg-muted" />)}</div>
      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2"><div className="h-64 rounded-2xl bg-muted" /><div className="h-64 rounded-2xl bg-muted" /></div>
    </div>
  );
}
