import type { ParsedCsv } from "./csv";
import { validatePlan, type AnalysisPlan, type Verification } from "./analysisPlan";
import { resolveColumn, clarificationText } from "./semanticSchema";

export type MemoryContext = { sourceTurnId:number; sourceQuestion:string; plan:AnalysisPlan };
type Turn = { id:number; question:string; stage:string; plan?:AnalysisPlan|null; verification?:Verification|null; result:unknown; reuse?:string };
export type MemoryResolution = {kind:"none"} | {kind:"clarify";message:string} | {kind:"plan";context:MemoryContext};
export const isMemoryQuestion = (question:string) => /^(?:same but|same again|repeat (?:that|the previous analysis))\b/i.test(question.trim());

/** Explicit, session-only transformations. Never infer a metric or silently discard filters. */
export function resolveMemory(question:string, data:ParsedCsv, turns:Turn[]):MemoryResolution {
  if (!isMemoryQuestion(question)) return {kind:"none"};
  const last=turns.at(-1);
  if (!last || last.stage!=="done" || !last.result || !last.plan || last.verification?.status!=="verified")
    return {kind:"clarify",message:"Start with a numerically verified aggregate before using a “same but” follow-up. I have not run a calculation."};
  const q=question.trim().replace(/[?.]$/,"").trim();
  const plan:AnalysisPlan={...last.plan,groupBy:[...last.plan.groupBy],filters:last.plan.filters.map(f=>({...f}))};
  const group=q.match(/^same but (?:grouped )?by (.+)$/i);
  const op=q.match(/^same but (total|sum|average|mean|minimum|maximum|min|max)$/i);
  if(group){
    const resolved=group[1].split(/\s*,\s*/).map(x=>resolveColumn(x,data));
    for(const item of resolved){
      if(item.kind==="clarify")return {kind:"clarify",message:clarificationText(item)};
      if(item.kind==="unknown")return {kind:"clarify",message:"Please specify an exact grouping column from the current dataset."};
    }
    plan.groupBy=resolved.flatMap(r=>r.kind==="resolved"?[r.column.name]:[]);
  } else if(/^same but overall$/i.test(q)){plan.groupBy=[];}
  else if(op){
    if(!plan.column)return {kind:"clarify",message:"The previous calculation has no metric column. Specify a new numeric metric."};
    const operations:Record<string,AnalysisPlan["operation"]>={total:"sum",sum:"sum",average:"avg",mean:"avg",minimum:"min",min:"min",maximum:"max",max:"max"};
    plan.operation=operations[op[1].toLowerCase()];
  } else if(!/^(?:same again|repeat (?:that|the previous analysis))$/i.test(q)){
    return {kind:"clarify",message:"Supported follow-ups: “same but by [column]”, “same but overall”, “same but average”, “same but total”, or “same again”. Previous filters are retained."};
  }
  try {return {kind:"plan",context:{sourceTurnId:last.id,sourceQuestion:last.question,plan:validatePlan(plan,data)}};}
  catch{return {kind:"clarify",message:"That change is incompatible with the previous plan or current schema. Please specify a complete question."};}
}
