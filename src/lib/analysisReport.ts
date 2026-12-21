import type { AnalysisReport, Workflow } from "./advancedAnalysis";
const escape = (value: unknown) => String(value ?? "—").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]!));
const table = (headers:string[],rows:unknown[][]) => "<table><thead><tr>"+headers.map(h=>"<th>"+escape(h)+"</th>").join("")+"</tr></thead><tbody>"+rows.map(row=>"<tr>"+row.map(v=>"<td>"+escape(v)+"</td>").join("")+"</tr>").join("")+"</tbody></table>";

export function renderAnalysisReport(report:AnalysisReport,workflow:Workflow) {
  const {stats,outliers,timeSeries:t,settings:s}=report;
  return `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Analytical report</title><style>
  *{box-sizing:border-box}body{font:15px/1.6 system-ui,sans-serif;color:#182235;background:#f4f6fb;margin:0;padding:32px}main{max-width:1200px;margin:auto;background:white;padding:clamp(16px,4vw,48px);border-radius:16px}h1{font-size:32px;margin:0;letter-spacing:-.04em}h2{margin-top:36px;font-size:22px;letter-spacing:-.02em}p{overflow-wrap:anywhere;color:#475569}table{width:100%;border-collapse:collapse;font-size:13px;display:block;overflow-x:auto}th,td{padding:8px 12px;border-bottom:1px solid #dbe2ee;text-align:left;white-space:nowrap}th{background:#edf2fe;color:#243d84}code{overflow-wrap:anywhere}thead{display:table-header-group}@media print{body,main{padding:0;background:white}table{display:table;font-size:10px}th,td{white-space:normal;padding:4px}tr{break-inside:avoid}}
  </style></head><body><main><h1>Analytical report</h1><p>${escape(report.fileName)} · ${report.totalRows} parsed records · Method version ${workflow.version}</p>
  <p>Dataset SHA-256 <code>${escape(workflow.sha256)}</code></p>
  <h2>Descriptive statistics</h2><p>Valid finite numeric values only. Quartiles use linear interpolation; standard deviation is sample-based. ${report.omitted} extra numeric columns omitted.</p>
  ${table(["Column","Valid","Missing","Invalid","Mean","Sample SD","Min","Q1","Median","Q3","Max"],stats.map(c=>[c.column,c.count,c.missing,c.invalid,c.mean,c.sd,c.min,c.q1,c.median,c.q3,c.max]))}
  <h2>Outlier screening</h2><p>${escape(s.metric)} · ${outliers.count} flagged · IQR fences ${escape(outliers.lower)} to ${escape(outliers.upper)}. ${escape(outliers.note??"Potential anomalies, requiring review.")} Rows are one-based parsed record positions. Showing ${outliers.rows.length} of ${outliers.count} flags.</p>
  ${table(["Record","Value","Side"],outliers.rows.map(r=>[r.row,r.value,r.side]))}
  <h2>Time series and forecast</h2>
  ${t ? `<p>${escape(s.aggregation)} of ${escape(s.metric)} by ${escape(s.period)} using ${escape(s.date)}. Invalid dates: ${t.invalidDate}. Invalid measurements on valid dates: ${t.invalidValue}. Unobserved periods: ${t.missingPeriods}.</p>
  <p>${t.validation ? `Chronological holdout: ${t.validation.train} training and ${t.validation.test} test periods. Trend MAE ${escape(t.validation.trendMAE)}. Last-value baseline MAE ${escape(t.validation.naiveMAE)}.` : escape(t.note)}</p>
  <p>Linear least-squares extrapolation fitted on all observed periods after validation. Point estimates only; no seasonality model or prediction intervals.</p>
  ${table(["Period","Observed","Forecast"],[...t.observed.map(r=>[r.period,r.value,null]),...t.forecast.map(r=>[r.period,null,r.value])])}` : "<p>No date column selected.</p>"}
  <h2>Reproduce this analysis</h2><p>Save the workflow JSON from Data Studio and rerun against the same ordered parsed records. The recipe stores settings and the dataset fingerprint, without raw dataset rows.</p><p>These are descriptive and exploratory methods. Flagged values do not establish data errors and extrapolation does not guarantee future results.</p></main></body></html>`;
}

export function downloadText(name:string,content:string,mime:string) {
  const url=URL.createObjectURL(new Blob([content],{type:mime}));
  const anchor=document.createElement("a");anchor.href=url;anchor.download=name;
  document.body.appendChild(anchor);anchor.click();anchor.remove();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
