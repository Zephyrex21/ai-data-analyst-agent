import type { ParsedCsv } from "./csv";
import { compilePlan, evaluatePlan, verifyPlanResult, type AnalysisPlan } from "./analysisPlan.ts";
import { planLocally } from "./localPlanner.ts";
import type { QueryResult } from "./duckdb";

export type Relationship = { left:string; right:string; matched:number; total:number };
const quote=(v:string)=>'"'+v.replace(/"/g,'""')+'"';
const own=(r:Record<string,string>,c:string)=>Object.hasOwn(r,c)?r[c]:"";
const unique=(data:ParsedCsv,key:string)=>{
  const index=new Map<string,Record<string,string>>();
  for(const r of data.rows){const v=own(r,key);if(!v||!v.trim()||index.has(v))return null;index.set(v,r);}
  return index;
};
/** Inferred candidates, not declared foreign keys. Exact string matching prevents losing leading zeros. */
export function detectRelationships(left:ParsedCsv,right:ParsedCsv):Relationship[]{
  const normalize=(s:string)=>s.toLowerCase().replace(/[^a-z0-9]/g,"");
  const found:Relationship[]=[];
  for(const r of right.columns){
    const candidates=left.columns.filter(l=>normalize(l.name)===normalize(r.name)||normalize(r.name)==="id"&&normalize(l.name).endsWith("id"));
    if(!candidates.length)continue;
    const index=unique(right,r.name);if(!index)continue;
    for(const l of candidates){
      const matched=left.rows.reduce((n,row)=>n+Number(index.has(own(row,l.name))),0);
      if(matched)found.push({left:l.name,right:r.name,matched,total:left.rows.length});
    }
  }
  return found.sort((a,b)=>b.matched-a.matched||a.left.localeCompare(b.left)||a.right.localeCompare(b.right));
}
export function prepareJoin(left:ParsedCsv,right:ParsedCsv,relation:Pick<Relationship,"left"|"right">){
  if(!left.columns.some(c=>c.name===relation.left)||!right.columns.some(c=>c.name===relation.right))throw Error("Invalid key selection.");
  const index=unique(right,relation.right);if(!index)throw Error("Lookup key must be unique and non-blank. Many-to-many joins are not supported.");
  const names=new Set(left.columns.map(c=>c.name.toLowerCase()));
  const fields=right.columns.filter(c=>c.name!==relation.right).map(c=>{
    let name="lookup_"+c.name;while(names.has(name.toLowerCase()))name="lookup_"+name;names.add(name.toLowerCase());return {source:c.name,column:{...c,name}};
  });
  const columns=[...left.columns,...fields.map(f=>f.column)];
  if(columns.length>512||left.rows.length*columns.length>1_000_000)throw Error("Joined view exceeds the cell or column limit.");
  let matched=0;
  const rows=left.rows.map(row=>{
    const match=index.get(own(row,relation.left));if(match)matched++;
    return Object.fromEntries([...left.columns.map(c=>[c.name,own(row,c.name)]),...fields.map(f=>[f.column.name,match?own(match,f.source):""])]);
  });
  if(!matched)throw Error("No matching keys.");
  const sql="SELECT "+[...left.columns.map(c=>"l."+quote(c.name)),...fields.map(f=>"r."+quote(f.source)+" AS "+quote(f.column.name))].join(", ")+
    " FROM source_left l LEFT JOIN source_right r ON l."+quote(relation.left)+" = r."+quote(relation.right);
  return {data:{fileName:left.fileName+" + "+right.fileName,columns,rows,totalRows:rows.length,warnings:[]} satisfies ParsedCsv,sql,matched};
}
export type WorkflowPlan = {steps:{id:string;question:string;plan:AnalysisPlan}[];formula:"identity"|"share"|"difference"|"ratio"};
/** Bounded natural-language decomposition; unsupported questions are rejected, never guessed. */
export function planWorkflow(question:string,data:ParsedCsv):WorkflowPlan|null {
  const value=question.trim().replace(/\?$/,"");
  const m=value.match(/^(share|difference|ratio) of (.+?) (?:versus|divided by) (.+)$/i);
  const parts=m?[m[2],m[3]]:[value];
  const plans=parts.map(p=>planLocally(p,data));
  if(plans.some(p=>!p)||m&&plans.some(p=>p!.groupBy.length))return null;
  return {formula:m?m[1].toLowerCase() as WorkflowPlan["formula"]:"identity",steps:plans.map((p,i)=>({id:"step_"+(i+1),question:parts[i],plan:p!}))};
}
export async function executeWorkflow(workflow:WorkflowPlan,data:ParsedCsv,run:(sql:string)=>Promise<QueryResult>){
  const evidence=[];
  for(const step of workflow.steps){
    const sql=compilePlan(step.plan,data), started=performance.now();
    const result=await run(sql), verified=verifyPlanResult(step.plan,data,result);
    if(verified.status!=="verified")throw Error("Step "+step.id+" could not be independently verified. No conclusion published.");
    evidence.push({...step,sql,result,verification:verified,ms:Math.round(performance.now()-started)});
  }
  if(workflow.formula==="identity")return {evidence,result:evidence[0].result,conclusion:"The displayed result agrees with the independent calculation.",formulaSql:null};
  const inputs=evidence.map(e=>e.result.rows[0]?.[e.result.columns[0]]);
  if(inputs.some(v=>typeof v!=="number"||!Number.isFinite(v)))throw Error("Formula requires two non-null finite scalar values.");
  const [a,b]=inputs as number[];
  if(workflow.formula!=="difference"&&b===0)throw Error("The denominator is zero.");
  const independent=workflow.steps.map(s=>{const result=evaluatePlan(s.plan,data);return result.rows[0][result.columns[0]] as number;});
  const expected=workflow.formula==="difference"?independent[0]-independent[1]:independent[0]/independent[1]*(workflow.formula==="share"?100:1);
  const op=workflow.formula==="difference"?"-":"/";
  const sql=`SELECT (CAST(${a} AS DOUBLE) ${op} CAST(${b} AS DOUBLE))${workflow.formula==="share"?" * 100":""} AS result`;
  const result=await run(sql),observed=result.rows[0]?.result;
  if(typeof observed!=="number"||!Number.isFinite(expected)||Math.abs(observed-expected)>Math.max(1e-9,Math.abs(expected)*1e-10))throw Error("Final calculation did not verify.");
  return {evidence,result,formulaSql:sql,conclusion:`${workflow.formula==="share"?"Percentage":workflow.formula==="difference"?"Difference":"Ratio"} = ${observed.toLocaleString("en-US",{maximumFractionDigits:6})}${workflow.formula==="share"?"%":""}, calculated from verified steps 1 and 2.`};
}
