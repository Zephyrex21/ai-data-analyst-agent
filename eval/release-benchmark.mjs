// Independently generated gold, real DuckDB-WASM, no provider calls.
import {createRequire} from "node:module";
import {readFileSync,writeFileSync} from "node:fs";
import {buildParsedTable} from "../src/lib/csv.ts";
import {planLocally} from "../src/lib/localPlanner.ts";
import {compilePlan,verifyPlanResult} from "../src/lib/analysisPlan.ts";
import {prepareJoin} from "../src/lib/relationalAnalysis.ts";
import {planAnalysisGraph,executeAnalysisGraph} from "../src/lib/analysisGraph.ts";
import {analyzeTimeSeries,describeColumn,detectOutliers} from "../src/lib/advancedAnalysis.ts";
const require=createRequire(import.meta.url),duckdb=require("@duckdb/duckdb-wasm/blocking"),Papa=require("papaparse");
const gold=JSON.parse(readFileSync(new URL("./release-gold.json",import.meta.url),"utf8"));
const fromRows=(name,rows)=>buildParsedTable(name,Object.keys(rows[0]),rows);
const fromCsv=path=>fromRows(path,Papa.parse(readFileSync(new URL("../"+path,import.meta.url),"utf8"),{header:true,skipEmptyLines:true}).data);
const datasets={wine:fromCsv("sample-data/wine-chemistry.csv"),sales:fromCsv("public/sample-sales-data.csv")};
const db=await duckdb.createDuckDB({mvp:{mainModule:require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm")}},new duckdb.VoidLogger(),duckdb.NODE_RUNTIME);
await db.instantiate();const conn=db.connect();
function load(name,data){
 const path=name+".csv";db.registerFileText(path,Papa.unparse({fields:data.columns.map(c=>c.name),data:data.rows.map(r=>data.columns.map(c=>r[c.name]))}));
 conn.query(`CREATE OR REPLACE TABLE ${name} AS SELECT * FROM read_csv_auto('${path}',header=true,all_varchar=true)`);
}
function run(sql){const a=conn.query(sql),columns=a.schema.fields.map(f=>f.name);return {columns,rows:Array.from({length:a.numRows},(_,i)=>Object.fromEntries(columns.map((k,j)=>{const v=a.getChildAt(j).get(i);return [k,typeof v==="bigint"?Number(v):v]})))}}
const matrix=r=>r.rows.map(row=>r.columns.map(c=>row[c]));
const equal=(a,b)=>Array.isArray(a)&&Array.isArray(b)?a.length===b.length&&a.every((v,i)=>equal(v,b[i])):typeof a==="number"&&typeof b==="number"?Math.abs(a-b)<=Math.max(1e-8,Math.abs(b)*1e-10):a===b;
const results=[];
async function check(name,expected,fn){const t=performance.now();try{const observed=await fn();results.push({name,expected,observed,correct:equal(observed,expected),ms:+(performance.now()-t).toFixed(2)});}catch(e){results.push({name,expected,error:String(e),correct:false,ms:+(performance.now()-t).toFixed(2)});}}
try{
 let current;
 for(const c of gold.cases){
  const d=datasets[c.dataset];if(current!==c.dataset){load("data",d);current=c.dataset;}
  await check(c.dataset+": "+c.question,c.expected,()=>{const p=planLocally(c.question,d);if(!p)throw Error("Unsupported");const r=run(compilePlan(p,d));if(verifyPlanResult(p,d,r).status!=="verified")throw Error("Not independently verified");return matrix(r);});
 }
 conn.query("DROP TABLE data");const orders=fromRows("orders.csv",gold.orders),customers=fromRows("customers.csv",gold.customers);
 load("source_left",orders);load("source_right",customers);
 const joined=prepareJoin(orders,customers,{left:"customer_id",right:"customer_id"});
 conn.query("CREATE VIEW data AS "+joined.sql);
 await check("Customer segment share, including unmatched primary row",[[gold.customerShare]],async()=>{const g=planAnalysisGraph("Share of total revenue where lookup_segment = 'Enterprise' versus total revenue",joined.data);if(g.kind!=="graph")throw Error(g.message);return matrix((await executeAnalysisGraph(g.graph,joined.data,async sql=>run(sql))).result);});
 const series=analyzeTimeSeries(fromRows("monthly.csv",gold.series),{metric:"revenue",date:"date",period:"month",aggregation:"sum",horizon:3});
 await check("Linear synthetic monthly forecast and chronological holdout",[gold.forecast,gold.trendMAE,gold.naiveMAE],()=>[series.forecast.map(x=>x.value),series.validation?.trendMAE,series.validation?.naiveMAE]);
 const d=fromRows("measurements.csv",[12,14,15,16,17,18,19,20,72].map(v=>({value:String(v)})));
 await check("IQR screening", [1,72],()=>{const r=detectOutliers(d,describeColumn(d,"value"));return [r.count,r.rows[0]?.value]});
}finally{conn.close();}
const report={version:1,mode:"fixed_release_cases_offline",attempted:results.length,correct:results.filter(r=>r.correct).length,apiCalls:0,results};
console.log(JSON.stringify(report,null,2));
if(process.env.BENCH_OUTPUT)writeFileSync(process.env.BENCH_OUTPUT,JSON.stringify(report,null,2)+"\n");
if(report.correct!==report.attempted)process.exitCode=1;
