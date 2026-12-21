import type { ParsedCsv } from "./csv";
import { analyzeTimeSeries, describeColumn, detectOutliers } from "./advancedAnalysis";

const forecastValues = [32,40,48,56,64,72];
const qualityValues = [12,14,15,16,17,18,19,20,72];
function dataset(name:string, field:string, values:number[]):ParsedCsv {
  return {
    fileName:name, columns:[{name:"date",type:"date"},{name:field,type:"number"}],
    rows:values.map((value,i)=>({date:"2026-01-"+String(i+1).padStart(2,"0"),[field]:String(value)})),
    totalRows:values.length,warnings:[],
  };
}
export const trendData=dataset("daily-revenue-demo.csv","revenue",forecastValues);
export const measurementData=dataset("measurements-demo.csv","measurement",qualityValues);
export const trendDemo=analyzeTimeSeries(trendData,{metric:"revenue",date:"date",period:"day",aggregation:"sum",horizon:3})!;
export const statsDemo=describeColumn(measurementData,"measurement");
export const outlierDemo=detectOutliers(measurementData,statsDemo);
export const preparationDemo="region,units\nNorth,12\nNorth,12\nWest,8\nSouth,\nEast,6\n";
export const agentDemo="region,revenue\nNorth,120\nWest,80\nNorth,60\nSouth,45\n";
export function showcaseCsv(data:ParsedCsv) {
  const names=data.columns.map(c=>c.name);
  return [names.join(","),...data.rows.map(row=>names.map(name=>row[name]).join(","))].join("\n");
}
