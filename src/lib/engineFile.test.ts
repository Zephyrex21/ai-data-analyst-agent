import { describe, expect, it } from "vitest";
import { parseDataFile } from "./dataFile";
import { parseCsvFile } from "./csv";
import { createEngineFile } from "./engineFile";

describe("canonical execution input", () => {
  it("converts JSON with missing cells, commas, quotes and newlines into the same tabular data", async () => {
    const file = new File([JSON.stringify([{ region: 'North, "A"', revenue: 12 }, { region: "New\nYork" }])], "sales.json");
    const data = await parseDataFile(file);
    const engine = createEngineFile(data, file);
    expect(engine.name).toBe("sales.csv");
    const parsed = await parseCsvFile(engine);
    expect(parsed.columns.map(c => c.name)).toEqual(data.columns.map(c => c.name));
    expect(parsed.rows).toEqual(data.rows);
  });
  it("preserves normalized column order and missing values from a real Excel workbook", async () => {
    const XLSX = await import("xlsx");
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet([["Name", "Total"], ["A", 42], ["B", ""]]), "Sales");
    const contents = XLSX.write(workbook, { type: "array", bookType: "xlsx" }) as ArrayBuffer;
    const original = new File([contents], "quarter.xlsx", { lastModified: 123 });
    const data = await parseDataFile(original);
    const engine = createEngineFile(data, original);
    expect(engine.lastModified).toBe(123);
    expect((await parseCsvFile(engine)).rows).toEqual(data.rows);
  });
});
