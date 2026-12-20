const GROUPS = [
  { label: "Frontend", tools: ["React", "TypeScript", "Vite"] },
  { label: "Compute", tools: ["DuckDB-WASM", "Pyodide"] },
  { label: "Visualization & hosting", tools: ["Recharts", "Vercel"] },
];
export function TechStackBadges() {
  return <div className="landing-stack"><p>Built with</p>{GROUPS.map(group => <div key={group.label}><span>{group.label}</span><strong>{group.tools.join(" · ")}</strong></div>)}</div>;
}
