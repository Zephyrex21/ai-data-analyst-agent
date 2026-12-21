import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ResultPanel } from "./ResultPanel";
import { ResultTable } from "./ResultTable";
import { chartNumber } from "../lib/chartSelection";
import type { QueryResult } from "../lib/duckdb";

vi.mock("./ResultChart", () => ({ ResultChart: () => createElement("p", null, "Chart") }));
const { download } = vi.hoisted(() => ({ download: vi.fn() }));
vi.mock("../lib/downloadCsv", () => ({ downloadResultAsCsv: download }));
const result: QueryResult = { columns: ["name", "value"], rows: Array.from({ length: 30 }, (_, i) => ({ name: "Row " + (i + 1), value: i + 1 })) };

describe("result presentation", () => {
  let root: Root, host: HTMLDivElement;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    download.mockClear();
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
  function click(selector: string) { act(() => host.querySelector<HTMLButtonElement>(selector)!.click()); }
  it("pages and sorts numeric results, exporting all rows in sorted order", () => {
    act(() => root.render(createElement(ResultTable, { result, questionForFilename: "test" })));
    expect(host.querySelectorAll("tbody tr")).toHaveLength(25);
    click('[aria-label="Next page"]');
    expect(host.querySelectorAll("tbody tr")).toHaveLength(5);
    click('[title="Sort by value"]');
    click('[title="Sort by value"]');
    expect(host.querySelector("tbody tr")?.textContent).toContain("Row 30");
    click(".result-table-toolbar button");
    expect(download.mock.calls[0][0].rows).toHaveLength(30);
    expect(download.mock.calls[0][0].rows[0].value).toBe(30);
    expect(result.rows[0].value).toBe(1);
  });
  it("renders a scalar metric without offering inappropriate chart types", () => {
    act(() => root.render(createElement(ResultPanel, { result: { columns: ["total"], rows: [{ total: 100 }] }, spec: null, forceTable: false, question: "total" })));
    expect(host.querySelector(".result-metric strong")?.textContent).toBe("100");
    expect(host.querySelector(".result-view-switch")).toBeNull();
  });
  it("shows a single friendly answer metric without a duplicate table and preserves CSV", () => {
    const scalar={columns:["sum"],rows:[{sum:180}]};
    act(() => root.render(createElement(ResultPanel,{result:scalar,spec:null,forceTable:false,question:"Total revenue for North",answerMode:true,metricLabel:"Total revenue",scope:"Region = North"})));
    expect(host.textContent).toContain("Total revenue");
    expect(host.textContent).toContain("For Region = North");
    expect(host.querySelector("table")).toBeNull();
    click(".result-answer-actions button");
    expect(download).toHaveBeenCalledWith(scalar,"Total revenue for North");
  });
  it("honors the table override and disables invalid donuts", () => {
    act(() => root.render(createElement(ResultPanel, { result, spec: { type: "bar", labelKey: "name", valueKey: "value" }, forceTable: true, question: "test" })));
    expect(host.querySelector('[title="Table"]')?.getAttribute("aria-pressed")).toBe("true");
    expect(host.querySelector<HTMLButtonElement>('[title^="Donut charts require"]')?.disabled).toBe(true);
  });
  it("preserves real zero separately from absent or invalid values", () => {
    expect(chartNumber(0)).toBe(0);
    for (const v of [null, undefined, "", " ", false, Infinity, "invalid"]) expect(chartNumber(v)).toBeNull();
  });
});
