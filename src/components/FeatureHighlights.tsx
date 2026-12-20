import { Reveal } from "./Reveal";

const HIGHLIGHTS = [
  { title: "Executed, not guessed", description: "Validated SQL and Python run against your dataset instead of relying on a model to estimate results.", path: "M5 12l4 4L19 6" },
  { title: "Dual execution engine", description: "DuckDB handles analytical queries while Python and pandas support deeper statistical questions.", path: "M4 6h16v12H4z M8 10l3 2-3 2m5 0h3" },
  { title: "Self-correcting queries", description: "When generated code fails validation or execution, the system can use the error to retry.", path: "M20 11a8 8 0 10-2 6m2-10v5h-5" },
  { title: "Browser-based computation", description: "Uploaded files are parsed and queried locally. Selected schema and result context may be sent to the AI provider.", path: "M12 3l8 4v5c0 4-4 7-8 9-4-2-8-5-8-9V7l8-4z M9 12l2 2 4-4" },
];

export function FeatureHighlights() {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 w-full">
      {HIGHLIGHTS.map((h, i) => (
        <Reveal key={h.title} delayMs={i * 70} className="h-full">
          <article className="clay feature-card p-5">
            <div className="w-10 h-10 rounded-lg bg-[var(--color-accent-soft)] text-[var(--color-accent)] flex items-center justify-center mb-5">
              <svg width="21" height="21" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={h.path}/></svg>
            </div>
            <h3 className="font-semibold tracking-tight">{h.title}</h3>
            <p className="mt-2 text-sm leading-relaxed text-[var(--color-text-muted)]">{h.description}</p>
          </article>
        </Reveal>
      ))}
    </div>
  );
}
