import { useMemo } from "react";
import type { ParsedCsv } from "../lib/csv";
import { discoverInsights } from "../lib/proactiveInsights";
import { WorkspaceIcon } from "./WorkspaceIcon";
export function ProactiveInsights({data,onAsk,disabled}:{data:ParsedCsv;onAsk:(q:string)=>void;disabled:boolean}){
  const report=useMemo(()=>discoverInsights(data),[data]);
  return <section className="proactive-insights" aria-label="Automatic dataset insights">
    <h2><WorkspaceIcon name="spark" width={17}/> First-pass discoveries</h2><p>{report.scope}</p>
    <div className="proactive-grid">{report.findings.map(f=><div key={f.column+f.kind}><span className="proactive-kind"><WorkspaceIcon name={f.kind==="anomaly"||f.kind==="quality"?"warning":"bar"} width={14}/>{f.kind==="summary"?"Distribution":f.kind==="anomaly"?"IQR screening":"Data quality"}</span><strong>{f.title}</strong><p>{f.detail}</p>{f.question&&<button disabled={disabled} onClick={()=>onAsk(f.question!)}>Explore average <WorkspaceIcon name="arrow" width={13}/></button>}</div>)}</div>
  </section>;
}
