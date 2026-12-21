import {createRequire} from "node:module";
import {writeFileSync,readFileSync} from "node:fs";
import {planLocally} from "../src/lib/localPlanner.ts";
import {compilePlan,verifyPlanResult} from "../src/lib/analysisPlan.ts";
import {datasets,accuracyCases} from "./accuracy-cases.mjs";
const require=createRequire(import.meta.url);
const duckdb=require("@duckdb/duckdb-wasm/blocking"),Papa=require("papaparse");
const db=await duckdb.createDuckDB({mvp:{mainModule:require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm")}},new duckdb.VoidLogger(),duckdb.NODE_RUNTIME);
await db.instantiate();const conn=db.connect();
const results=[];let current="";
const irisRows=Papa.parse(readFileSync(new URL("../sample-data/iris.csv",import.meta.url),"utf8"),{header:true,skipEmptyLines:true}).data;
datasets.iris={fileName:"iris.csv",columns:Object.keys(irisRows[0]).map(name=>({name,type:name==="species"?"string":"number"})),rows:irisRows,totalRows:irisRows.length,warnings:[]};
const irisCases=[
["row-count","How many rows?",[[150]]],["average","Average petal_length_cm",[[3.758]]],
["max","Maximum petal_length_cm",[[6.9]]],["min","Minimum petal_length_cm",[[1]]],
["group-average","Average petal_length_cm by species, highest to lowest",[["virginica",5.552],["versicolor",4.26],["setosa",1.462]]],
["threshold","Count rows where petal_length_cm > 5",[[42]]],
["count-distinct","Count distinct species",[[3]]],
["filter","Average petal_length_cm where species = 'setosa'",[[1.462]]]
].map(([category,question,expected])=>({id:"iris-"+category,dataset:"iris",category,question,expected}));

const equal=(a,b)=>a.length===b.length&&a.every((row,i)=>row.length===b[i].length&&row.every((x,j)=>typeof x==="number"&&typeof b[i][j]==="number"?Math.abs(x-b[i][j])<=Math.max(1e-9,Math.abs(b[i][j])*1e-10):x===b[i][j]));
try{
 for(const c of [...accuracyCases,...irisCases]){
  const data=datasets[c.dataset];if(current!==c.dataset){
    db.registerFileText("accuracy.csv",Papa.unparse({fields:data.columns.map(c=>c.name),data:data.rows}));
    conn.query("CREATE OR REPLACE TABLE data AS SELECT * FROM read_csv_auto('accuracy.csv',header=true,sample_size=-1)");
    current=c.dataset;
  }
  const t=performance.now();let plan,observed,verification,outcome="unsupported";
  try{
   plan=planLocally(c.question,data);
   if(plan){const arrow=conn.query(compilePlan(plan,data));const columns=arrow.schema.fields.map(f=>f.name);
    const rows=Array.from({length:arrow.numRows},(_,i)=>Object.fromEntries(columns.map((k,j)=>{const v=arrow.getChildAt(j).get(i);return [k,typeof v==="bigint"?Number(v):v];})));
    observed=rows.map(r=>columns.map(k=>r[k]));
    verification=verifyPlanResult(plan,data,{columns,rows});
    outcome=equal(observed,c.expected)&&verification.status==="verified"?"correct":"incorrect";
   }
  }catch(e){outcome="error";console.log(c.id,e.message);}
  results.push({...c,observed,verification:verification?.status,outcome,ms:Math.round((performance.now()-t)*100)/100});
  if(outcome!=="correct")console.log(c.id,outcome,"expected",c.expected,"observed",observed);
 }
}finally{conn.close();}
const n=results.filter(r=>r.outcome==="correct").length;
const report={version:1,mode:"local_language_to_sql_to_independent_verification",runAt:new Date().toISOString(),attempted:results.length,firstAttemptCorrect:n,correctedCorrect:n,accuracy:n/results.length,apiCalls:0,results};
console.log(JSON.stringify({...report,results:undefined},null,2));
if(process.env.BENCH_OUTPUT)writeFileSync(process.env.BENCH_OUTPUT,JSON.stringify(report,null,2)+"\n");
if(n!==results.length)process.exitCode=1;
