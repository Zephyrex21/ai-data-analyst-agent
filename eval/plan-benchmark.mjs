// Node >=24. Offline by default. Live mode uses the actual deployed API with
// synthetic schemas only, one request per case, no retries or result captions.
import {createRequire} from "node:module";
import {writeFileSync} from "node:fs";
import assert from "node:assert/strict";
import {compilePlan,validatePlan,evaluatePlan,verifyPlanResult} from "../src/lib/analysisPlan.ts";
import {cases,fixtures} from "./plan-cases.mjs";
const require=createRequire(import.meta.url);
const duckdb=require("@duckdb/duckdb-wasm/blocking"),Papa=require("papaparse");
const live=process.argv.includes("--live");
const limit=live?Number(process.env.BENCH_LIMIT):cases.length;
if(!Number.isInteger(limit)||limit<1||limit>cases.length)throw Error("Set BENCH_LIMIT=1.."+cases.length+" for live mode.");
const base=process.env.BENCH_URL||"https://ai-data-analyst-agent-one.vercel.app";
const provider=process.env.BENCH_PROVIDER||"groq";
const db=await duckdb.createDuckDB({mvp:{mainModule:require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm")}},new duckdb.VoidLogger(),duckdb.NODE_RUNTIME);
await db.instantiate();
const conn=db.connect();
const normalize=value=>typeof value==="bigint"?Number(value):value;
const matrix=result=>result.rows.map(row=>result.columns.map(c=>normalize(row[c])));
const equal=(a,b)=>a.length===b.length&&a.every((row,i)=>row.length===b[i].length&&row.every((v,j)=>typeof v==="number"&&typeof b[i][j]==="number"?Math.abs(v-b[i][j])<=Math.max(1e-9,Math.abs(b[i][j])*1e-10):v===b[i][j]));
function execute(plan,fixture){
  const sql=compilePlan(plan,fixture);
  const arrow=conn.query(sql);
  const columns=arrow.schema.fields.map(f=>f.name);
  const rows=Array.from({length:arrow.numRows},(_,i)=>Object.fromEntries(columns.map((c,j)=>[c,normalize(arrow.getChildAt(j).get(i))])));
  return {columns,rows};
}
let current="",results=[];
try {
  for(const c of cases.slice(0,limit)){
    const fixture=fixtures[c.fixture];
    if(current!==c.fixture){
      db.registerFileText("benchmark.csv",Papa.unparse({fields:fixture.columns.map(col=>col.name),data:fixture.rows}));
      conn.query("CREATE OR REPLACE TABLE data AS SELECT * FROM read_csv_auto('benchmark.csv',header=true,sample_size=-1)");
      current=c.fixture;
    }
    const started=performance.now();
    let plan=c.plan,actualProvider=null,planSource=null;
    try {
      if(live){
        const schemaDescription="Table name: data\nColumns:\n"+fixture.columns.map(col=>"  - "+col.name+" ("+col.type+")").join("\n")+"\nSample values withheld by privacy setting.";
        const res=await fetch(new URL("/api/generate-query",base),{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({question:c.question,schemaDescription,previousAttempt:null,history:[],provider,planVersion:1}),signal:AbortSignal.timeout(55000)});
        if(!res.ok){results.push({id:c.id,outcome:"api_error",httpStatus:res.status,ms:Math.round(performance.now()-started)});console.log(c.id,"api_error",res.status);if(res.status===429)break;continue;}
        const json=await res.json();actualProvider=json.provider??null;
        if(json.engine!=="sql"||!json.plan){results.push({id:c.id,outcome:"no_plan",actualProvider,ms:Math.round(performance.now()-started)});console.log(c.id,"no_plan");continue;}
        plan=validatePlan(json.plan,fixture);planSource=json.planSource??"model";
      }
      const result=execute(plan,fixture),verification=verifyPlanResult(plan,fixture,result);
      const correct=equal(matrix(result),c.gold);
      // Gold-plan offline check also ensures the independent implementation matches expected values.
      if(!live){assert.ok(equal(matrix(evaluatePlan(plan,fixture)),c.gold),c.id+" independent gold");assert.ok(correct&&verification.status==="verified",c.id+" execution gold");}
      results.push({id:c.id,outcome:correct&&verification.status==="verified"?"correct":"incorrect",actualProvider,planSource,verification:verification.status,plan,expected:c.gold,observed:matrix(result),ms:Math.round(performance.now()-started)});
      console.log(c.id,results.at(-1).outcome,verification.status);
    }catch(error){
      if(!live)throw error;
      results.push({id:c.id,outcome:"error",actualProvider,ms:Math.round(performance.now()-started)});console.log(c.id,"error",error.name);
    }
    if(live)await new Promise(resolve=>setTimeout(resolve,3100));
  }
}finally{conn.close();}
const correct=results.filter(r=>r.outcome==="correct").length;
const report={version:1,mode:live?"live_model":"offline_gold_plan",...(live?{endpoint:base,requestedProvider:provider}:{}),runAt:new Date().toISOString(),suiteSize:cases.length,requestedCases:limit,nativePlans:results.filter(r=>r.planSource==="model").length,recoveredPlans:results.filter(r=>r.planSource==="sql_recovery").length,attempted:results.length,correct,accuracyOverAttempted:results.length?correct/results.length:null,results};
console.log(JSON.stringify({...report,results:undefined},null,2));
if(process.env.BENCH_OUTPUT)writeFileSync(process.env.BENCH_OUTPUT,JSON.stringify(report,null,2)+"\n");
