import {describe,it,expect,vi} from "vitest";
import {planAnalysisGraph,orderGraph,executeAnalysisGraph,type AnalysisGraph} from "./analysisGraph";
import type {ParsedCsv} from "./csv";
import type {QueryResult} from "./duckdb";
import {evaluatePlan} from "./analysisPlan";
const data:ParsedCsv={fileName:"heldout",columns:[{name:"gross_revenue",type:"number"},{name:"net_revenue",type:"number"},{name:"segment",type:"string"}],rows:[{gross_revenue:"10",net_revenue:"8",segment:"A,B"},{gross_revenue:"20",net_revenue:"15",segment:"B"},{gross_revenue:"60",net_revenue:"40",segment:"C"}],totalRows:3,warnings:[]};
const graph=(q:string)=>{const p=planAnalysisGraph(q,data);if(p.kind!=="graph")throw Error(p.message);return p.graph;};
const scalarResult=(name:string,value:number):QueryResult=>({columns:[name],rows:[{[name]:value}]});
describe("analytical graph",()=>{
 it("plans four dependent steps from a nested question",()=>{
  const g=graph("share(count_above(gross revenue, average gross revenue), count rows)");
  expect(g.nodes.map(n=>n.kind)).toEqual(["aggregate","threshold","aggregate","formula"]);
  expect(g.nodes[1]).toMatchObject({input:"step_1",column:"gross_revenue"});
  expect(g.nodes[3]).toMatchObject({inputs:["step_2","step_3"]});
 });
 it("plans a natural-language dependent threshold question",()=>expect(graph("What percentage of rows have gross revenue above its average?").nodes.map(n=>n.kind)).toEqual(["aggregate","threshold","aggregate","formula"]));
 it("deduplicates identical aggregate subexpressions",()=>expect(graph("ratio(total gross revenue, total gross_revenue)").nodes).toHaveLength(2));
 it("supports quoted delimiters and existing natural phrasing",()=>{
  expect(graph("share(total gross revenue where segment = 'A,B', total gross revenue)").nodes).toHaveLength(3);
  expect(graph("Share of total gross_revenue versus total net_revenue").nodes).toHaveLength(3);
 });
 it("clarifies semantic ambiguity at any depth",()=>expect(planAnalysisGraph("ratio(total revenue, count rows)",data)).toMatchObject({kind:"clarify",message:expect.stringContaining("net_revenue")}));
 it("rejects arbitrary functions, SQL and grouped operands",()=>{
  for(const q of ["eval(total gross revenue, count rows)","ratio(total gross revenue by segment,count rows)","ratio(total gross revenue, SELECT 1)","ratio(total gross revenue, count rows, count rows)"])expect(planAnalysisGraph(q,data).kind).toBe("unsupported");
 });
 it("topologically sorts nodes independent of input order",()=>{
  const g=graph("ratio(total gross revenue,count rows)");
  expect(orderGraph({...g,nodes:[...g.nodes].reverse()},data).map(n=>n.id)).toEqual(["step_1","step_2","step_3"]);
 });
 it("rejects cycles and missing dependencies before any execution",async()=>{
  const g=graph("ratio(total gross revenue,count rows)");
  const run=vi.fn();
  for(const id of ["step_3","step_99"]){
   const invalid={...g,nodes:g.nodes.map(n=>n.kind==="formula"?{...n,inputs:[id,"step_2"]}:n)} as AnalysisGraph;
   await expect(executeAnalysisGraph(invalid,data,run)).rejects.toThrow(/cycle|Missing/);
  }
  expect(run).not.toHaveBeenCalled();
 });
 it("rejects unreachable nodes and duplicate identifiers",()=>{
  const g=graph("ratio(total gross revenue,count rows)");
  expect(()=>orderGraph({...g,output:"step_1"},data)).toThrow(/Unreachable/);
  expect(()=>orderGraph({...g,nodes:[...g.nodes,g.nodes[0]]},data)).toThrow(/duplicate/);
 });
 it("executes dependent threshold and percentage against independent data",async()=>{
  const g=graph("share(count_above(gross revenue, average gross revenue), count rows)");
  const run=vi.fn().mockResolvedValueOnce(scalarResult("avg",30)).mockResolvedValueOnce(scalarResult("row_count",1)).mockResolvedValueOnce(scalarResult("row_count",3)).mockResolvedValueOnce(scalarResult("result",100/3));
  const out=await executeAnalysisGraph(g,data,run);
  expect(run.mock.calls[1][0]).toContain("> 30");
  expect(out.result.rows[0].result).toBe(100/3);
  expect(out.evidence.every(e=>e.verification==="verified")).toBe(true);
 });
 it("blocks a corrupt dependency before computing descendants",async()=>{
  const g=graph("count_above(gross revenue,average gross revenue)");
  const run=vi.fn().mockResolvedValue(scalarResult("avg",999));
  await expect(executeAnalysisGraph(g,data,run)).rejects.toThrow(/independently verified/);
  expect(run).toHaveBeenCalledTimes(1);
 });
 it("blocks corrupt final computation",async()=>{
  const g=graph("ratio(total gross revenue,count rows)");
  const ans=g.nodes.filter(n=>n.kind==="aggregate").map(n=>evaluatePlan(n.plan,data));
  const run=vi.fn().mockResolvedValueOnce(ans[0]).mockResolvedValueOnce(ans[1]).mockResolvedValueOnce(scalarResult("result",999));
  await expect(executeAnalysisGraph(g,data,run)).rejects.toThrow(/Final calculation/);
 });
 it("blocks zero denominator without executing final SQL",async()=>{
  const g=graph("ratio(total gross revenue,count rows where gross revenue < 0)");
  const run=vi.fn().mockResolvedValueOnce(scalarResult("sum",90)).mockResolvedValueOnce(scalarResult("row_count",0));
  await expect(executeAnalysisGraph(g,data,run)).rejects.toThrow(/denominator/);
  expect(run).toHaveBeenCalledTimes(2);
 });
});
