import type { RequestMetric } from "../lib/telemetry";
import type { ConversationTurn } from "../hooks/useAskQuestion";
import { downloadText } from "../lib/analysisReport";
export function Observability({metrics,turns}:{metrics:RequestMetric[];turns:ConversationTurn[]}){
  const attempts=metrics.flatMap(m=>m.attempts);
  const providers=[...new Set(attempts.map(a=>a.provider))];
  const categories=[...new Set(metrics.map(m=>m.category))];
  const completed=turns.filter(t=>t.stage==="done"&&!t.reuse);
  const errors=turns.filter(t=>t.stage==="error");
  const local=completed.filter(t=>t.planSource==="local");
  const verified=completed.filter(t=>t.verification?.status==="verified");
  return <section className="dataset-lab studio-section">
    <h2 className="lab-title">Session observability</h2><p>Query-generation requests only. No questions, raw data, credentials or prompts are included in the metrics. Token counts are provider-reported; missing counts are not estimated.</p>
    <div className="lab-stats"><span>Completed<strong>{completed.length}</strong></span><span>Numerically checked<strong>{verified.length}</strong></span><span>Local plans<strong>{local.length}</strong></span><span>Failed turns<strong>{errors.length}</strong></span></div>
    {providers.length>0?<div className="studio-quality-table" tabIndex={0} role="region" aria-label="Provider performance"><table><thead><tr><th>Provider</th><th>Attempts</th><th>HTTP success</th><th>Mean latency</th><th>Input tokens (reported)</th><th>Output tokens (reported)</th></tr></thead><tbody>{providers.map(p=>{const rows=attempts.filter(a=>a.provider===p);const tokens=(k:"inputTokens"|"outputTokens")=>{const known=rows.filter(a=>a[k]!==null);return known.length?known.reduce((n,a)=>n+(a[k]??0),0).toLocaleString()+" ("+known.length+"/"+rows.length+")":"Unavailable";};return <tr key={p}><th>{p}</th><td>{rows.length}</td><td>{rows.filter(a=>a.status===200).length}/{rows.length}</td><td>{Math.round(rows.reduce((n,a)=>n+a.ms,0)/rows.length)} ms</td><td>{tokens("inputTokens")}</td><td>{tokens("outputTokens")}</td></tr>;})}</tbody></table></div>:<p>No provider attempts recorded yet. Local analyses do not use AI tokens.</p>}
    {categories.length>0&&<p className="break-words">API outcomes: {categories.map(c=>c.replaceAll("_"," ")+": "+metrics.filter(m=>m.category===c).length).join(" · ")}</p>}
    {errors.length>0&&<p>Failed execution stages: {errors.map(t=>t.verification?.status==="mismatch"?"verification":t.trace?.filter(e=>e.stage!=="error").at(-1)?.stage??"cancelled or unknown").join(" · ")}</p>}
    <button className="workspace-small-button" onClick={()=>downloadText("agent-session-metrics.json",JSON.stringify({version:1,metrics,counts:{completed:completed.length,verified:verified.length,local:local.length,errors:errors.length}},null,2),"application/json")}>Export metrics JSON</button>
  </section>;
}
