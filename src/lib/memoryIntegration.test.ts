// @vitest-environment node
import {createRequire} from "node:module";
import {describe,it,expect,vi} from "vitest";
import {resolveMemory} from "./analyticalMemory";
import {runQueryWithRetries,type OrchestratorDeps} from "./queryOrchestrator";
import {buildResultEvidence} from "./resultEvidence";
import {discoverInsights} from "./proactiveInsights";
import {prepareJoin} from "./relationalAnalysis";
import {planAnalysisGraph,executeAnalysisGraph} from "./analysisGraph";
import type {ParsedCsv} from "./csv";
import type {ConversationTurn} from "../hooks/useAskQuestion";
import type {QueryResult} from "./duckdb";
const require=createRequire(import.meta.url);
const data:ParsedCsv={fileName:"revenue.csv",columns:[{name:"region",type:"string"},{name:"revenue",type:"number"}],rows:[{region:"North",revenue:"120"},{region:"West",revenue:"80"},{region:"North",revenue:"60"},{region:"South",revenue:"45"}],totalRows:4,warnings:[]};
describe("real DuckDB-WASM integration",()=>{
  it("verifies the contextual calculation, source evidence and relational demo",async()=>{
    const duckdb=require("@duckdb/duckdb-wasm/blocking");
    const db=await duckdb.createDuckDB({mvp:{mainModule:require.resolve("@duckdb/duckdb-wasm/dist/duckdb-mvp.wasm")}},new duckdb.VoidLogger(),duckdb.NODE_RUNTIME);
    await db.instantiate();
    const conn=db.connect();
    try{
      conn.query("CREATE TABLE data (region VARCHAR,revenue VARCHAR)");
      conn.query("INSERT INTO data VALUES ('North','120'),('West','80'),('North','60'),('South','45')");
      const runSql=async(sql:string):Promise<QueryResult>=>{
        const arrow=conn.query(sql);
        const columns:string[]=arrow.schema.fields.map((f:{name:string})=>f.name);
        return {columns,rows:Array.from({length:arrow.numRows},(_,i)=>Object.fromEntries(columns.map((k,j)=>{const v=arrow.getChildAt(j).get(i);return [k,typeof v==="bigint"?Number(v):v];})))};
      };
      const deps:OrchestratorDeps={generateQuery:vi.fn(),runSql,runPython:vi.fn(),isDataFrameLoaded:()=>false,loadDataFrame:vi.fn(),computeStatsSummary:vi.fn(),narrate:vi.fn(),buildMetaAnswer:vi.fn()};
      const execute=async (question:string,id:number,memory?:ReturnType<typeof resolveMemory>)=>{
        let turn:ConversationTurn={id,question,stage:"generating-sql",sql:null,engine:null,provider:"groq",result:null,narrative:null,statsSummary:null,error:null,attemptsUsed:0,displayOverride:null,summary:null,...(memory?.kind==="plan"?{memory:memory.context}:{})};
        for await(const update of runQueryWithRetries(question,data,[],deps,false,true,memory?.kind==="plan"?memory.context.plan:undefined))turn={...turn,...update};
        expect(turn.verification?.status).toBe("verified");
        return turn;
      };
      const first=await execute("Total revenue where region = 'North'",1);
      expect(first.result?.rows).toEqual([{sum:180}]);
      const context=resolveMemory("Same but average",data,[first]);
      expect(context.kind).toBe("plan");
      const second=await execute("Same but average",2,context);
      expect(second.result?.rows).toEqual([{avg:90}]);
      const proof=await buildResultEvidence(data,second);
      expect(proof.memory?.sourceTurnId).toBe(1);
      expect(proof.dataset.sha256).toMatch(/^[a-f0-9]{64}$/);
      conn.query("ALTER TABLE data RENAME TO source_left");
      conn.query("CREATE TABLE source_right(region VARCHAR, team VARCHAR)");
      conn.query("INSERT INTO source_right VALUES ('North','Alpine'),('West','Coastal'),('South','Delta')");
      const lookup:ParsedCsv={fileName:"team.csv",columns:[{name:"region",type:"string"},{name:"team",type:"string"}],rows:[{region:"North",team:"Alpine"},{region:"West",team:"Coastal"},{region:"South",team:"Delta"}],totalRows:3,warnings:[]};
      const joined=prepareJoin(data,lookup,{left:"region",right:"region"});
      expect(joined.matched).toBe(4);
      conn.query("CREATE VIEW data AS "+joined.sql);
      const planned=planAnalysisGraph("Total revenue by lookup_team",joined.data);
      if(planned.kind!=="graph")throw Error(planned.message);
      const result=await executeAnalysisGraph(planned.graph,joined.data,runSql);
      expect(result.result.rows).toEqual([{lookup_team:"Alpine",sum:180},{lookup_team:"Coastal",sum:80},{lookup_team:"Delta",sum:45}]);
      expect(deps.generateQuery).not.toHaveBeenCalled();
    }finally{conn.close();}
  },20000);
  it("profiles the full configured maximum and skips oversized input",()=>{
    const columns=Array.from({length:4},(_,i)=>({name:"metric"+i,type:"number" as const}));
    const rows=Array.from({length:25000},(_,i)=>Object.fromEntries(columns.map(c=>[c.name,String(i%100)])));
    const large={...data,columns,rows,totalRows:rows.length};
    const started=performance.now();
    const report=discoverInsights(large);
    console.log("First-pass screening, 100,000 numeric cells:",Math.round(performance.now()-started),"ms (Node environment; not browser latency)");
    expect(report.findings).toHaveLength(4);
    expect(discoverInsights({...large,rows:[...rows,rows[0]]}).findings).toHaveLength(0);
  });
});
