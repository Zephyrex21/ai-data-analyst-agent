import {describe,it,expect,vi,afterEach} from "vitest";
import {generateQuery} from "./llm";

afterEach(()=>vi.unstubAllGlobals());
describe("model response compatibility",()=>{
  it("retries only an explicitly invalid model response once and recovers simple SQL",async()=>{
    const fetcher=vi.fn()
      .mockResolvedValueOnce(Response.json({reason:"invalid_model_response",error:"Invalid analytical plan"},{status:502}))
      .mockResolvedValueOnce(Response.json({engine:"sql",code:"SELECT COUNT(*) AS n FROM data",provider:"groq"}));
    vi.stubGlobal("fetch",fetcher);
    const result=await generateQuery("count rows","Table name: data");
    expect(fetcher).toHaveBeenCalledTimes(2);
    expect(JSON.parse(fetcher.mock.calls[0][1].body).planVersion).toBe(1);
    expect(JSON.parse(fetcher.mock.calls[1][1].body).planVersion).toBeUndefined();
    expect(result.plan).toMatchObject({operation:"count_rows"});
    expect(result.planSource).toBe("sql_recovery");
  });
  it("does not retry provider failures or rate limiting",async()=>{
    const fetcher=vi.fn().mockResolvedValue(Response.json({error:"Busy"},{status:429}));
    vi.stubGlobal("fetch",fetcher);
    await expect(generateQuery("count rows","Table name: data")).rejects.toThrow("Busy");
    expect(fetcher).toHaveBeenCalledTimes(1);
  });
});
