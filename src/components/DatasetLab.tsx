import { useMemo, useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import { parseDataFile } from "../lib/dataFile";
import { planLookup } from "../lib/lookup";
import type { DatasetSummary } from "../lib/datasetSummary";
import { WorkspaceIcon } from "./WorkspaceIcon";

const number = new Intl.NumberFormat("en-US", { maximumFractionDigits: 3 });
const fmt = (n: number | null) => n == null ? "—" : number.format(n);
const message = (error: unknown) => error instanceof Error ? error.message : "Unable to combine these files.";

export function DatasetLab({ data, profile, busy, apply }: {
  data: ParsedCsv; profile: DatasetSummary | null; busy: boolean; apply: (file: File) => void;
}) {
  const [right, setRight] = useState<ParsedCsv | null>(null);
  const [key, setKey] = useState(data.columns[0].name);
  const [lookup, setLookup] = useState("");
  const [error, setError] = useState("");
  const [reading, setReading] = useState(false);
  async function select(file: File) {
    setError(""); setReading(true); setRight(null);
    try {
      const parsed = await parseDataFile(file);
      const common = parsed.columns.find(c => data.columns.some(d => d.name === c.name));
      if (common) setKey(common.name);
      setLookup((common ?? parsed.columns[0]).name);
      setRight(parsed);
    } catch (err) { setError(message(err)); }
    finally { setReading(false); }
  }
  const preview = useMemo(() => {
    if (!right) return null;
    try { return planLookup(data, right, key, lookup); }
    catch (err) { return message(err); }
  }, [data, right, key, lookup]);
  const pair = profile?.correlations.filter(c => c.value !== null)
    .sort((a,b) => Math.abs(b.value!) - Math.abs(a.value!))[0];
  return <section className="dataset-lab">
    <div className="lab-title"><WorkspaceIcon name="bar"/> Dataset profile <small>Computed locally</small></div>
    {profile ? <>
      <div className="lab-stats">
        <span>Records<strong>{fmt(profile.totalRows)}</strong></span>
        <span>Profiled columns<strong>{profile.columns.length}</strong></span>
        <span>Missing in profile<strong>{fmt(profile.columns.reduce((s,c) => s + c.nullCount,0))}</strong></span>
      </div>
      {profile.columns.length < data.columns.length && <p>Statistics cover up to 32 non-empty columns.</p>}
      {pair && <p>Strongest linear correlation · {pair.columnA} × {pair.columnB} · r = {fmt(pair.value)}</p>}
      <details><summary>Column statistics</summary>
        {profile.columns.map(c => <div className="lab-stat" key={c.name}>
          <strong>{c.name}</strong>
          <span>{c.type === "number" ? `Range ${fmt(c.min)} – ${fmt(c.max)} · Mean ${fmt(c.avg)}` :
            c.type === "date" ? `${c.min ?? "—"} to ${c.max ?? "—"}` :
            `${fmt(c.distinctCount)} distinct · Most common ${c.topValues[0]?.value ?? "—"}`}</span>
          <small>{fmt(c.nullCount)} missing</small>
        </div>)}
      </details>
    </> : <p>{busy ? "Profiling columns…" : "Column statistics unavailable for this file."}</p>}
    <details><summary>Join a second dataset</summary>
      <p>Keep every row and add columns from a lookup file. Keys must match exactly. Unmatched rows get blank values.</p>
      {data.fileName === "sample-sales-data.csv" && <a href="/region-teams.csv" download className="text-[var(--color-accent)] underline">Download sample region lookup</a>}
      <input aria-label="Lookup file" type="file" accept=".csv,.json,.xls,.xlsx" disabled={busy || reading}
        onChange={e => { const file = e.target.files?.[0]; if (file) void select(file); }}/>
      {reading && <p role="status">Reading file…</p>}
      {right && <>
        <div className="lab-keys">
          <label>Current key<select value={key} onChange={e => {setError("");setKey(e.target.value);}}>{data.columns.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
          <label>Lookup key<select value={lookup} onChange={e => {setError("");setLookup(e.target.value);}}>{right.columns.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
        </div>
        {right.warnings.map(w => <p key={w}>{w}</p>)}
        {typeof preview === "string" ? <p role="alert">{preview}</p> : preview && <>
          <p>{fmt(preview.matches)} matched · {fmt(data.totalRows-preview.matches)} unmatched · {preview.added.length} new columns</p>
          <p>Applying starts a new session. AI requests can include the joined columns and sample values.</p>
          <button className="workspace-small-button" disabled={busy} onClick={() => {
            try { apply(preview.apply()); } catch (err) { setError(message(err)); }
          }}>Apply left join</button>
        </>}
      </>}
      {error && <p role="alert">{error}</p>}
    </details>
  </section>;
}
