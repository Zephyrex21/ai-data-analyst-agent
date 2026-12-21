import {describe,it,expect,vi,afterEach} from "vitest";
import {category,parseUsage} from "./telemetry";
import {generateQuery} from "./llm";
import {callWithFallback} from "../../api/providers/index";
afterEach(()=>vi.unstubAllGlobals());
describe("phase 4 instrumentation",()=>{
 it("distinguishes absent usage from zero and rejects malformed values",()=>expect(parseUsage(0,-1)).toEqual({inputTokens:0,outputTokens:null}));
 it("categorizes structured output, network and provider failures",()=>{
  expect(category(502,"invalid_model_response")).toBe("structured_output");expect(category(0)).toBe("network");expect(category(429)).toBe("rate_limit");expect(category(504)).toBe("timeout");expect(category(502)).toBe("provider_or_server");
 });
 it("captures first failed and corrected request separately without extra telemetry calls",async()=>{
  const fetch=vi.fn().mockResolvedValueOnce(new Response(JSON.stringify({reason:"invalid_model_response",error:"bad",telemetry:[{provider:"groq",ms:10,status:200,inputTokens:50,outputTokens:4}]}),{status:502,headers:{"Content-Type":"application/json"}})).mockResolvedValueOnce(new Response(JSON.stringify({engine:"sql",code:"SELECT SUM(revenue) FROM data",provider:"groq",telemetry:[{provider:"groq",ms:20,status:200,inputTokens:30,outputTokens:8}]}),{headers:{"Content-Type":"application/json"}}));
  vi.stubGlobal("fetch",fetch);const report=vi.fn();
  const answer=await generateQuery("q","schema",null,[],"groq",undefined,true,report);
  expect(answer.planSource).toBe("sql_recovery");expect(fetch).toHaveBeenCalledTimes(2);
  expect(report.mock.calls.map(([m])=>m.category)).toEqual(["structured_output","success"]);
 });
 it("distinguishes all-provider outage from rate limit and captures usage",async()=>{
  const original=process.env;process.env={GROQ_API_KEY:"test"};
  try{
   vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:true,json:async()=>({choices:[{message:{content:"ok"}}],usage:{prompt_tokens:19,completion_tokens:7}})}));
   const good=await callWithFallback("groq","s","u",()=>{});
   expect(good.telemetry[0]).toMatchObject({provider:"groq",status:200,inputTokens:19,outputTokens:7});
   vi.stubGlobal("fetch",vi.fn().mockResolvedValue({ok:false,status:503,text:async()=>"unavailable"}));
   await expect(callWithFallback("groq","s","u",()=>{})).rejects.toMatchObject({status:502,attempts:[{provider:"groq",status:502,inputTokens:null,outputTokens:null}]});
  }finally{process.env=original;}
 });
});
