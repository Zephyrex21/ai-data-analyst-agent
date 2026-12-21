import {describe,it,expect} from "vitest";
import Papa from "papaparse";
import {resultToCsvText} from "./downloadCsv";
describe("spreadsheet-safe CSV export",()=>{
  it("neutralizes formula-looking text in cells and headers while retaining numeric values",()=>{
    const columns=["=header","value","numeric","carriage"];
    const rows=[{"=header":"  =1+1",value:"@SUM(A1)",numeric:-2.75,carriage:"a\rb"},{"=header":"\ttext",value:"+hello",numeric:"-1e-5",carriage:"quoted, value"}];
    const parsed=Papa.parse(resultToCsvText({columns,rows})).data;
    expect(parsed).toEqual([["'=header","value","numeric","carriage"],["'  =1+1","'@SUM(A1)","-2.75","a\rb"],["'\ttext","'+hello","-1e-5","quoted, value"]]);
  });
  it("preserves raw engine data and protects minus-prefixed non-numeric strings",()=>{
    const rows=[{value:"-SUM(A1)"},{value:"＝1"},{value:"normal"},{value:"-0.005"}];
    expect(Papa.parse(resultToCsvText({columns:["value"],rows})).data).toEqual([["value"],["'-SUM(A1)"],["'＝1"],["normal"],["-0.005"]]);
    expect(rows[0].value).toBe("-SUM(A1)");
  });
});
