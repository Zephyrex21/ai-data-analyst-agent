import { lazy, Suspense, useRef, useState } from "react";
import type { QueryResult } from "../lib/duckdb";
import { canUsePie, PIE_COLORS, type ChartSpec, type ChartType, isSingleScalar } from "../lib/chartSelection";
import { downloadSvgAsPng } from "../lib/downloadChartPng";
import { BigNumberDisplay } from "./BigNumberDisplay";
import { ResultTable } from "./ResultTable";
import { WorkspaceIcon } from "./WorkspaceIcon";

const ResultChart = lazy(() => import("./ResultChart").then(m => ({ default: m.ResultChart })));
type View = ChartType | "table";
const MODES = [{ type: "bar", label: "Bar", icon: "bar" }, { type: "line", label: "Line", icon: "line" }, { type: "pie", label: "Donut", icon: "pie" }, { type: "table", label: "Table", icon: "table" }] as const;

export function ResultPanel({ result, spec, forceTable, question }: { result: QueryResult; spec: ChartSpec | null; forceTable: boolean; question: string }) {
  const pieAllowed = Boolean(spec && canUsePie(result, spec));
  const defaultView: View = forceTable || !spec ? "table" : spec.type === "pie" && !pieAllowed ? "bar" : spec.type;
  const [selection, setSelection] = useState<View | null>(null);
  const view = !spec || (selection === "pie" && !pieAllowed) ? defaultView : selection ?? defaultView;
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
        title: spec ? `${spec.valueKey} by ${spec.labelKey}` : question,
        legend: view === "pie" && spec ? result.rows.map((r, i) => ({ label: String(r[spec.labelKey] ?? "Missing"), color: PIE_COLORS[document.documentElement.dataset.theme === "dark" ? "dark" : "light"][i] })) : [],
      });
    } catch { setExportError(true); }
  }
  return (
    <section className="result-panel" aria-label="Analysis result">
      {isSingleScalar(result) && <BigNumberDisplay result={result}/>}
      <div className="result-panel-header">
        <span className="result-panel-title">Results <small>{result.rows.length.toLocaleString("en-US")} {result.rows.length === 1 ? "row" : "rows"}</small></span>
        {spec && <div className="result-view-switch" role="group" aria-label="Result view">{MODES.map(mode => <button key={mode.type} type="button" aria-pressed={view === mode.type} disabled={mode.type === "pie" && !pieAllowed} title={mode.type === "pie" && !pieAllowed ? "Donut charts require 2–6 unique categories with nonnegative values and a positive total" : mode.label} onClick={() => { setSelection(mode.type); setExportError(false); }}><WorkspaceIcon name={mode.icon} width={15} height={15}/><span>{mode.label}</span></button>)}</div>}
        {view !== "table" && <button className="analysis-action" type="button" onClick={exportChart} title="Download chart as PNG"><WorkspaceIcon name="download" width={14} height={14}/> PNG</button>}
      </div>
      {exportError && <p role="status" className="result-export-status">Chart download unavailable. Try again after it loads.</p>}
      {view !== "table" && spec ? <div ref={chartRef} className="result-view-enter" key={view}><Suspense fallback={<div className="analysis-chart-placeholder" role="status"><span className="result-chart-skeleton" aria-hidden="true"><i/><i/><i/><i/><i/></span>Loading visualization…</div>}><ResultChart spec={{ ...spec, type: view }} result={result}/></Suspense></div> : <div className="result-view-enter"><ResultTable result={result} questionForFilename={question}/></div>}
    </section>
  );
}
