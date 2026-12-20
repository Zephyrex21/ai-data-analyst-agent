import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { DEMO_PRODUCTS, DEMO_REGIONS, DEMO_ROWS, DEMO_TOTAL, DEMO_WEEKS } from "./landingDemo";

describe("homepage preview data", () => {
  it("matches the actual shipped CSV, including every week", () => {
    const rows = readFileSync("public/sample-sales-data.csv", "utf-8").trim().split(/\r?\n/).slice(1).map(line => line.split(","));
    expect(rows).toHaveLength(DEMO_ROWS);
    const region = new Map<string, number>(), product = new Map<string, number>(), week = new Map<string, number>();
    let total = 0;
    for (const [date, r, p, , revenue] of rows) {
      const cents = Math.round(Number(revenue) * 100);
      total += cents;
      const monday = new Date(date + "T00:00:00Z");
      monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
      for (const [map, key] of [[region,r],[product,p],[week,monday.toISOString().slice(0,10)]] as const) {
        map.set(key, (map.get(key) ?? 0) + cents);
      }
    }
    expect(total).toBe(Math.round(DEMO_TOTAL * 100));
    for (const [values, map] of [[DEMO_REGIONS,region],[DEMO_PRODUCTS,product],[DEMO_WEEKS,week]] as const) {
      expect(values).toHaveLength(map.size);
      for (const row of values) expect(Math.round(row.value * 100)).toBe(map.get(row.label));
    }
  });
});
