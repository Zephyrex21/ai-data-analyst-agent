import { afterEach, describe, expect, it, vi } from "vitest";
import { webcrypto } from "node:crypto";
import { buildParsedTable } from "./csv";
import { createWorkflow, describeColumn, detectOutliers, importWorkflow, runAdvancedAnalysis, type AnalysisSettings } from "./advancedAnalysis";
import { renderAnalysisReport } from "./analysisReport";

const make=(values:string[])=>buildParsedTable("known.csv",["date","value"],values.map((value,i)=>({date:"2026-01-"+String(i+1).padStart(2,"0"),value})));
const settings:AnalysisSettings={metric:"value",date:"date",period:"day",aggregation:"sum",horizon:3};
afterEach(()=>vi.unstubAllGlobals());
describe("descriptive statistics",()=>{
  it("computes sample standard deviation and interpolated quartiles, excluding invalid and blank values",()=>{
    const s=describeColumn(make(["1","2","3","4","5","","bad"]), "value");
    expect(s).toMatchObject({count:5,missing:1,invalid:1,mean:3,min:1,q1:2,median:3,q3:4,max:5});
    expect(s.sd).toBeCloseTo(Math.sqrt(2.5));
  });
  it("handles single and empty measurements",()=>{
    expect(describeColumn(make(["0"]),"value")).toMatchObject({count:1,mean:0,sd:null,median:0});
    expect(describeColumn(make(["not numeric",""]),"value")).toMatchObject({count:0,mean:null,sd:null,median:null});
  });
  it("screens an extreme value with exact row position",()=>{
    const data=make(["1","2","3","4","100"]);
    expect(detectOutliers(data,describeColumn(data,"value"))).toMatchObject({count:1,lower:-1,upper:7,rows:[{row:5,value:100,side:"High"}]});
  });
  it("flags deviations for zero IQR and marks small samples inconclusive",()=>{
    const zero=make(["0","0","0","0","1"]), small=make(["1","2","3"]);
    expect(detectOutliers(zero,describeColumn(zero,"value"))).toMatchObject({count:1,lower:0,upper:0,note:expect.stringContaining("IQR is zero")});
    expect(detectOutliers(small,describeColumn(small,"value"))).toMatchObject({lower:null,upper:null,note:expect.any(String)});
  });
  it("caps profile width and preserves the selected measurement",()=>{
    const names=Array.from({length:35},(_,i)=>"n"+i);
    const d=buildParsedTable("wide.csv",names,[Object.fromEntries(names.map(n=>[n,"1"]))]);
    const r=runAdvancedAnalysis(d,{...settings,date:null,metric:"n34"});
    expect(r.stats).toHaveLength(32);
    expect(r.stats[0].column).toBe("n34");
    expect(r.omitted).toBe(3);
  });
});
describe("time series and chronological validation",()=>{
  it("forecasts a known linear series and beats a naive baseline",()=>{
    const r=runAdvancedAnalysis(make(["2","4","6","8","10","12"]),settings).timeSeries!;
    expect(r.observed.map(o=>o.value)).toEqual([2,4,6,8,10,12]);
    expect(r.forecast).toEqual([{period:"2026-01-07",value:14},{period:"2026-01-08",value:16},{period:"2026-01-09",value:18}]);
    expect(r.validation).toEqual({train:5,test:1,trendMAE:0,naiveMAE:2});
  });
  it("does not bridge missing periods or interpret invalid calendar dates",()=>{
    const d=buildParsedTable("gaps.csv",["date","value"],[
      {date:"2026-02-28",value:"1"},{date:"2026-02-29",value:"9"},{date:"2026-03-02",value:"2"},
      {date:"2026-03-03",value:"3"},{date:"2026-03-04",value:"4"},{date:"2026-03-05",value:"5"},{date:"2026-03-06",value:"bad"}]);
    const t=runAdvancedAnalysis(d,settings).timeSeries!;
    expect(t).toMatchObject({invalidDate:1,invalidValue:1,missingPeriods:1,forecast:[],validation:null,note:expect.stringContaining("missing periods")});
  });
  it("aggregates multiple records by month and sorts",()=>{
    const d=buildParsedTable("monthly.csv",["date","value"],[{date:"2026-02-04",value:"9"},{date:"2026-01-01",value:"2"},{date:"2026-01-31",value:"4"}]);
    expect(runAdvancedAnalysis(d,{...settings,period:"month",aggregation:"mean"}).timeSeries!.observed).toEqual([{period:"2026-01",value:3},{period:"2026-02",value:9}]);
  });
  it("uses Monday UTC week boundaries across years",()=>{
    const d=buildParsedTable("weekly.csv",["date","value"],[{date:"2026-01-04",value:"2"},{date:"2026-01-05",value:"4"},{date:"2025-12-29",value:"1"}]);
    expect(runAdvancedAnalysis(d,{...settings,period:"week"}).timeSeries!.observed).toEqual([{period:"2025-12-29",value:3},{period:"2026-01-05",value:4}]);
  });
  it("declines fewer than five observations",()=>{
    expect(runAdvancedAnalysis(make(["2","4","6"]),settings).timeSeries).toMatchObject({forecast:[],validation:null,note:expect.stringContaining("five")});
  });
  it("rejects invalid settings",()=>{
    const d=make(["1"]);
    expect(()=>runAdvancedAnalysis(d,{...settings,horizon:99})).toThrow();
    expect(()=>runAdvancedAnalysis(d,{...settings,date:"value"})).toThrow();
  });
});
describe("versioned workflow and portable reports",()=>{
  it("replays exact parsed data and rejects changed or reordered records",async()=>{
    vi.stubGlobal("crypto",webcrypto);
    const data=make(["2","4","6","8","10","12"]);
    const workflow=await createWorkflow(data,settings);
    expect(workflow.sha256).toMatch(/^[a-f0-9]{64}$/);
    const replay=await importWorkflow({...data,fileName:"renamed.json"},JSON.stringify(workflow));
    expect(runAdvancedAnalysis(data,replay)).toEqual(runAdvancedAnalysis(data,settings));
    await expect(importWorkflow(make(["2","4","6","8","10","99"]),JSON.stringify(workflow))).rejects.toThrow(/different/);
    await expect(importWorkflow({...data,rows:[...data.rows].reverse()},JSON.stringify(workflow))).rejects.toThrow(/different/);
    await expect(importWorkflow(data,JSON.stringify({...workflow,version:2}))).rejects.toThrow(/Unsupported/);
    await expect(importWorkflow(data,JSON.stringify({...workflow,settings:{...settings,horizon:100}}))).rejects.toThrow();
  });
  it("validates malformed recipes and escapes report content",async()=>{
    vi.stubGlobal("crypto",webcrypto);
    const data={...make(["1","2","3","4","5"]),fileName:"<script>alert(1)</script>.csv"};
    const workflow=await createWorkflow(data,settings);
    await expect(importWorkflow(data,"null")).rejects.toThrow();
    await expect(importWorkflow(data,"x".repeat(65537))).rejects.toThrow(/64 KB/);
    const html=renderAnalysisReport(runAdvancedAnalysis(data,settings),workflow);
    expect(html).toContain("&lt;script&gt;alert(1)&lt;/script&gt;");
    expect(html).not.toContain("<script>");
    expect(html).toContain(workflow.sha256);
    expect(html).toContain("Chronological holdout");
  });
});
