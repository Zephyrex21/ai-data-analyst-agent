import type { ParsedCsv } from "./csv";
import { interpretLocalQuestion } from "./localPlanner";
import { describeColumn, detectOutliers } from "./advancedAnalysis";
export type Finding={kind:"quality"|"anomaly"|"summary";column:string;title:string;detail:string;question?:string};
/** Bounded full-column screening, not extrapolation from samples. Skip large datasets instead of blocking the UI. */
export function discoverInsights(data:ParsedCsv):{findings:Finding[];scope:string} {
  const selected=data.columns.filter(c=>c.type==="number").slice(0,4);
  if(data.rows.length>25000)return {findings:[],scope:"Automatic screening is limited to 25,000 rows. Use Advanced Analysis for this dataset."};
  const findings:Finding[]=[];
  for(const column of selected){
    try {
      const s=describeColumn(data,column.name);
      if(s.missing+s.invalid>0)findings.push({kind:"quality",column:column.name,title:column.name+" has incomplete measurements",detail:`${s.missing} missing · ${s.invalid} invalid of ${data.rows.length} records.`});
      const outliers=detectOutliers(data,s);
      if(outliers.count)findings.push({kind:"anomaly",column:column.name,title:column.name+" has unusual observations",detail:`${outliers.count} of ${s.count} valid values outside the 1.5×IQR fences [${outliers.lower}, ${outliers.upper}]. Review, not proof of errors.`});
      else if(s.count && s.min!==null && s.max!==null){
        const question="average "+column.name, interpreted=interpretLocalQuestion(question,data);
        const safe=interpreted.kind==="plan"&&interpreted.plan.operation==="avg"&&interpreted.plan.column===column.name&&!interpreted.plan.groupBy.length&&!interpreted.plan.filters.length;
        findings.push({kind:"summary",column:column.name,title:column.name+" range",detail:`${s.min} to ${s.max} across ${s.count} valid measurements.`,...(safe?{question}:{})});
      }
    }catch {findings.push({kind:"quality",column:column.name,title:column.name+" could not be profiled",detail:"Numeric range exceeded the supported computation."});}
  }
  return {findings:findings.sort((a,b)=>({anomaly:0,quality:1,summary:2}[a.kind]-{anomaly:0,quality:1,summary:2}[b.kind])).slice(0,4),scope:`Scanned ${selected.length} of ${data.columns.filter(c=>c.type==="number").length} numeric columns · all ${data.rows.length} records · local, no API`};
}
