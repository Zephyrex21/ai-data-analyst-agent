import {describe,it,expect,vi} from "vitest";
import {detectRelationships,prepareJoin,planWorkflow,executeWorkflow} from "./relationalAnalysis";
import {planLocally} from "./localPlanner";
import {evaluatePlan} from "./analysisPlan";
import {runQueryWithRetries, type OrchestratorDeps} from "./queryOrchestrator";
import type {ParsedCsv} from "./csv";
const left:ParsedCsv={fileName:"orders.csv",columns:[{name:"customer_id",type:"string"},{name:"revenue",type:"number"}],rows:[{customer_id:"001",revenue:"120"},{customer_id:"002",revenue:"80"},{customer_id:"001",revenue:"40"},{customer_id:"003",revenue:"60"}],totalRows:4,warnings:[]};
const right:ParsedCsv={fileName:"customers.csv",columns:[{name:"id",type:"string"},{name:"segment",type:"string"}],rows:[{id:"001",segment:"Enterprise"},{id:"002",segment:"Retail"}],totalRows:2,warnings:[]};
describe("relational analysis",()=>{
 it("detects high-coverage exact-key candidates and leaves unmatched rows",()=>{
  expect(detectRelationships(left,right)).toEqual([{left:"customer_id",right:"id",matched:3,total:4}]);
  const join=prepareJoin(left,right,{left:"customer_id",right:"id"});
  expect(join.data.rows.map(r=>r.lookup_segment)).toEqual(["Enterprise","Retail","Enterprise",""]);
  expect(join.sql).toContain('LEFT JOIN source_right');
 });
 it("rejects duplicate lookup keys before execution",()=>{
  expect(()=>prepareJoin(left,{...right,rows:[...right.rows,right.rows[0]]},{left:"customer_id",right:"id"})).toThrow(/unique/);
 });
 it("does not equate leading-zero identifiers with numeric strings",()=>{
  expect(detectRelationships(left,{...right,rows:[{id:"1",segment:"X"}]})).toEqual([]);
 });
 it("rejects unknown keys",()=>expect(()=>prepareJoin(left,right,{left:"x",right:"id"})).toThrow(/key/));
 it("rejects ambiguous unsupported requests instead of inventing a plan",()=>{
  for(const q of ["total revenue last month","total revenue or count rows","total revenue where customer_id = '001' or 1=1","count rows by absent","ratio of total revenue versus total revenue by customer_id"])expect(planWorkflow(q,left)).toBeNull();
 });
 it("decomposes and checks two scalar steps and final ratio",async()=>{
  const workflow=planWorkflow("Share of total revenue where customer_id = '001' versus total revenue",left)!;expect(workflow.steps).toHaveLength(2);
  const run=vi.fn().mockResolvedValueOnce(evaluatePlan(workflow.steps[0].plan,left)).mockResolvedValueOnce(evaluatePlan(workflow.steps[1].plan,left)).mockResolvedValueOnce({columns:["result"],rows:[{result:160/300*100}]});
  const output=await executeWorkflow(workflow,left,run);expect(output.conclusion).toContain("53.333333%");expect(run).toHaveBeenCalledTimes(3);
 });
 it("blocks a mismatched intermediate result",async()=>{
  const w=planWorkflow("total revenue",left)!;
  await expect(executeWorkflow(w,left,async()=>({columns:["sum"],rows:[{sum:999}]}))).rejects.toThrow(/could not be independently verified/);
 });
 it("blocks denominator zero",async()=>{
  const w=planWorkflow("ratio of total revenue versus count rows where revenue < 0",left)!;
  const run=vi.fn().mockResolvedValueOnce(evaluatePlan(w.steps[0].plan,left)).mockResolvedValueOnce(evaluatePlan(w.steps[1].plan,left));
  await expect(executeWorkflow(w,left,run)).rejects.toThrow(/zero/);
 });
 it("blocks an incorrect final calculation",async()=>{
  const w=planWorkflow("difference of maximum revenue versus minimum revenue",left)!;
  const run=vi.fn().mockResolvedValueOnce(evaluatePlan(w.steps[0].plan,left)).mockResolvedValueOnce(evaluatePlan(w.steps[1].plan,left)).mockResolvedValueOnce({columns:["result"],rows:[{result:999}]});
  await expect(executeWorkflow(w,left,run)).rejects.toThrow(/Final calculation/);
 });
 it("uses the local planner without invoking the LLM",async()=>{
  const gen=vi.fn(),plan=planLocally("total revenue",left)!;
  const deps={generateQuery:gen,runSql:async()=>evaluatePlan(plan,left)} as unknown as OrchestratorDeps;
  const updates=[];for await(const step of runQueryWithRetries("total revenue",left,[],deps,false,true))updates.push(step);
  expect(gen).not.toHaveBeenCalled();expect(updates.at(-1)).toMatchObject({stage:"done",verification:{status:"verified"}});
 });
});
