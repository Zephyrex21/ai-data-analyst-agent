import type { AnalysisPlan } from "./analysisPlan";
import type { QueryResult } from "./duckdb";
import { chartNumber, type ChartSpec } from "./chartSelection";
import { formatDisplayValue } from "./formatValue";

/** Display-only labels. Raw column identities stay intact in exports and execution. */
export function readableLabel(name:string) {
  const aliases:Record<string,string>={sum:"Total",avg:"Average",min:"Minimum",max:"Maximum",count:"Count",count_rows:"Row count",count_distinct:"Distinct count"};
  if(Object.hasOwn(aliases,name))return aliases[name];
  return name.replace(/_/g," ").replace(/^./,c=>c.toUpperCase());
}
export function planMetricLabel(plan:AnalysisPlan|null|undefined) {
  if(!plan)return undefined;
  const operation:Record<AnalysisPlan["operation"],string>={count_rows:"Row count",count:"Count of",count_distinct:"Distinct count of",sum:"Total",avg:"Average",min:"Minimum",max:"Maximum"};
  return operation[plan.operation]+(plan.column?" "+plan.column.replace(/_/g," "):"");
}
export function planScope(plan:AnalysisPlan|null|undefined) {
  if(!plan?.filters.length)return undefined;
  const op={eq:"=",ne:"≠",gt:">",gte:"≥",lt:"<",lte:"≤",is_null:"is missing",not_null:"is not missing"};
  return plan.filters.map(f=>readableLabel(f.column)+" "+op[f.op]+(f.value===undefined?"":" "+String(f.value))).join(" · ");
}
/** A descriptive finding limited to the actual returned rows, never an inferred business claim. */
export function resultFinding(result:QueryResult,spec:ChartSpec|null,metric?:string) {
  if(!spec||result.rows.length<2||spec.type==="line")return null;
  let best:number|null=null,labels:string[]=[];
  for(const row of result.rows){
    const value=chartNumber(row[spec.valueKey]);
    if(value===null||row[spec.labelKey]==null)continue;
    const label=String(row[spec.labelKey]);
    if(best===null||value>best){best=value;labels=[label];}
    else if(value===best)labels.push(label);
  }
  if(best===null||!labels.length)return null;
  const distinct=[...new Set(labels)];
  const subject=distinct.slice(0,3).join(", ")+(distinct.length>3?` and ${distinct.length-3} others`:"");
  return `${subject} ${distinct.length>1?"tie for":"has"} the highest returned ${(metric??readableLabel(spec.valueKey)).toLowerCase()}: ${formatDisplayValue(best)}.`;
}
