import {describe,it,expect,vi} from "vitest";
import {compilePlan,evaluatePlan,recoverPlanFromSql,parsePlan,validatePlan,verifyPlanResult,type AnalysisPlan} from "./analysisPlan";
import {validateSql} from "./sqlValidator";
import {runQueryWithRetries,type OrchestratorDeps} from "./queryOrchestrator";
import type {ParsedCsv} from "./csv";
const csv:ParsedCsv={fileName:"fixture.csv",columns:[{name:"Sales Amount",type:"number"},{name:"region",type:"string"}],rows:[
  {"Sales Amount":"10",region:"A"},{"Sales Amount":"20",region:"B"},{"Sales Amount":"",region:"A"},{"Sales Amount":"5.5",region:"A"}],totalRows:4,warnings:[]};
const base:AnalysisPlan={version:1,operation:"sum",column:"Sales Amount",groupBy:["region"],filters:[],sort:"desc",limit:5000};
describe("structured analytical plan",()=>{
  it("compiles known operations through existing SQL policy",()=>{
    const sql=compilePlan(base,csv);
    expect(sql).toContain('SUM(CAST("Sales Amount" AS DOUBLE))');
    expect(validateSql(sql,csv).valid).toBe(true);
  });
  it("escapes suspicious literal content instead of interpreting it",()=>{
    const sql=compilePlan({...base,filters:[{column:"region",op:"eq",value:"A'; DROP TABLE data; --"}]},csv);
    expect(sql).toContain("'A''; DROP TABLE data; --'");
    expect(validateSql(sql,csv).valid).toBe(true);
  });
  it("rejects unknown operations, keys, columns, filter types and limits",()=>{
    for(const invalid of [{...base,operation:"read_csv"},{...base,rawSql:"DROP"},{...base,limit:5001},{...base,column:"missing"},{...base,column:"region"},{...base,filters:[{column:"Sales Amount",op:"gt",value:"3"}]}]) {
      expect(()=>validatePlan(invalid,csv)).toThrow();
    }
    expect(()=>parsePlan(null)).toThrow();
  });
  it("independently computes totals, filtering and ranking",()=>{
    expect(evaluatePlan(base,csv).rows).toEqual([{region:"B",sum:20},{region:"A",sum:15.5}]);
    expect(evaluatePlan({...base,sort:"asc",limit:1},csv).rows).toEqual([{region:"A",sum:15.5}]);
    expect(evaluatePlan({...base,groupBy:[],filters:[{column:"region",op:"eq",value:"unseen"}]},csv).rows).toEqual([{sum:null}]);
  });
  it("distinguishes zero, null, count, and missing values",()=>{
    expect(evaluatePlan({...base,groupBy:[],operation:"count"},csv).rows).toEqual([{count:3}]);
    expect(evaluatePlan({...base,groupBy:[],operation:"count_rows",column:undefined},csv).rows).toEqual([{row_count:4}]);
    expect(evaluatePlan({...base,groupBy:[],operation:"count_distinct"},csv).rows).toEqual([{count_distinct:3}]);
  });
  it("flags wrong totals, wrong groups and missing rows",()=>{
    const result=evaluatePlan(base,csv);
    expect(verifyPlanResult(base,csv,result).status).toBe("verified");
    expect(verifyPlanResult(base,csv,{...result,rows:[{region:"B",sum:21},{region:"A",sum:15.5}]}).status).toBe("mismatch");
    expect(verifyPlanResult(base,csv,{...result,rows:[{region:"C",sum:20},{region:"A",sum:15.5}]}).status).toBe("mismatch");
    expect(verifyPlanResult(base,csv,{...result,rows:result.rows.slice(0,1)}).status).toBe("mismatch");
  });
  it("withholds a verified badge when source numeric precision is unsupported",()=>{
    const unsafe={...csv,rows:[{"Sales Amount":"9007199254740993",region:"A"}]};
    expect(verifyPlanResult(base,unsafe,{columns:["region","sum"],rows:[{region:"A",sum:9007199254740992}]}).status).toBe("not_checked");
  });
  it("does not release a result when the independent check disagrees",async()=>{
    const generateQuery=vi.fn(async()=>({engine:"sql" as const,code:"",plan:base,provider:"groq" as const}));
    const deps:OrchestratorDeps={generateQuery,runSql:vi.fn(async()=>({columns:["region","sum"],rows:[{region:"B",sum:21}]})),runPython:vi.fn(),isDataFrameLoaded:()=>true,loadDataFrame:vi.fn(),computeStatsSummary:vi.fn(),narrate:vi.fn(),buildMetaAnswer:vi.fn()};
    const updates=[];
    for await(const update of runQueryWithRetries("sum by region",csv,[],deps,false))updates.push(update);
    expect(updates.some(u=>u.stage==="verifying")).toBe(true);
    expect(updates.at(-1)).toMatchObject({stage:"error",verification:{status:"mismatch"}});
    expect(updates.some(u=>u.result)).toBe(false);
    expect(generateQuery).toHaveBeenCalledTimes(1);
  });
  it("executes a plan with only one model call and records verification",async()=>{
    const generateQuery=vi.fn(async()=>({engine:"sql" as const,code:"",plan:base,provider:"groq" as const}));
    const deps:OrchestratorDeps={generateQuery,runSql:vi.fn(async()=>evaluatePlan(base,csv)),runPython:vi.fn(),isDataFrameLoaded:()=>true,loadDataFrame:vi.fn(),computeStatsSummary:vi.fn(),narrate:vi.fn(),buildMetaAnswer:vi.fn()};
    const updates=[];
    for await(const update of runQueryWithRetries("sum by region",csv,[],deps,false))updates.push(update);
    expect(updates.at(-1)).toMatchObject({stage:"done",verification:{status:"verified"}});
    expect(generateQuery).toHaveBeenCalledTimes(1);
  });
});

describe("conservative SQL recovery",()=>{
 it("recovers aggregates, grouping, filters and ranking",()=>{
   expect(recoverPlanFromSql('SELECT region, SUM("Sales Amount") AS total FROM data GROUP BY region ORDER BY total DESC LIMIT 1')).toEqual({...base,limit:1});
   expect(recoverPlanFromSql("SELECT COUNT(*) FROM data WHERE region = 'A' AND \"Sales Amount\" > 5")).toMatchObject({operation:"count_rows",filters:[{column:"region",op:"eq",value:"A"},{column:"Sales Amount",op:"gt",value:5}]});
 });
 it("does not reinterpret unsupported syntax",()=>{
   for(const sql of ["SELECT SUM(revenue)+1 FROM data","SELECT SUM(revenue),AVG(revenue) FROM data","SELECT SUM(revenue) FROM data WHERE x=1 OR y=2","SELECT region,SUM(revenue) FROM data GROUP BY region LIMIT 1","SELECT SUM(revenue) FROM data; DROP TABLE data","SELECT SUM(revenue) FROM other"])expect(recoverPlanFromSql(sql)).toBeNull();
 });
});
