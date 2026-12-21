import type { ParsedCsv } from "./csv";
import type { QueryResult } from "./duckdb";
import {compilePlan,evaluatePlan,validatePlan,verifyPlanResult,type AnalysisPlan} from "./analysisPlan.ts";
import {interpretLocalQuestion} from "./localPlanner.ts";
import {resolveColumn,clarificationText} from "./semanticSchema.ts";

const formulas=["add","difference","product","ratio","share","percent_change"] as const;
type Formula=typeof formulas[number];
type AggregateNode={id:string;kind:"aggregate";question:string;plan:AnalysisPlan};
type FormulaNode={id:string;kind:"formula";operation:Formula;inputs:[string,string];question:string};
type ThresholdNode={id:string;kind:"threshold";column:string;comparison:"gt"|"lt";input:string;question:string};
export type GraphNode=AggregateNode|FormulaNode|ThresholdNode;
export type AnalysisGraph={version:1;nodes:GraphNode[];output:string};
export type GraphInterpretation={kind:"graph";graph:AnalysisGraph}|{kind:"clarify"|"unsupported";message:string};
const MAX_NODES=12,MAX_DEPTH=6;
const thresholdQuestion=/^(how many (?:rows|records)|what percentage of (?:rows|records)) (?:have|where) (.+?) (?:is )?(above|below) (?:its |the )?average\??$/i;
export function isGraphQuestion(question:string){
  const q=question.trim();
  return /^(?:add|difference|product|ratio|share|percent_change|count_above|count_below)\s*\(/i.test(q)||/^(?:share|difference|ratio) of .+ (?:versus|divided by) .+/i.test(q)||thresholdQuestion.test(q);
}
const deps=(n:GraphNode)=>n.kind==="formula"?n.inputs:n.kind==="threshold"?[n.input]:[];
const scalar=(r:QueryResult)=>{
  const v=r.rows[0]?.[r.columns[0]];
  if(r.rows.length!==1||r.columns.length!==1||typeof v!=="number"||!Number.isFinite(v))throw Error("Dependent step requires exactly one finite numeric scalar.");
  return v;
};
/** Split at the outermost delimiter, ignoring quoted literals and nested calls. */
function splitArgs(s:string):string[] {
  let depth=0,quote="",start=0;const fields:string[]=[];
  for(let i=0;i<s.length;i++){
    const c=s[i];
    if(quote){if(c===quote){if(s[i+1]===quote)i++;else quote="";}continue;}
    if(c==="'"||c==='"'||c==="`"){quote=c;continue;}
    if(c==="(")depth++;else if(c===")"){if(--depth<0)throw Error("Unbalanced expression.");}
    else if(c===","&&depth===0){fields.push(s.slice(start,i).trim());start=i+1;}
  }
  if(depth!==0||quote)throw Error("Unbalanced expression.");
  fields.push(s.slice(start).trim());return fields;
}
/** Compile a bounded, schema-aware expression into a deduplicated dependency graph. */
export function planAnalysisGraph(question:string,data:ParsedCsv):GraphInterpretation {
  if(!question.trim()||question.length>2000)return {kind:"unsupported",message:"Enter a question of at most 2,000 characters."};
  const nodes:GraphNode[]=[],seen=new Map<string,string>();
  let clarification="";
  function add(n:GraphNode,key:string){const old=seen.get(key);if(old)return old;if(nodes.length>=MAX_NODES)throw Error("Workflow exceeds 12 nodes.");nodes.push(n);seen.set(key,n.id);return n.id;}
  const next=()=>`step_${nodes.length+1}`;
  function visit(raw:string,depth:number):string {
    if(depth>MAX_DEPTH)throw Error("Workflow nesting exceeds six levels.");
    const q=raw.trim().replace(/\?$/,"").trim();
    const natural=q.match(thresholdQuestion);
    if(natural){
      const resolved=resolveColumn(natural[2],data);
      if(resolved.kind==="clarify"){clarification=clarificationText(resolved);throw Error(clarification);}
      if(resolved.kind!=="resolved"||resolved.column.type!=="number")throw Error("Select a numeric column for comparison with its average.");
      const column=resolved.column.name;
      const input=visit("average "+column,depth+1);
      const comparison=natural[3].toLowerCase()==="above"?"gt":"lt";
      const count=add({id:next(),kind:"threshold",column,comparison,input,question:q},JSON.stringify([comparison,column,input]));
      if(natural[1].toLowerCase().startsWith("how many"))return count;
      const total=visit("count rows",depth+1);
      return add({id:next(),kind:"formula",operation:"share",inputs:[count,total],question:q},JSON.stringify(["share",count,total]));
    }
    const call=q.match(/^([a-z_]+)\s*\(([\s\S]*)\)$/i);
    const old=q.match(/^(share|difference|ratio) of (.+?) (?:versus|divided by) (.+)$/i);
    const op=(call?.[1]??old?.[1])?.toLowerCase();
    if(op){
      const args=call?splitArgs(call[2]):[old![2],old![3]];
      if(args.length!==2||args.some(x=>!x))throw Error("Each analytical function requires two arguments.");
      if(op==="count_above"||op==="count_below"){
        const resolved=resolveColumn(args[0],data);
        if(resolved.kind==="clarify"){clarification=clarificationText(resolved);throw Error(clarification);}
        if(resolved.kind!=="resolved"||resolved.column.type!=="number")throw Error("Threshold counting needs an exact numeric column.");
        const input=visit(args[1],depth+1);
        const comparison=op==="count_above"?"gt":"lt";
        const column=resolved.column.name;
        return add({id:next(),kind:"threshold",column,comparison,input,question:q},JSON.stringify([op,column,input]));
      }
      if(!formulas.includes(op as Formula))throw Error("Unsupported analytical function.");
      const a=visit(args[0],depth+1),b=visit(args[1],depth+1);
      return add({id:next(),kind:"formula",operation:op as Formula,inputs:[a,b],question:q},JSON.stringify([op,a,b]));
    }
    const result=interpretLocalQuestion(q,data);
    if(result.kind==="clarify"){clarification=result.message;throw Error(clarification);}
    if(result.kind!=="plan")throw Error("Unsupported analytical wording. Use an exact column name and one of the examples.");
    if(depth&&result.plan.groupBy.length)throw Error("A dependent expression must return a scalar, not grouped rows.");
    return add({id:next(),kind:"aggregate",plan:result.plan,question:q},JSON.stringify(result.plan));
  }
  try{return {kind:"graph",graph:{version:1,nodes,output:visit(question,0)}};}
  catch(e){return {kind:clarification?"clarify":"unsupported",message:clarification||(e instanceof Error?e.message:"Invalid workflow.")};}
}
/** Validate graph topology and all operations before any execution; topological order
 * is computed from edges, not assumed from model/user-supplied node order. */
export function orderGraph(graph:AnalysisGraph,data:ParsedCsv):GraphNode[]{
  if(graph.version!==1||!Array.isArray(graph.nodes)||!graph.nodes.length||graph.nodes.length>MAX_NODES)throw Error("Invalid graph size or version.");
  const byId=new Map<string,GraphNode>();
  for(const n of graph.nodes){
    if(!n||typeof n.id!=="string"||!/^step_[1-9]\d{0,2}$/.test(n.id)||byId.has(n.id)||typeof n.question!=="string"||n.question.length>2000)throw Error("Invalid or duplicate node.");
    if(n.kind==="aggregate")validatePlan(n.plan,data);
    else if(n.kind==="formula"){if(!formulas.includes(n.operation)||!Array.isArray(n.inputs)||n.inputs.length!==2)throw Error("Invalid formula node.");}
    else if(n.kind==="threshold"){if(!data.columns.some(c=>c.name===n.column&&c.type==="number")||!["gt","lt"].includes(n.comparison))throw Error("Invalid threshold node.");}
    else throw Error("Unknown node type.");
    byId.set(n.id,n);
  }
  const active=new Set<string>(),ready=new Set<string>(),ordered:GraphNode[]=[];
  function walk(id:string,depth:number){
    if(depth>MAX_DEPTH)throw Error("Graph depth exceeded.");
    if(active.has(id))throw Error("Dependency cycle detected.");
    const node=byId.get(id);if(!node)throw Error("Missing dependency: "+id);
    if(ready.has(id))return;
    active.add(id);
    for(const d of deps(node)){
      const source=byId.get(d);
      if(source?.kind==="aggregate"&&source.plan.groupBy.length)throw Error("Grouped result cannot be a scalar dependency.");
      walk(d,depth+1);
    }
    active.delete(id);ready.add(id);ordered.push(node);
  }
  walk(graph.output,0);
  if(ordered.length!==graph.nodes.length)throw Error("Unreachable graph nodes.");
  return ordered;
}
function calculate(op:Formula,a:number,b:number){
  if((op==="ratio"||op==="share"||op==="percent_change")&&b===0)throw Error("The denominator is zero.");
  const v=op==="add"?a+b:op==="difference"?a-b:op==="product"?a*b:op==="ratio"?a/b:op==="share"?a/b*100:(a-b)/Math.abs(b)*100;
  if(!Number.isFinite(v))throw Error("Formula exceeds finite numeric range.");return v;
}
function formulaSql(op:Formula,a:number,b:number){
  calculate(op,a,b);
  const A=`CAST(${a} AS DOUBLE)`,B=`CAST(${b} AS DOUBLE)`;
  const expression=op==="add"?`${A} + ${B}`:op==="difference"?`${A} - ${B}`:op==="product"?`${A} * ${B}`:op==="ratio"?`${A} / ${B}`:op==="share"?`${A} / ${B} * 100`:`(${A} - ${B}) / ABS(${B}) * 100`;
  return "SELECT "+expression+" AS result";
}
type Evidence={id:string;question:string;kind:GraphNode["kind"];dependencies:string[];sql:string;result:QueryResult;ms:number;verification:string};
export async function executeAnalysisGraph(graph:AnalysisGraph,data:ParsedCsv,run:(sql:string)=>Promise<QueryResult>){
  const ordered=orderGraph(graph,data),observed=new Map<string,QueryResult>(),independent=new Map<string,QueryResult>(),evidence:Evidence[]=[];
  for(const node of ordered){
    const started=performance.now();let sql:string,result:QueryResult,expected:QueryResult;
    if(node.kind==="formula"){
      const [a,b]=node.inputs.map(id=>scalar(observed.get(id)!));
      const [x,y]=node.inputs.map(id=>scalar(independent.get(id)!));
      sql=formulaSql(node.operation,a,b);result=await run(sql);
      const v=calculate(node.operation,x,y),actual=scalar(result);
      if(result.columns[0]!=="result")throw Error("Unexpected formula result shape.");
      if(Math.abs(actual-v)>Math.max(1e-9,Math.abs(v)*1e-10))throw Error("Final calculation did not verify at "+node.id+".");
      expected={columns:["result"],rows:[{result:v}]};
    }else{
      const make=(value:number):AnalysisPlan=>({version:1,operation:"count_rows",groupBy:[],filters:[{column:(node as ThresholdNode).column,op:(node as ThresholdNode).comparison,value}],sort:"desc",limit:5000});
      const plan=node.kind==="aggregate"?node.plan:make(scalar(observed.get(node.input)!));
      const independentPlan=node.kind==="aggregate"?node.plan:make(scalar(independent.get(node.input)!));
      sql=compilePlan(plan,data);result=await run(sql);
      const verification=verifyPlanResult(independentPlan,data,result);
      if(verification.status!=="verified")throw Error("Step "+node.id+" could not be independently verified. No conclusion published.");
      expected=evaluatePlan(independentPlan,data);
    }
    observed.set(node.id,result);independent.set(node.id,expected);
    evidence.push({id:node.id,question:node.question,kind:node.kind,dependencies:deps(node),sql,result,ms:Math.round(performance.now()-started),verification:"verified"});
  }
  const final=ordered.at(-1)!,result=observed.get(graph.output)!;
  const label=final.kind==="formula"?({share:"Percentage",ratio:"Ratio",difference:"Difference",add:"Sum",product:"Product",percent_change:"Percentage change"}[final.operation]):"Count";
  const suffix=final.kind==="formula"&&["share","percent_change"].includes(final.operation)?"%":"";
  const conclusion=final.kind==="aggregate"?"The displayed result agrees with the independent calculation.":`${label} = ${scalar(result).toLocaleString("en-US",{maximumFractionDigits:6})}${suffix}, calculated from verified dependencies.`;
  return {graph,evidence,result,conclusion,formulaSql:final.kind==="formula"?evidence.at(-1)!.sql:null};
}

export type GraphExecution = Awaited<ReturnType<typeof executeAnalysisGraph>>;
