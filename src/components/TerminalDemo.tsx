const REGIONS = [
  { name: "North", value: 361540.22 },
  { name: "West", value: 295753.02 },
  { name: "South", value: 284399.02 },
  { name: "East", value: 234764.11 },
];

export function TerminalDemo() {
  return (
    <div className="demo-window clay w-full p-5 sm:p-6">
      <div className="flex items-center justify-between gap-3 border-b border-[var(--color-border)] pb-4">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)]">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round"><path d="M4 19V5m0 14h16M8 15l4-5 4 2 4-7"/></svg>
          </span>
          <div><p className="font-semibold text-sm">Sales analysis</p><p className="text-xs text-[var(--color-text-muted)]">Sample dataset · 1,440 rows</p></div>
        </div>
        <span className="text-xs font-medium text-[var(--color-accent)]">Sample result</span>
      </div>
      <div className="mt-4 rounded-xl bg-[var(--color-surface-muted)] border border-[var(--color-border)] p-3 text-sm">
        Which region generates the most revenue?
      </div>
      <div className="mt-5 flex justify-between items-end gap-2">
        <div><p className="text-xs text-[var(--color-text-muted)]">Highest revenue · North</p><p className="text-3xl font-semibold tracking-tight tabular-nums mt-1">361,540.22</p></div>
        <span className="rounded-md bg-emerald-100 dark:bg-emerald-950 px-2 py-1 text-xs text-emerald-800 dark:text-emerald-300">Executed</span>
      </div>
      <div className="mt-5 space-y-3" aria-label="Sample revenue by region">
        {REGIONS.map((region, i) => (
          <div className="grid grid-cols-[3.2rem_minmax(0,1fr)_5.2rem] gap-2 items-center text-xs" key={region.name}>
            <span className="text-[var(--color-text-muted)]">{region.name}</span>
            <div className="h-3 rounded-sm bg-[var(--color-accent-soft)] overflow-hidden">
              <div className="demo-bar h-full rounded-sm bg-[var(--color-accent)]" style={{ width: `${region.value / REGIONS[0].value * 100}%`, animationDelay: `${i * 110}ms`, opacity: 1-i*.12 }} />
            </div>
            <span className="text-right tabular-nums">{region.value.toLocaleString("en-US", { minimumFractionDigits: 2 })}</span>
          </div>
        ))}
      </div>
      <div className="mt-5 border-t border-[var(--color-border)] pt-4 flex items-center justify-between gap-2 text-xs text-[var(--color-text-muted)]">
        <span className="font-mono text-[var(--color-accent)]">SQL / DuckDB</span><span>Computed in the browser</span>
      </div>
    </div>
  );
}
