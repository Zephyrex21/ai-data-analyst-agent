import {createRequire} from "node:module";
import {readFileSync,writeFileSync} from "node:fs";
import {planLocally as baseline} from "./baseline-local-planner.ts";
import {interpretLocalQuestion} from "../src/lib/localPlanner.ts";
import {compilePlan,verifyPlanResult} from "../src/lib/analysisPlan.ts";
import {planAnalysisGraph,executeAnalysisGraph} from "../src/lib/analysisGraph.ts";
const require=createRequire(import.meta.url),Papa=require("papaparse"),duckdb=require("@duckdb/duckdb-wasm/blocking");
const wine=Papa.parse(readFileSync(new URL("../sample-data/wine-chemistry.csv",import.meta.url),"utf8"),{header:true,skipEmptyLines:true}).data;
const numericColumns=["gross_revenue_usd","net_revenue_eur","units_sold","units_returned","temperature_c"];
const synthetic=[Object.fromEntries(numericColumns.map((k,i)=>[k,String(i+1)]))];
const datasets={wine:{fileName:"wine-chemistry.csv",columns:Object.keys(wine[0]).map(name=>({name,type:name==="cultivar"?"string":"number"})),rows:wine,totalRows:wine.length,warnings:[]},synthetic:{fileName:"ambiguity.csv",columns:numericColumns.map(name=>({name,type:"number"})),rows:synthetic,totalRows:synthetic.length,warnings:[]}};
const cases=JSON.parse(readFileSync(new URL("./ablation-gold.json",import.meta.url),"utf8"));
const db=await duckdb.createDuckDB({mvp:{mainModule:require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm")}},new duckdb.VoidLogger(),duckdb.NODE_RUNTIME);await db.instantiate();const conn=db.connect();
let current="";
function load(name){if(current===name)return;const d=datasets[name];db.registerFileText("ablation.csv",Papa.unparse({fields:d.columns.map(c=>c.name),data:d.rows}));conn.query("CREATE OR REPLACE TABLE data AS SELECT * FROM read_csv_auto('ablation.csv',header=true,sample_size=-1,all_varchar=true)");current=name;}
const query=async sql=>{const a=conn.query(sql),columns=a.schema.fields.map(c=>c.name);return {columns,rows:Array.from({length:a.numRows},(_,i)=>Object.fromEntries(columns.map((c,j)=>{const v=a.getChildAt(j).get(i);return [c,typeof v==="bigint"?Number(v):v];})))};};
const matrix=r=>r.rows.map(x=>r.columns.map(c=>x[c]));
const equal=(a,b)=>Array.isArray(a)&&Array.isArray(b)&&a.length===b.length&&a.every((row,i)=>row.length===b[i].length&&row.every((x,j)=>typeof x==="number"&&typeof b[i][j]==="number"?Math.abs(x-b[i][j])<=Math.max(1e-9,Math.abs(b[i][j])*1e-10):x===b[i][j]));
const variants=["exact_aggregate_only","semantic_aggregate_only","semantic_verified_graph"];
const results=[];
for(const c of cases){
 load(c.dataset);const data=datasets[c.dataset];
 for(const variant of variants){
  const start=performance.now();let observed=null,outcome="unsupported",nodes=0;
  try{
   if(variant==="semantic_verified_graph"){
    const p=planAnalysisGraph(c.question,data);
    if(p.kind==="clarify")observed="clarify";
    if(p.kind==="graph"){const o=await executeAnalysisGraph(p.graph,data,query);observed=matrix(o.result);nodes=o.evidence.length;}
   }else{
    const p=variant==="exact_aggregate_only"?{kind:"plan",plan:baseline(c.question,data)}:interpretLocalQuestion(c.question,data);
    if(p.kind==="clarify")observed="clarify";
    if(p.kind==="plan"&&p.plan){const actual=await query(compilePlan(p.plan,data));if(verifyPlanResult(p.plan,data,actual).status==="verified"){observed=matrix(actual);nodes=1;}}
   }
   outcome=(c.expected==="clarify"?observed==="clarify":equal(observed,c.expected))?"correct":observed===null?"unsupported":"incorrect";
  }catch{outcome="error";}
  results.push({id:c.id,category:c.category,variant,outcome,observed,expected:c.expected,nodes,ms:Math.round((performance.now()-start)*100)/100});
 }
}
const faults=[];
load("wine");
for(const c of cases.filter(c=>c.category==="exact").slice(0,6)){
 const graph=planAnalysisGraph(c.question,datasets.wine);
 if(graph.kind!=="graph")throw Error("Invalid fault case");
 const node=graph.graph.nodes[0],raw=await query(compilePlan(node.plan,datasets.wine));
 const corrupt={...raw,rows:raw.rows.map((r,i)=>i===0?{...r,[raw.columns[0]]:Number(r[raw.columns[0]])+1}:r)};
 let blocked=false;
 try{await executeAnalysisGraph(graph.graph,datasets.wine,async()=>corrupt);}catch{blocked=true;}
 faults.push({id:c.id,uncheckedWouldPublishWrong:!equal(matrix(corrupt),c.expected),verifiedBlocked:blocked});
}
conn.close();
const summary=Object.fromEntries(variants.map(v=>{const r=results.filter(x=>x.variant===v);return [v,{correct:r.filter(x=>x.outcome==="correct").length,incorrect:r.filter(x=>x.outcome==="incorrect").length,unsupported:r.filter(x=>x.outcome==="unsupported").length,errors:r.filter(x=>x.outcome==="error").length,total:r.length}];}));
const report={mode:"controlled_local_component_ablation",version:1,runAt:new Date().toISOString(),cases:cases.length,apiCalls:0,summary,faults,results};
console.log(JSON.stringify({...report,results:undefined},null,2));
if(process.env.BENCH_OUTPUT)writeFileSync(process.env.BENCH_OUTPUT,JSON.stringify(report,null,2)+"\n");
if(summary.semantic_verified_graph.correct!==cases.length||!faults.every(f=>f.verifiedBlocked&&f.uncheckedWouldPublishWrong))process.exitCode=1;
