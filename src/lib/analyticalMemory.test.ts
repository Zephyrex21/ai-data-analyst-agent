import {describe,it,expect,vi} from "vitest";
import {resolveMemory} from "./analyticalMemory";
import {interpretLocalQuestion} from "./localPlanner";
import {evaluatePlan} from "./analysisPlan";
import {runQueryWithRetries,type OrchestratorDeps} from "./queryOrchestrator";
import {discoverInsights} from "./proactiveInsights";
import {measurementData} from "./showcaseDemo";
import {buildResultEvidence,evidenceJson,datasetHash} from "./resultEvidence";
import type {ParsedCsv} from "./csv";
import type {ConversationTurn} from "../hooks/useAskQuestion";
const data:ParsedCsv={fileName:"revenue.csv",columns:[{name:"region",type:"string"},{name:"revenue",type:"number"},{name:"product",type:"string"}],rows:[{region:"North",revenue:"120",product:"A"},{region:"West",revenue:"80",product:"B"},{region:"North",revenue:"60",product:"B"},{region:"South",revenue:"45",product:"C"}],totalRows:4,warnings:[]};
const parsed=interpretLocalQuestion("Total revenue where region = 'North'",data);
if(parsed.kind!=="plan")throw Error("fixture failed");
const turn:ConversationTurn={id:1,question:"Total revenue where region = 'North'",stage:"done",plan:parsed.plan,planSource:"local",verification:{status:"verified",detail:"checked"},result:{columns:["sum"],rows:[{sum:180}]},sql:"SELECT SUM(revenue) FROM data",engine:"sql",provider:"groq",narrative:null,statsSummary:null,error:null,attemptsUsed:1,displayOverride:null,summary:null};
describe("analytical memory, local insights, evidence",()=>{
  it("retains explicit filters, changes aggregation and does not mutate source",()=>{
    const outcome=resolveMemory("Same but average",data,[turn]);
    expect(outcome.kind).toBe("plan");
    if(outcome.kind!=="plan")return;
    expect(outcome.context.plan.filters).toEqual(parsed.plan.filters);
    expect(evaluatePlan(outcome.context.plan,data).rows).toEqual([{avg:90}]);
    expect(turn.plan?.operation).toBe("sum");
  });
  it("changes grouping but retains source metric and filter",()=>{
    const outcome=resolveMemory("Same but by product",data,[turn]);
    expect(outcome).toMatchObject({kind:"plan",context:{sourceTurnId:1,plan:{column:"revenue",groupBy:["product"],filters:parsed.plan.filters}}});
  });
  it("will not borrow a stale plan from an older turn after unrelated or unverified output",()=>{
    expect(resolveMemory("Same again",data,[]).kind).toBe("clarify");
    expect(resolveMemory("Same again",data,[turn,{...turn,id:2,verification:{status:"not_checked",detail:"unchecked"}}]).kind).toBe("clarify");
    expect(resolveMemory("Same but by unknown",data,[turn]).kind).toBe("clarify");
    expect(resolveMemory("Same but delete all records",data,[turn]).kind).toBe("clarify");
    expect(resolveMemory("Total revenue",data,[turn]).kind).toBe("none");
  });
  it("uses no provider on contextual execution failure or success and suppresses mismatch",async()=>{
    const outcome=resolveMemory("Same but average",data,[turn]);
    if(outcome.kind!=="plan")throw Error("fixture failed");
    const deps:OrchestratorDeps={generateQuery:vi.fn(),runSql:vi.fn(async()=>({columns:["avg"],rows:[{avg:90}]})),runPython:vi.fn(),isDataFrameLoaded:()=>false,loadDataFrame:vi.fn(),computeStatsSummary:vi.fn(),narrate:vi.fn(),buildMetaAnswer:vi.fn()};
    const run=async()=>{let last;for await(const update of runQueryWithRetries("same but average",data,[],deps,false,true,outcome.context.plan))last=update;return last;};
    expect(await run()).toMatchObject({stage:"done",verification:{status:"verified"},result:{rows:[{avg:90}]}});
    deps.runSql=vi.fn(async()=>({columns:["avg"],rows:[{avg:91}]}));
    expect(await run()).toMatchObject({stage:"error",verification:{status:"mismatch"}});
    deps.runSql=vi.fn(async()=>{throw Error("failed");});
    expect(await run()).toMatchObject({stage:"error"});
    expect(deps.generateQuery).not.toHaveBeenCalled();
    expect(deps.runSql).toHaveBeenCalledOnce();
  });
  it("screens full records and caps large uploads",()=>{
    expect(discoverInsights(measurementData).findings[0]).toMatchObject({kind:"anomaly",column:"measurement",detail:expect.stringContaining("1 of 9")});
    const large={...data,rows:Array(25001).fill(data.rows[0])};
    expect(discoverInsights(large).findings).toEqual([]);
    expect(discoverInsights(large).scope).toContain("25,000");
  });
  it("identifies dataset contents, preserves provenance, limits export previews and handles BigInt",async()=>{
    const result=await buildResultEvidence(data,{...turn,result:{columns:["sum"],rows:Array(22).fill({sum:180n})},sourceTurnId:1,reuse:"cache"});
    expect(result.dataset.sha256).toMatch(/^[a-f0-9]{64}$/);
    expect(result.dataset.sha256).toBe(await datasetHash({...data,fileName:"renamed.csv"}));
    expect(result.dataset.sha256).not.toBe(await datasetHash({...data,rows:[...data.rows].reverse()}));
    expect(result.result.preview).toHaveLength(20);
    expect(result.result.returnedRows).toBe(22);
    expect(result.provider).toBeNull();
    expect(JSON.parse(evidenceJson(result)).result.preview[0].sum).toBe("180");
    await expect(buildResultEvidence(data,{...turn,stage:"error"})).rejects.toThrow();
  });
});
