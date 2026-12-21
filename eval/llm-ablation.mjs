// Opt-in same-model comparison using public synthetic rows only. Never uses
// deployed shared keys. Set an explicit request budget and personal GROQ_API_KEY.
import {createRequire} from "node:module";
import {writeFileSync} from "node:fs";
import {validateSql} from "../src/lib/sqlValidator.ts";
import {compilePlan,validatePlan,verifyPlanResult} from "../src/lib/analysisPlan.ts";
const fixtures={fileName:"synthetic.csv",columns:[{name:"segment",type:"string"},{name:"revenue",type:"number"},{name:"units",type:"number"}],rows:[{segment:"A",revenue:"12.50",units:"3"},{segment:"B",revenue:"20",units:"4"},{segment:"A",revenue:"7.50",units:"2"},{segment:"C",revenue:"",units:"1"}],totalRows:4,warnings:[]};
const cases=[
 {id:"sum",question:"What is the total revenue?",gold:[[40]]},
 {id:"filter",question:"What is the average revenue for segment A?",gold:[[10]]},
 {id:"count",question:"How many rows have non-missing revenue?",gold:[[3]]},
 {id:"min",question:"What is the minimum units value?",gold:[[1]]}
];
if(process.argv.includes("--dry-run")){console.log("Dry run: "+cases.length+" cases; 3–4 requests per case; no API calls.");process.exit(0);}
if(process.env.BENCH_LIVE!=="1"||!process.env.GROQ_API_KEY)throw Error("Opt in with BENCH_LIVE=1 and a personal GROQ_API_KEY. Do not use the shared production key.");
const limit=Number(process.env.BENCH_LIMIT),budget=Number(process.env.BENCH_BUDGET);
if(!Number.isInteger(limit)||limit<1||limit>cases.length||!Number.isInteger(budget)||budget<3*limit||budget>4*limit)throw Error("Set BENCH_LIMIT=1..4 and BENCH_BUDGET between 3× and 4× the limit.");
const model=process.env.BENCH_MODEL||"openai/gpt-oss-120b";
const require=createRequire(import.meta.url),duckdb=require("@duckdb/duckdb-wasm/blocking"),Papa=require("papaparse");
const db=await duckdb.createDuckDB({mvp:{mainModule:require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm")}},new duckdb.VoidLogger(),duckdb.NODE_RUNTIME);await db.instantiate();const conn=db.connect();
db.registerFileText("synthetic.csv",Papa.unparse({fields:fixtures.columns.map(c=>c.name),data:fixtures.rows}));
conn.query("CREATE TABLE data AS SELECT * FROM read_csv_auto('synthetic.csv',header=true,sample_size=-1)");
conn.query("SET enable_external_access=false");
const execute=sql=>{const a=conn.query(sql),columns=a.schema.fields.map(c=>c.name);return {columns,rows:Array.from({length:a.numRows},(_,i)=>Object.fromEntries(columns.map((c,j)=>{const v=a.getChildAt(j).get(i);return [c,typeof v==="bigint"?Number(v):v];})))};};
const matrix=r=>r.rows.map(row=>r.columns.map(c=>row[c]));
const equal=(a,b)=>Array.isArray(a)&&a.length===b.length&&a.every((r,i)=>Array.isArray(r)&&r.length===b[i].length&&r.every((v,j)=>typeof v==="number"&&typeof b[i][j]==="number"?Math.abs(v-b[i][j])<=1e-9:v===b[i][j]));
const context="Schema: "+JSON.stringify(fixtures.columns)+"\nComplete public synthetic rows: "+JSON.stringify(fixtures.rows)+"\nEmpty cells represent NULL. The table name is data.";
let requests=0,stopped=false;
const records=[];
async function call(prompt,question){
 if(stopped||requests>=budget)return {status:"budget_or_rate_limit"};
 if(requests)await new Promise(r=>setTimeout(r,3200));
 requests++;const start=performance.now();
 try{
 const res=await fetch("https://api.groq.com/openai/v1/chat/completions",{method:"POST",signal:AbortSignal.timeout(20000),headers:{"Content-Type":"application/json",Authorization:"Bearer "+process.env.GROQ_API_KEY},body:JSON.stringify({model,temperature:0,max_tokens:1024,reasoning_effort:"low",reasoning_format:"hidden",response_format:{type:"json_object"},messages:[{role:"system",content:prompt},{role:"user",content:context+"\nQuestion: "+question}]})});
 const ms=Math.round(performance.now()-start);
 if(res.status===429)stopped=true;
 if(!res.ok)return {status:"api_error",httpStatus:res.status,ms};
 const data=await res.json(),usage={inputTokens:data.usage?.prompt_tokens??null,outputTokens:data.usage?.completion_tokens??null};
 try{return {status:"ok",body:JSON.parse(data.choices[0].message.content),ms,...usage};}catch{return {status:"format_error",ms,...usage};}
 }catch{return {status:"network_error",ms:Math.round(performance.now()-start)};}
}
const promptPlan='Return only a JSON object {"plan":{"version":1,"operation":"sum|avg|min|max|count|count_distinct|count_rows","column":"column name (omit for count_rows)","groupBy":[],"filters":[{"column":"column","op":"eq|ne|gt|gte|lt|lte|is_null|not_null","value":"omit for null checks"}],"sort":"desc","limit":5000}}. Use only actual schema columns; filters may be empty. Return one metric.';
function evaluate(resp,variant){
 if(resp.status!=="ok")return {outcome:resp.status};
 try{
 if(variant==="direct")return {outcome:"answered",observed:resp.body.values};
 if(variant==="sql"){const validation=validateSql(String(resp.body.sql??""),fixtures);if(!validation.valid)return {outcome:"invalid_sql"};return {outcome:"answered",observed:matrix(execute(validation.sql))};}
 const p=validatePlan(resp.body.plan,fixtures),result=execute(compilePlan(p,fixtures));
 return {outcome:"answered",observed:matrix(result),verification:verifyPlanResult(p,fixtures,result).status};
 }catch{return {outcome:"invalid_or_execution_failure"};}
}
try{
 for(const [index,c] of cases.slice(0,limit).entries()){
  if(stopped)break;
  const prompts=[["direct",'Return only JSON {"values":[[number]]} or a matrix of answer cells. Calculate from the provided rows without tools.'],["sql",'Return only JSON {"sql":"SELECT ... FROM data"}. Write a single read-only aggregate SQL query.'],["plan",promptPlan]];
  for(const [variant,prompt] of prompts){
   const response=await call(prompt,c.question),first=evaluate(response,variant);
   const entry={id:c.id,variant,first,firstCorrect:first.outcome==="answered"&&equal(first.observed,c.gold),response:{...response,body:undefined}};
   records.push(entry);
   if(variant==="plan"){
    // Trigger correction solely from technical failure, never the gold answer. The same
    // first plan is reused for verification, so no extra call is needed for that ablation.
    let final=first,correction=null;
    if((["format_error","invalid_or_execution_failure"].includes(first.outcome)||first.verification==="mismatch")&&!stopped&&requests+3*(limit-index-1)<budget){
     correction=await call(promptPlan+" The previous response failed format, schema, execution or numerical verification. Return a valid plan.",c.question);
     final=evaluate(correction,"plan");
    }
    records.push({id:c.id,variant:"plan_corrected",first,final,correct:final.outcome==="answered"&&equal(final.observed,c.gold),correction:correction?{...correction,body:undefined}:null});
    records.push({id:c.id,variant:"plan_verified",final,correct:final.outcome==="answered"&&final.verification==="verified"&&equal(final.observed,c.gold),published:final.verification==="verified"});
   }
  }
 }
}finally{conn.close();}
const report={mode:"same_model_live_ablation",model,requestedCases:limit,requests,budget,stopped,records};
console.log(JSON.stringify(report,null,2));
if(process.env.BENCH_OUTPUT)writeFileSync(process.env.BENCH_OUTPUT,JSON.stringify(report,null,2)+"\n");
