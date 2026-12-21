import { useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import { createWorkflow, importWorkflow, runAdvancedAnalysis, type AnalysisReport, type AnalysisSettings, type Workflow } from "../lib/advancedAnalysis";
import { downloadText, renderAnalysisReport } from "../lib/analysisReport";
import { ResultPanel, type Snapshot } from "./ResultPanel";
import { WorkspaceIcon } from "./WorkspaceIcon";

const format = (value:number|null) => value===null ? "—" : new Intl.NumberFormat("en-US",{maximumSignificantDigits:8}).format(value);
const message = (error:unknown) => error instanceof Error ? error.message : "Analysis unavailable.";
const fileStem=(name:string)=>name.replace(/\.[^.]+$/,"").replace(/[^\w.-]/g,"-").slice(0,80)||"dataset";
type Completed = {report:AnalysisReport;workflow:Workflow};

export function AdvancedAnalysis({data,pin}:{data:ParsedCsv;pin:(item:Omit<Snapshot,"id">)=>void}) {
  const initialMetric=data.columns.find(c=>c.type==="number")?.name??data.columns[0].name;
  const [settings,setSettings]=useState<AnalysisSettings>({metric:initialMetric,date:data.columns.find(c=>c.type==="date"&&c.name!==initialMetric)?.name??null,period:"day",aggregation:"sum",horizon:5});
  const [completed,setCompleted]=useState<Completed|null>(null);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [pinned,setPinned]=useState(false);
  function change(next:Partial<AnalysisSettings>) {
    setSettings(prev=>({...prev,...next}));setCompleted(null);setError("");setPinned(false);
  }
  async function run(recipe:AnalysisSettings, imported?:File) {
    setBusy(true);setError("");setCompleted(null);setPinned(false);
    try {
      if(imported) {
        if(imported.size>65536) throw new Error("Workflow exceeds 64 KB.");
        recipe=await importWorkflow(data,await imported.text());
        setSettings(recipe);
      }
      const workflow=await createWorkflow(data,recipe);
      const report=runAdvancedAnalysis(data,recipe);
      setCompleted({report,workflow});
    } catch(err) {setError(message(err));}
    finally {setBusy(false);}
  }
  function save(kind:"report"|"workflow") {
    if(!completed) return;
    try {
      if(kind==="report") downloadText(fileStem(data.fileName)+"-analysis.html",renderAnalysisReport(completed.report,completed.workflow),"text/html;charset=utf-8");
      else downloadText(fileStem(data.fileName)+"-workflow.json",JSON.stringify(completed.workflow,null,2),"application/json;charset=utf-8");
    } catch(err) {setError(message(err));}
  }
  const report=completed?.report;
  const t=report?.timeSeries;
  const series=t ? {columns:["Period","Measurement","Status"],rows:[
    ...t.observed.map(r=>({Period:r.period,Measurement:r.value,Status:"Observed"})),
    ...t.forecast.map(r=>({Period:"Forecast · "+r.period,Measurement:r.value,Status:"Forecast"})),
  ]} : null;
  const spec=t && t.missingPeriods===0 && series && series.rows.length>1 ? {type:"line" as const,labelKey:"Period",valueKey:"Measurement",forecastStatusKey:"Status"} : null;
  return <section className="studio-advanced">
    <div className="dataset-lab studio-section">
      <div className="lab-title"><WorkspaceIcon name="spark"/> Automated analytical report</div>
      <p>Run descriptive statistics, IQR outlier screening and optional time-series analysis on the current file. All calculations are local.</p>
      <fieldset disabled={busy} className="advanced-fields">
        <div className="lab-keys studio-group">
          <label>Measurement<select aria-label="Measurement" value={settings.metric} onChange={e=>change({metric:e.target.value,...(settings.date===e.target.value?{date:null}:{})})}>{data.columns.map(c=><option key={c.name}>{c.name}</option>)}</select></label>
          <label>Date column<select aria-label="Date column" value={settings.date??""} onChange={e=>change({date:e.target.value||null})}><option value="">No time series</option>{data.columns.filter(c=>c.name!==settings.metric).map(c=><option key={c.name}>{c.name}</option>)}</select></label>
          {settings.date!==null&&<>
            <label>Period<select aria-label="Period" value={settings.period} onChange={e=>change({period:e.target.value as AnalysisSettings["period"]})}><option value="day">Daily</option><option value="week">Weekly (Monday)</option><option value="month">Monthly</option></select></label>
            <label>Aggregate<select aria-label="Aggregate" value={settings.aggregation} onChange={e=>change({aggregation:e.target.value as AnalysisSettings["aggregation"]})}><option value="sum">Sum</option><option value="mean">Average</option></select></label>
            <label>Forecast periods<select aria-label="Forecast periods" value={settings.horizon} onChange={e=>change({horizon:Number(e.target.value)})}>{Array.from({length:12},(_,i)=><option key={i+1}>{i+1}</option>)}</select></label>
          </>}
        </div>
        <p>Time series accepts ISO calendar dates (YYYY-MM-DD). Forecasts require at least five consecutive observed periods.</p>
        <div className="studio-actions">
          <button className="workspace-small-button advanced-primary" onClick={()=>void run(settings)}>{busy?"Computing…":"Run analysis"}</button>
          <label className="workspace-small-button advanced-import"><WorkspaceIcon name="file"/> Replay workflow<input type="file" aria-label="Replay workflow JSON" accept=".json,application/json" onChange={e=>{const file=e.target.files?.[0];e.target.value="";if(file)void run(settings,file);}}/></label>
        </div>
      </fieldset>
      {error&&<p role="alert">{error}</p>}
      {completed&&<div className="advanced-export">
        <div><strong>Analysis complete</strong><p>Method v{completed.workflow.version} · Dataset fingerprint <code>{completed.workflow.sha256.slice(0,12)}…</code></p></div>
        <div className="studio-actions"><button className="workspace-small-button" onClick={()=>save("report")}><WorkspaceIcon name="download"/> Report (HTML)</button><button className="workspace-small-button" onClick={()=>save("workflow")}><WorkspaceIcon name="download"/> Workflow (JSON)</button></div>
      </div>}
    </div>
    {report&&<>
      <div className="dataset-lab studio-section">
        <div className="lab-title"><WorkspaceIcon name="bar"/> Descriptive statistics</div>
        <p>Selected measurement and up to 32 columns in total. Sample standard deviation and interpolated quartiles. {report.omitted>0&&`${report.omitted} additional numeric columns omitted.`}</p>
        <div className="lab-stats"><span>Valid {report.settings.metric}<strong>{format(report.stats[0].count)}</strong></span><span>Mean<strong>{format(report.stats[0].mean)}</strong></span><span>Median<strong>{format(report.stats[0].median)}</strong></span></div>
        <div className="studio-quality-table" tabIndex={0} role="region" aria-label="Descriptive statistics table"><table><thead><tr>{["Column","Valid","Missing","Invalid","Mean","Sample SD","Min","Q1","Median","Q3","Max"].map(h=><th key={h}>{h}</th>)}</tr></thead>
          <tbody>{report.stats.map(c=><tr key={c.column}><th scope="row">{c.column}</th>{[c.count,c.missing,c.invalid,c.mean,c.sd,c.min,c.q1,c.median,c.q3,c.max].map((v,i)=><td key={i}>{format(v)}</td>)}</tr>)}</tbody></table></div>
      </div>
      <div className="dataset-lab studio-section">
        <div className="lab-title"><WorkspaceIcon name="warning"/> Outlier detection</div>
        <p>{report.settings.metric} · Tukey fences (1.5 × IQR). Flags are potential anomalies that require review.</p>
        <div className="lab-stats"><span>Flagged<strong>{report.outliers.note&&report.outliers.lower===null?"—":format(report.outliers.count)}</strong></span><span>Lower fence<strong>{format(report.outliers.lower)}</strong></span><span>Upper fence<strong>{format(report.outliers.upper)}</strong></span></div>
        {report.outliers.note&&<p>{report.outliers.note}</p>}
        <p>{report.outliers.rows.length} of {report.outliers.count} flags shown. Record numbers refer to parsed rows, starting at 1.</p>
        {report.outliers.rows.length>0&&<ResultPanel question={"Outliers in "+report.settings.metric} result={{columns:["Record","Value","Side"],rows:report.outliers.rows.map(r=>({Record:r.row,Value:r.value,Side:r.side}))}} forceTable spec={null}/>}
      </div>
      <div className="dataset-lab studio-section">
        <div className="lab-title"><WorkspaceIcon name="line"/> Time series &amp; forecast</div>
        {!t?<p>Choose a date column and run the report to analyze trends.</p>:<>
          <div className="lab-stats"><span>Observed periods<strong>{format(t.observed.length)}</strong></span><span>Missing periods<strong>{format(t.missingPeriods)}</strong></span><span>Forecast periods<strong>{format(t.forecast.length)}</strong></span></div>
          <p>{t.invalidDate} rows excluded for invalid dates · {t.invalidValue} additional rows excluded for missing or invalid measurements.</p>
          {t.note&&<p role="status">{t.note}</p>}
          {t.validation&&<>
            <div className="forecast-validation"><strong>Chronological holdout · {t.validation.test} test periods</strong><div className="lab-stats"><span>Trend MAE<strong>{format(t.validation.trendMAE)}</strong></span><span>Last-value baseline MAE<strong>{format(t.validation.naiveMAE)}</strong></span><span>Training periods<strong>{format(t.validation.train)}</strong></span></div>
              <p>{t.validation.trendMAE<t.validation.naiveMAE?"The trend model had lower error on this holdout.":"The last-value baseline performed as well as or better than the trend model on this holdout."} The forecast uses linear least squares fitted to all observed periods, without seasonal adjustment or prediction intervals.</p></div>
          </>}
          {series&&series.rows.length>0&&<>
            <ResultPanel key={report.settings.metric+report.settings.period} question="Observed and extrapolated measurements" result={series} spec={spec} forceTable={!spec}/>
            <button className="workspace-small-button" disabled={pinned} onClick={()=>{pin({question:"Time series · "+report.settings.metric,result:series,spec,forceTable:!spec});setPinned(true);}}>{pinned?"Added to dashboard":"Add time series to dashboard"}</button>
          </>}
        </>}
      </div>
    </>}
  </section>;
}
