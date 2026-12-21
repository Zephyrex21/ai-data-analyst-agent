import { readableLabel, resultFinding } from "../lib/resultPresentation";
import { downloadResultAsCsv } from "../lib/downloadCsv";
import { numericFields } from "../lib/distribution";
import { useMemo, lazy, Suspense, useRef, useState } from "react";
import type { QueryResult } from "../lib/duckdb";
import { canUsePie, PIE_COLORS, type ChartSpec, type ChartType, isSingleScalar } from "../lib/chartSelection";
import { downloadSvgAsPng } from "../lib/downloadChartPng";
import { BigNumberDisplay } from "./BigNumberDisplay";
import { ResultTable } from "./ResultTable";
import { WorkspaceIcon } from "./WorkspaceIcon";

const ResultChart = lazy(() => import("./ResultChart").then(m => ({ default: m.ResultChart })));
const DistributionChart = lazy(() => import("./DistributionChart").then(m => ({default:m.DistributionChart})));
type Distribution = "scatter" | "histogram";
type View = ChartType | "table";
const MODES = [{ type: "bar", label: "Bar", icon: "bar" }, { type: "line", label: "Line", icon: "line" }, { type: "pie", label: "Donut", icon: "pie" }, { type: "table", label: "Table", icon: "table" }] as const;

export type Snapshot = {
  id: number; result: QueryResult; spec: ChartSpec | null; forceTable: boolean;
  question: string; distribution?: Distribution; filter?: string; tone?: string;
};
type PanelProps = Omit<Snapshot,"id"> & { pinned?: boolean; onPin?: (item: Omit<Snapshot,"id">) => void; answerMode?: boolean; metricLabel?: string; scope?: string; showFinding?: boolean };

export function ResultPanel({ result: source, spec, forceTable, question, pinned, onPin, distribution, filter = "", tone = "", answerMode=false, metricLabel, scope, showFinding=true }: PanelProps) {
  const [search,setSearch] = useState(filter);
  const [color,setColor] = useState(tone);
  const [expanded,setExpanded] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const result = useMemo(() => {
    const query = search.trim().toLowerCase();
    return query ? { ...source, rows: source.rows.filter(row =>
      source.columns.some(key => String(row[key] ?? "").toLowerCase().includes(query))) } : source;
  },[source,search]);
  const fields = useMemo(() => source.rows.length > 1 ? numericFields(source) : [],[source]);
  const [mode,setMode] = useState(distribution);
  const pieAllowed = Boolean(spec && canUsePie(result, spec));
  const defaultView: View = forceTable || !spec ? "table" : spec.type === "pie" && !pieAllowed ? "bar" : spec.type;
  const [selection, setSelection] = useState<View | null>(null);
  const view = mode ?? (!spec || (selection === "pie" && !pieAllowed) ? defaultView : selection ?? defaultView);
  const [exportError, setExportError] = useState(false);
  const chartRef = useRef<HTMLDivElement>(null);
  async function exportChart() {
    const svg = chartRef.current?.querySelector<SVGSVGElement>("svg.recharts-surface");
    try {
      if (!svg) throw new Error("Chart not ready");
      setExportError(false);
      await downloadSvgAsPng(svg, question, {
        background: getComputedStyle(chartRef.current!).getPropertyValue("--color-surface").trim(),
        foreground: getComputedStyle(chartRef.current!).getPropertyValue("--color-text").trim(),
        title: mode === "histogram" ? "Distribution of " + fields[0] : mode === "scatter" ? fields[1] + " by " + fields[0] : spec ? `${spec.valueKey} by ${spec.labelKey}` : question,
        legend: view === "pie" && spec ? result.rows.map((r, i) => ({ label: String(r[spec.labelKey] ?? "Missing"), color: PIE_COLORS[document.documentElement.dataset.theme === "dark" ? "dark" : "light"][i] })) : [],
      });
    } catch { setExportError(true); }
  }
  const [csvError,setCsvError]=useState(false);
  function exportCsv(){try{downloadResultAsCsv(result,question);setCsvError(false);}catch{setCsvError(true);}}
  const scalar=isSingleScalar(result);
  const friendlyMetric=metricLabel??(result.columns[0]?readableLabel(result.columns[0]):"Answer");
  const finding=answerMode&&showFinding&&!forceTable?resultFinding(result,spec,metricLabel):null;
  if(answerMode&&scalar&&!forceTable)return <section className="result-panel result-answer-scalar" aria-label="Analysis result">
    <BigNumberDisplay result={result} displayLabel={friendlyMetric}/>
    {scope&&<p className="result-answer-scope">For {scope}</p>}
    <div className="result-answer-actions"><button type="button" className="analysis-action" onClick={exportCsv}><WorkspaceIcon name="download" width={14}/> CSV</button>{onPin&&<button className="analysis-action" aria-pressed={pinned} onClick={()=>onPin({result:source,question,spec:null,forceTable:false})}><WorkspaceIcon name="layers" width={15}/>{pinned?"Unpin":"Pin to dashboard"}</button>}</div>
    {csvError&&<p role="status" className="result-export-status">CSV download failed. Please try again.</p>}
  </section>;
  const content = () => !result.rows.length ? <p className="result-export-status">{source.rows.length?"No matching rows.":"No rows returned for this question."}</p> :
    view === "scatter" || view === "histogram" ? <Suspense fallback={<p>Loading visualization…</p>}>
      <DistributionChart result={result} fields={fields} mode={view} color={color}/>
    </Suspense> : view !== "table" && spec ? <div className="result-view-enter" key={view}>
      <Suspense fallback={<p className="result-export-status">Loading visualization…</p>}>
        <ResultChart accentColor={color} spec={{ ...spec, type: view }} result={result}/>
      </Suspense>
    </div> : <div className="result-view-enter"><ResultTable key={search} result={result} questionForFilename={question}/></div>;
  return (
    <section className={"result-panel"+(answerMode?" result-answer-panel":"")} aria-label="Analysis result">
      {isSingleScalar(result) && !answerMode && <BigNumberDisplay result={result} displayLabel={answerMode?friendlyMetric:undefined}/>}
      {answerMode && scope && <p className="result-answer-scope">For {scope}</p>}
      {finding&&<p className="result-answer-finding"><strong>Key finding</strong><span>{finding}</span></p>}
      <div className="result-panel-header">
        <span className="result-panel-title">{answerMode&&spec? (metricLabel??readableLabel(spec.valueKey))+" by "+readableLabel(spec.labelKey).toLowerCase():"Results"} <small>{result.rows.length.toLocaleString("en-US")} {result.rows.length === 1 ? "row" : "rows"}</small></span>
        {spec && <div className="result-view-switch" role="group" aria-label="Result view">{MODES.map(mode => <button key={mode.type} type="button" aria-pressed={view === mode.type} disabled={mode.type === "pie" && !pieAllowed} title={mode.type === "pie" && !pieAllowed ? "Donut charts require 2–6 unique categories with nonnegative values and a positive total" : mode.label} onClick={() => { setMode(undefined); setSelection(mode.type); setExportError(false); }}><WorkspaceIcon name={mode.icon} width={15} height={15}/><span>{mode.label}</span></button>)}</div>}
        {answerMode&&view!=="table"&&!!result.rows.length&&<button className="analysis-action" onClick={exportCsv}><WorkspaceIcon name="download" width={14}/> CSV</button>}
        {view !== "table" && !!result.rows.length && <button className="analysis-action" type="button" onClick={exportChart} title="Download chart as PNG"><WorkspaceIcon name="download" width={14} height={14}/> PNG</button>}
      </div>
      {csvError&&<p role="status" className="result-export-status">CSV download failed. Please try again.</p>}
      {exportError && <p role="status" className="result-export-status">Chart download unavailable. Try again after it loads.</p>}
      <div className="chart-tools">
        {fields.length > 0 && <select aria-label="Explore distribution" value={mode ?? ""} onChange={e => setMode((e.target.value || undefined) as Distribution | undefined)}>
          <option value="">Default view</option>
          <option value="histogram">Histogram · {fields[0]}</option>
          {fields.length >= 2 && <option value="scatter">Scatter · {fields[0]} × {fields[1]}</option>}
        </select>}
        {source.rows.length > 1 && <input type="search" aria-label="Filter result rows" placeholder="Filter rows…" value={search} onChange={e => setSearch(e.target.value)}/>}
        {(view !== "pie" && view !== "table") && <select aria-label="Chart color" value={color} onChange={e => setColor(e.target.value)}>
          <option value="">Indigo</option><option value="#0d998b">Teal</option><option value="#3885ed">Blue</option><option value="#db687e">Rose</option>
        </select>}
        <button className="analysis-action" onClick={() => { setExpanded(true); dialog.current?.showModal(); }}>Expand</button>
        {onPin && <button className="analysis-action" aria-pressed={pinned} disabled={!pinned && !result.rows.length}
          onClick={() => onPin({ result:source, question, distribution:mode, spec:spec && (view === "line" || view === "pie" || view === "bar") ? {...spec,type:view} : spec,
            forceTable:view === "table", filter:search, tone:color })}>
          <WorkspaceIcon name="layers" width={15}/>{pinned ? "Unpin" : "Pin to dashboard"}</button>}
      </div>
      <div ref={chartRef}>{content()}</div>
      <dialog onClose={() => setExpanded(false)} ref={dialog} className="chart-dialog" aria-label="Expanded result">
        <header><strong>{question}</strong><button className="workspace-small-button" onClick={() => dialog.current?.close()}>Close</button></header>
        {expanded && content()}
      </dialog>
    </section>
  );
}
