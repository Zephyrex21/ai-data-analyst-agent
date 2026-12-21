import {describe,it,expect} from "vitest";
import {validateSql} from "./sqlValidator";
import {buildSchemaDescription} from "./schema";
import {parseChartTweak} from "./chartTweaks";
import {parseJsonFile} from "./json";
import {normalizeHeaders, inferColumnType, assertTableSize} from "./csv";
import {readRequestObject} from "../../api/_lib/util";
import type {ParsedCsv} from "./csv";
const dataset:ParsedCsv={fileName:"test.csv",columns:[{name:"Sales Amount",type:"number"},{name:"DROP",type:"string"}],rows:[{"Sales Amount":"12345",DROP:"private-value"}],totalRows:1,warnings:[]};
describe("security and data integrity regressions",()=>{
  it("allows quoted names, including keyword-like identifiers",()=>{
    expect(validateSql('SELECT SUM("Sales Amount"), "DROP" FROM data GROUP BY "DROP"',dataset).valid).toBe(true);
  });
  it("caps nested and oversized SQL limits and avoids comment swallowing",()=>{
    expect(validateSql('SELECT * FROM (SELECT * FROM data LIMIT 2)',dataset).sql).toMatch(/LIMIT 5000$/);
    expect(validateSql('SELECT * FROM data LIMIT 999999',dataset).sql).toMatch(/LIMIT 5000$/);
    expect(validateSql('SELECT * FROM data -- trailing',dataset).sql).toMatch(/\nLIMIT 5000$/);
  });
  it("rejects external table access, comma joins and nested comments",()=>{
    for(const sql of ["SELECT * FROM read_csv_auto('private.csv')","SELECT * FROM data, 'private.csv'","SELECT * FROM data /* /* comment */ */","SELECT secret_function(1)"]) expect(validateSql(sql,dataset).valid).toBe(false);
  });
  it("withholds sample values while retaining schema",()=>{
    const description=buildSchemaDescription(dataset,false);
    expect(description).toContain("Sales Amount");
    expect(description).not.toContain("private-value");
    expect(description).not.toContain("12345");
  });
  it("does not mistake a new analytical question for a display tweak",()=>{
    expect(parseChartTweak("Show revenue by product in descending order")).toBeNull();
    expect(parseChartTweak("Show me a bar chart of sales in Q1")).toBeNull();
  });
  it("normalizes case-insensitive duplicate headers and preserves identifier-like strings",()=>{
    expect(normalizeHeaders(["Cost","cost",""])).toEqual(["Cost","cost_2","column_3"]);
    expect(inferColumnType(["001","002"])).toBe("string");
    expect(inferColumnType(["Infinity"])).toBe("string");
    expect(()=>assertTableSize(500,5000)).toThrow();
  });
  it("does not treat inherited properties as JSON data",async()=>{
    const result=await parseJsonFile(new File(['[{"__proto__":"first","constructor":"second"},{"x":1}]'],"test.json"));
    expect(Object.hasOwn(result.rows[0],"__proto__")).toBe(true);
    expect(result.rows[0]["__proto__"]).toBe("first");
    expect(result.rows[1]["constructor"]).toBe("");
  });
  it("rejects non-object and oversized JSON payloads",async()=>{
    for(const body of ["null","[]","123","{","{\"x\":\""+ "a".repeat(132000)+"\"}"]) {
      expect(await readRequestObject(new Request("https://example.com",{method:"POST",body}))).toBeNull();
    }
    expect(await readRequestObject(new Request("https://example.com",{method:"POST",body:'{"question":"ok"}'}))).toEqual({question:"ok"});
  });
});
