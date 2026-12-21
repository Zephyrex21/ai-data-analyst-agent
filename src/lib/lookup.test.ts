import { it, expect } from "vitest";
import { buildParsedTable, parseCsvFile } from "./csv";
import { planLookup } from "./lookup";

const source = buildParsedTable("sales.csv", ["id","lookup_name"], ["01","1","01"].map(id => ({id,lookup_name:"original"})));
const lookup = (...keys: string[]) => buildParsedTable("items.csv", ["sku","name"], keys.map(sku => ({sku,name:"a,b"})));
it("preserves every original row, leading zeros, quoted data and existing columns", async () => {
  const plan = planLookup(source, lookup("01"), "id","sku");
  expect(plan.matches).toBe(2);
  const joined = await parseCsvFile(plan.apply());
  expect(joined.rows.map(r => r.lookup_lookup_name)).toEqual(["a,b","","a,b"]);
  expect(joined.rows.map(r => r.lookup_name)).toEqual(["original","original","original"]);
});
it.each([["1","1"],[""],["99"]])("rejects ambiguous or unmatched keys %s", (...keys) => {
  expect(() => planLookup(source,lookup(...keys),"id","sku")).toThrow();
});
