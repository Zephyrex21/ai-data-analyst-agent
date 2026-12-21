import { describe, expect, it } from "vitest";
import { buildParsedTable, parseCsvFile } from "./csv";
import { inspectQuality, planCleaning, summarizeGroups } from "./dataStudio";

const data = buildParsedTable("dirty.csv",["team","amount"],[
  {team:"A",amount:"10"},
  {team:"A",amount:"10"},
  {team:" A ",amount:" 10 "},
  {team:"B",amount:"0"},
  {team:"B",amount:""},
  {team:"(blank)",amount:"2"},
  {team:" ",amount:"4"},
]);
describe("data quality and reversible preparation",()=>{
  it("counts exact duplicates, whitespace and incomplete rows across the file",()=>{
    expect(inspectQuality(data)).toEqual({duplicates:1,incomplete:2,fields:[
      {name:"team",missing:1,whitespace:2,invalidNumeric:0},
      {name:"amount",missing:1,whitespace:1,invalidNumeric:0},
    ]});
  });
  it("detects nonnumeric entries beyond the numeric inference sample",()=>{
    const rows = Array.from({length:101},(_,i)=>({amount:i===100?"oops":"12"}));
    const d = buildParsedTable("mixed.csv",["amount"],rows);
    expect(inspectQuality(d).fields[0].invalidNumeric).toBe(1);
  });
  it("trims before deduplicating and preserves source and numeric zero",async()=>{
    const p = planCleaning(data,{trim:true,deduplicate:true,dropMissing:"amount"});
    expect([p.trimmedCells,p.removedDuplicates,p.removedMissing,p.rows.length]).toEqual([3,2,1,4]);
    expect(data.rows[2]).toEqual({team:" A ",amount:" 10 "});
    expect(p.rows.some(r=>r.amount==="0")).toBe(true);
    const file = p.toFile();
    expect(file.name).toBe("dirty-cleaned.csv");
    expect((await parseCsvFile(file)).rows).toEqual(p.rows);
  });
  it("accounts for fully blank records dropped by the CSV parser",async()=>{
    const d = buildParsedTable("blank.json",["x","y"],[{x:" ",y:""},{x:"1",y:"a"}]);
    const p = planCleaning(d,{trim:true,deduplicate:false,dropMissing:null});
    expect(p.removedBlankRows).toBe(1);
    expect((await parseCsvFile(p.toFile())).rows).toEqual(p.rows);
  });
  it("rejects an empty export",()=>{
    const d = buildParsedTable("empty.csv",["x","y"],[{x:"",y:"a"}]);
    expect(()=>planCleaning(d,{trim:false,deduplicate:false,dropMissing:"x"}).toFile()).toThrow(/all rows/);
  });
  it("rejects unknown columns",()=>expect(()=>planCleaning(data,{trim:false,deduplicate:false,dropMissing:"no"})).toThrow());
});
describe("grouped analysis",()=>{
  it("counts actual rows including missing measurements and differentiates blank labels",()=>{
    const {result,skipped} = summarizeGroups(data,"team","count","");
    expect(skipped).toBe(0);
    expect(result.rows).toEqual(expect.arrayContaining([
      {Group:"A","Row count":2},{Group:"B","Row count":2},{Group:'"(blank)"',"Row count":1},{Group:"(blank)","Row count":1},
    ]));
  });
  it.each([["sum","Sum",20],["mean","Mean",10],["min","Minimum",10],["max","Maximum",10]] as const)("computes %s and preserves zero", (op,key,expected)=>{
    const {result,skipped} = summarizeGroups(data,"team",op,"amount");
    expect(skipped).toBe(1);
    expect(result.rows).toContainEqual({Group:"A",[key]:expected});
    expect(result.rows).toContainEqual({Group:"B",[key]:0});
  });
  it("leaves groups without valid measurements null",()=>{
    const d = buildParsedTable("d.csv",["team","amount"],[{team:"X",amount:"abc"},{team:"Y",amount:"6"}]);
    expect(summarizeGroups(d,"team","sum","amount").result.rows).toContainEqual({Group:"X",Sum:null});
  });
  it("limits cardinality explicitly instead of truncating",()=>{
    const d = buildParsedTable("d.csv",["id"],Array.from({length:201},(_,i)=>({id:String(i)})));
    expect(()=>summarizeGroups(d,"id","count","")).toThrow(/200 groups/);
  });
  it("detects overflow",()=>{
    const d = buildParsedTable("d.csv",["id","amount"],[{id:"a",amount:"1e308"},{id:"a",amount:"1e308"}]);
    expect(()=>summarizeGroups(d,"id","sum","amount")).toThrow(/overflow/);
  });
});
