import {describe,it,expect,vi} from "vitest";
import {resolveColumn} from "./semanticSchema";
import {interpretLocalQuestion} from "./localPlanner";
import {runQueryWithRetries,type OrchestratorDeps} from "./queryOrchestrator";
import type {ParsedCsv} from "./csv";
const dataset=(names:string[]):ParsedCsv=>({fileName:"x",columns:names.map(name=>({name,type:"number"})),rows:[],totalRows:0,warnings:[]});
describe("semantic resolution",()=>{
 it("normalizes split camelCase, spaces and snake case without changing meaning",()=>expect(resolveColumn("gross revenue usd",dataset(["grossRevenue_USD"]))).toMatchObject({kind:"resolved",method:"normalized",column:{name:"grossRevenue_USD"}}));
 it("does not infer units or business definitions",()=>expect(resolveColumn("revenue",dataset(["gross_revenue_usd","net_revenue_eur"]))).toMatchObject({kind:"clarify",reason:"ambiguous",candidates:["gross_revenue_usd","net_revenue_eur"]}));
 it("asks for confirmation even for one plausible alias",()=>expect(resolveColumn("turnover",dataset(["revenue_usd"]))).toMatchObject({kind:"clarify",reason:"possible_alias"}));
 it("preserves percentage and unit punctuation",()=>expect(resolveColumn("revenue",dataset(["revenue %"]))).toMatchObject({kind:"clarify",reason:"possible_alias"}));
 it("prioritizes exact field names",()=>expect(resolveColumn("revenue",dataset(["revenue","net_revenue"]))).toMatchObject({kind:"resolved",method:"exact"}));
 it("rejects collisions",()=>expect(resolveColumn("gross revenue",dataset(["grossRevenue","gross_revenue"]))).toMatchObject({kind:"clarify",reason:"ambiguous"}));
 it("resolves normalized fields in a complete plan",()=>expect(interpretLocalQuestion("Total gross revenue usd",dataset(["grossRevenue_USD"]))).toMatchObject({kind:"plan",plan:{column:"grossRevenue_USD"}}));
 it("does not route unsupported questions into local execution",()=>expect(interpretLocalQuestion("Predict revenue next month",dataset(["net_revenue"]))).toEqual({kind:"unsupported"}));
 it("blocks ambiguous requests before any API or SQL call",async()=>{
  const generateQuery=vi.fn(),runSql=vi.fn();const updates=[];
  for await(const update of runQueryWithRetries("Total revenue",dataset(["gross_revenue","net_revenue"]),[],{generateQuery,runSql} as unknown as OrchestratorDeps,false,true))updates.push(update);
  expect(updates.at(-1)).toMatchObject({stage:"done",engine:"meta",attemptsUsed:0,narrative:expect.stringContaining("gross_revenue")});
  expect(generateQuery).not.toHaveBeenCalled();expect(runSql).not.toHaveBeenCalled();
 });
});
