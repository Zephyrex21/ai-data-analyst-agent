import { useState } from "react";
import { AdvancedAnalysis } from "./AdvancedAnalysis";
import { aggregations, inspectQuality, planCleaning, summarizeGroups, type Aggregation } from "../lib/dataStudio";
import type { ParsedCsv } from "../lib/csv";
import { ResultPanel, type Snapshot } from "./ResultPanel";
import { resultToCsvText } from "../lib/downloadCsv";
import { WorkspaceIcon } from "./WorkspaceIcon";

const fmt = (n: number) => n.toLocaleString("en-US");
const explanation = (e: unknown) => e instanceof Error ? e.message : "Unable to complete this operation.";
type Summary = ReturnType<typeof summarizeGroups> & { title: string };

export function DataStudio({data, busy, apply, pin, initialAdvanced=false}: {
  data: ParsedCsv; initialAdvanced?: boolean; busy: boolean; apply: (file: File) => void; pin: (item: Omit<Snapshot,"id">) => void;
}) {
  const [advanced,setAdvanced] = useState(initialAdvanced);
  const [quality,setQuality] = useState<ReturnType<typeof inspectQuality> | null>(null);
  const [trim,setTrim] = useState(false);
  const [deduplicate,setDeduplicate] = useState(false);
  const [dropIndex,setDropIndex] = useState("");
  const [plan,setPlan] = useState<ReturnType<typeof planCleaning> | null>(null);
  const [cleanError,setCleanError] = useState("");
  const [group,setGroup] = useState(data.columns.find(c => c.type === "string")?.name ?? data.columns[0].name);
  const [metric,setMetric] = useState(data.columns.find(c => c.type === "number")?.name ?? data.columns[0].name);
  const [operation,setOperation] = useState<Aggregation>("count");
  const [summary,setSummary] = useState<Summary | null>(null);
  const [summaryError,setSummaryError] = useState("");
  const [pinned,setPinned] = useState(false);
  const invalidate = () => { setPlan(null); setCleanError(""); };
  const resetSummary = () => { setSummary(null); setSummaryError(""); setPinned(false); };
  function preview() {
    setPlan(null); setCleanError("");
    try { setPlan(planCleaning(data,{ trim,deduplicate,dropMissing: dropIndex === "" ? null : data.columns[Number(dropIndex)].name })); }
    catch(e) { setCleanError(explanation(e)); }
  }
  function build() {
    resetSummary();
    try { setSummary({...summarizeGroups(data,group,operation,metric),title:operation === "count" ? "Row count by " + group : operation + " of " + metric + " by " + group}); }
    catch(e) {setSummaryError(explanation(e));}
  }
  function finish(action: "apply"|"download") {
    if (!plan) return;
    try {
      const file = plan.toFile();
      setCleanError("");
      if (action === "apply") apply(file);
      else {
        const csv = resultToCsvText({columns:data.columns.map(c=>c.name),rows:plan.rows});
        const url = URL.createObjectURL(new Blob([csv],{type:"text/csv;charset=utf-8;"})), link = document.createElement("a");
        link.href = url; link.download = file.name; link.click(); setTimeout(() => URL.revokeObjectURL(url),1000);
      }
    } catch(e) { setCleanError(explanation(e)); }
  }
  return <section className="studio">
    <header className="studio-heading"><div><h1>Data Studio</h1><p>Inspect, prepare and explore {data.fileName} locally.</p></div><span className="studio-local"><span className="workspace-status-dot ready"/> Local computation</span></header>
    <div className="studio-tabs" role="group" aria-label="Data Studio views">
      <button aria-pressed={!advanced} onClick={()=>setAdvanced(false)}><WorkspaceIcon name="table"/> Prepare &amp; summarize</button>
      <button aria-pressed={advanced} onClick={()=>setAdvanced(true)}><WorkspaceIcon name="line"/> Advanced analysis</button>
    </div>
    <div hidden={!advanced}><AdvancedAnalysis data={data} pin={pin}/></div>
    <div className="studio-basic" hidden={advanced}>
    <div className="dataset-lab studio-section">
      <div className="lab-title"><WorkspaceIcon name="table"/> Data quality</div>
      <p>Scan every parsed row for blank cells, repeated records and numeric anomalies.</p>
      <button className="workspace-small-button" onClick={() => setQuality(inspectQuality(data))}>Inspect quality</button>
      {quality && <>
        <div className="lab-stats"><span>Total rows<strong>{fmt(data.totalRows)}</strong></span><span>Incomplete rows<strong>{fmt(quality.incomplete)}</strong></span><span>Exact duplicate rows<strong>{fmt(quality.duplicates)}</strong></span></div>
        <div className="studio-quality-table" tabIndex={0} role="region" aria-label="Column quality">
          <table><thead><tr><th>Column</th><th>Missing</th><th>Edge spaces</th><th>Invalid numeric</th></tr></thead><tbody>{quality.fields.map(c => <tr key={c.name}><th scope="row">{c.name}</th><td>{fmt(c.missing)}</td><td>{fmt(c.whitespace)}</td><td>{fmt(c.invalidNumeric)}</td></tr>)}</tbody></table>
        </div>
        <p>Numeric anomalies refer to columns inferred as numeric. Duplicate counts exclude the first occurrence.</p>
      </>}
    </div>
    <div className="dataset-lab studio-section">
      <div className="lab-title"><WorkspaceIcon name="layers"/> Prepare data</div>
      <p>Preview changes before applying them. The original uploaded file stays intact.</p>
      <div className="studio-options">
        <label><input type="checkbox" checked={trim} onChange={e => {setTrim(e.target.checked);invalidate();}}/> Trim edge whitespace</label>
        <label><input type="checkbox" checked={deduplicate} onChange={e => {setDeduplicate(e.target.checked);invalidate();}}/> Remove exact duplicates</label>
      </div>
      <div className="lab-keys"><label>Remove rows with missing values in<select value={dropIndex} onChange={e => {setDropIndex(e.target.value);invalidate();}}><option value="">Keep missing values</option>{data.columns.map((c,i) => <option value={i} key={c.name}>{c.name}</option>)}</select></label></div>
      <button className="workspace-small-button" disabled={!trim && !deduplicate && dropIndex === ""} onClick={preview}>Preview cleaning</button>
      {plan && <>
        <div className="lab-stats"><span>Rows after cleaning<strong>{fmt(plan.rows.length)}</strong></span><span>Rows removed<strong>{fmt(plan.removedMissing+plan.removedDuplicates+plan.removedBlankRows)}</strong></span><span>Cells trimmed<strong>{fmt(plan.trimmedCells)}</strong></span></div>
        <p>{fmt(plan.removedMissing)} removed for missing values, {fmt(plan.removedDuplicates)} duplicates removed after trimming and missing-value filtering, {fmt(plan.removedBlankRows)} fully blank records excluded for CSV compatibility.</p>
        <div className="studio-actions"><button className="workspace-small-button" disabled={!plan.rows.length} onClick={() => finish("download")}>Download cleaned CSV</button><button className="workspace-small-button" disabled={busy || !plan.rows.length} onClick={() => finish("apply")}>Apply to workspace</button></div>
        <p>Applying replaces the working dataset and clears the session. CSV downloads prefix formula-like text to reduce spreadsheet formula injection risk.</p>
      </>}
      {cleanError && <p role="alert">{cleanError}</p>}
    </div>
    <div className="dataset-lab studio-section">
      <div className="lab-title"><WorkspaceIcon name="bar"/> Grouped analysis</div>
      <p>Calculate an aggregate for each distinct group across every parsed row. Blank groups are retained.</p>
      <div className="lab-keys studio-group"><label>Group by<select value={group} onChange={e => {setGroup(e.target.value);resetSummary();}}>{data.columns.map(c => <option key={c.name}>{c.name}</option>)}</select></label>
        <label>Calculation<select value={operation} onChange={e => {setOperation(e.target.value as Aggregation);resetSummary();}}>{aggregations.map(a => <option key={a} value={a}>{a === "count" ? "Count rows" : a === "mean" ? "Average" : a === "min" ? "Minimum" : a === "max" ? "Maximum" : "Sum"}</option>)}</select></label>
        {operation !== "count" && <label>Value column<select value={metric} onChange={e => {setMetric(e.target.value);resetSummary();}}>{data.columns.map(c => <option key={c.name}>{c.name}</option>)}</select></label>}
      </div>
      <button className="workspace-small-button" onClick={build}>Calculate summary</button>
      {summaryError && <p role="alert">{summaryError}</p>}
      {summary && <div className="studio-summary"><p>{fmt(summary.result.rows.length)} groups · {fmt(summary.skipped)} blank or non-numeric measurements excluded.</p>
        <ResultPanel key={summary.title} result={summary.result} question={summary.title} spec={summary.result.rows.length > 1 && summary.result.rows.length <= 25 && summary.result.rows.every(r => r[summary.result.columns[1]] !== null) ? {type:"bar",labelKey:"Group",valueKey:summary.result.columns[1]} : null} forceTable={false}/>
        <button className="workspace-small-button" disabled={pinned} onClick={() => {pin({result:summary.result,question:summary.title,spec:null,forceTable:true});setPinned(true);}}>{pinned ? "Added to dashboard" : "Add summary table to dashboard"}</button>
      </div>}
    </div>
    </div>
  </section>;
}
