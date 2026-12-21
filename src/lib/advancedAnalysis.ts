import type { ParsedCsv } from "./csv";
import { chartNumber } from "./chartSelection.ts";

export const ANALYSIS_VERSION = 1;
export const MAX_PROFILE_COLUMNS = 32;
export const MAX_OUTLIER_PREVIEW = 200;
export type Period = "day" | "week" | "month";
export type AnalysisSettings = {
  metric: string;
  date: string | null;
  period: Period;
  aggregation: "sum" | "mean";
  horizon: number;
};

function finite(n: number) {
  if (!Number.isFinite(n)) throw new Error("Numeric overflow. Try a smaller range of measurements.");
  return n;
}

export function quantile(sorted: number[], p: number) {
  if (!sorted.length) return null;
  if (!Number.isFinite(p) || p < 0 || p > 1) throw new Error("Invalid quantile.");
  const index = (sorted.length - 1) * p;
  const low = Math.floor(index), high = Math.ceil(index), weight = index-low;
  return finite(sorted[low]*(1-weight)+sorted[high]*weight);
}

export function describeColumn(data: ParsedCsv, name: string) {
  const values: number[] = [];
  let missing = 0, invalid = 0;
  let mean = 0, m2 = 0;
  for (const row of data.rows) {
    const raw = row[name];
    if (!raw?.trim()) { missing++; continue; }
    const n = chartNumber(raw);
    if (n === null) { invalid++; continue; }
    values.push(n);
    const delta = n-mean;
    mean += delta/values.length;
    m2 += delta*(n-mean);
  }
  values.sort((a,b)=>a-b);
  const count = values.length;
  const q1 = quantile(values,.25), median = quantile(values,.5), q3 = quantile(values,.75);
  return { column:name, count, missing, invalid, mean:count ? finite(mean) : null,
    sd:count > 1 ? finite(Math.sqrt(Math.max(0,m2/(count-1)))) : null,
    min:values[0] ?? null, max:values[count-1] ?? null, q1, median,q3 };
}

export type ColumnStatistics = ReturnType<typeof describeColumn>;

export function detectOutliers(data: ParsedCsv, stats: ColumnStatistics) {
  if (stats.count < 4 || stats.q1 === null || stats.q3 === null) {
    return { count:0, lower:null, upper:null, rows:[] as { row:number; value:number; side:string }[], note:"At least four valid measurements are needed for IQR screening." };
  }
  const iqr = finite(stats.q3 - stats.q1);

  const lower = finite(stats.q1 - 1.5*iqr), upper = finite(stats.q3 + 1.5*iqr);
  let count = 0;
  const rows: {row:number;value:number;side:string}[] = [];
  data.rows.forEach((row,i)=>{
    const value = chartNumber(row[stats.column]);
    if (value === null || (value >= lower && value <= upper)) return;
    count++;
    if (rows.length < MAX_OUTLIER_PREVIEW) rows.push({row:i+1,value,side:value < lower ? "Low" : "High"});
  });
  return {count,lower,upper,rows,note:iqr===0?"IQR is zero, so any deviation from the shared quartile value is flagged. Review these flags carefully.":null};
}

const DAY = 86400000;
// Accept only unambiguous calendar dates, rejecting JS rollover and locale ambiguity.
function parseDay(raw: string | undefined) {
  const text = raw?.trim() ?? "";
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const ms = Date.parse(text+"T00:00:00.000Z");
  return Number.isFinite(ms) && new Date(ms).toISOString().slice(0,10) === text ? ms/DAY : null;
}
function bucket(day: number, period: Period) {
  if (period === "day") return day;
  if (period === "week") return Math.floor((day+3)/7);
  const date = new Date(day*DAY);
  return date.getUTCFullYear()*12+date.getUTCMonth();
}
function label(key: number, period: Period) {
  if (period === "day") return new Date(key*DAY).toISOString().slice(0,10);
  if (period === "week") return new Date((key*7-3)*DAY).toISOString().slice(0,10);
  return String(Math.floor(key/12)).padStart(4,"0")+"-"+String((key%12)+1).padStart(2,"0");
}
function fit(values: number[]) {
  const center = (values.length-1)/2;
  // Centered least-squares fit of equally spaced periods.
  let mean = 0;
  values.forEach((v,i)=>{ mean += (v-mean)/(i+1); });
  let numerator = 0, denominator = 0;
  values.forEach((v,i)=>{const x=i-center; numerator += x*(v-mean); denominator += x*x;});
  const slope = finite(numerator/denominator);
  return (x:number) => finite(mean+slope*(x-center));
}
function errorMean(actual: number[], predicted: number[]) {
  let mean = 0;
  actual.forEach((a,i)=>{ const error=finite(Math.abs(a-predicted[i])); mean+=(error-mean)/(i+1); });
  return finite(mean);
}

export function analyzeTimeSeries(data: ParsedCsv, settings: AnalysisSettings) {
  if (settings.date === null) return null;
  const groups = new Map<number,{sum:number;count:number}>();
  let invalidDate=0, invalidValue=0;
  for (const row of data.rows) {
    const day = parseDay(row[settings.date]);
    if (day === null) { invalidDate++; continue; }
    const value = chartNumber(row[settings.metric]);
    if (value === null) { invalidValue++; continue; }
    const key = bucket(day,settings.period);
    const group = groups.get(key) ?? {sum:0,count:0};
    group.sum=finite(group.sum+value); group.count++;
    groups.set(key,group);
    if (groups.size > 2000) throw new Error("More than 2,000 observed periods. Choose a coarser frequency.");
  }
  const keys = [...groups.keys()].sort((a,b)=>a-b);
  const observed = keys.map(key=>({period:label(key,settings.period),value:finite(groups.get(key)!.sum/(settings.aggregation==="mean" ? groups.get(key)!.count : 1))}));
  const missingPeriods = keys.length ? keys.at(-1)!-keys[0]+1-keys.length : 0;
  const base = {observed,invalidDate,invalidValue,missingPeriods};
  const forecast: {period:string;value:number}[] = [];
  if (keys.length < 5 || missingPeriods) {
    return {...base,forecast,validation:null,note:keys.length < 5 ? "At least five observed periods are required for a forecast." : "The time series contains missing periods. Forecasting is disabled until the series is contiguous."};
  }
  const values = observed.map(o=>o.value);
  const testCount = Math.max(1,Math.floor(values.length*.2));
  const training = values.slice(0,-testCount), actual = values.slice(-testCount);
  const trained = fit(training);
  const validation = {train:training.length,test:testCount,trendMAE:errorMean(actual,actual.map((_,i)=>trained(training.length+i))),
    naiveMAE:errorMean(actual,actual.map(()=>training.at(-1)!))};
  const predict = fit(values);
  for(let offset=1;offset<=settings.horizon;offset++) forecast.push({period:label(keys.at(-1)!+offset,settings.period),value:predict(values.length+offset-1)});
  return {...base,forecast,validation,note:null};
}

function validateSettings(data: ParsedCsv, settings: AnalysisSettings) {
  const columns = new Set(data.columns.map(c=>c.name));
  if (!columns.has(settings.metric) || (settings.date !== null && (!columns.has(settings.date) || settings.date === settings.metric))) throw new Error("Choose existing, distinct measurement and date columns.");
  if (!["day","week","month"].includes(settings.period) || !["sum","mean"].includes(settings.aggregation) ||
    !Number.isInteger(settings.horizon) || settings.horizon < 1 || settings.horizon > 12) throw new Error("Invalid period, aggregation or horizon.");
}

export function runAdvancedAnalysis(data: ParsedCsv, settings: AnalysisSettings) {
  validateSettings(data,settings);
  const numeric = data.columns.filter(c=>c.type==="number").map(c=>c.name);
  const names = [settings.metric,...numeric.filter(n=>n!==settings.metric)].slice(0,MAX_PROFILE_COLUMNS);
  const stats = names.map(name=>describeColumn(data,name));
  const outliers = detectOutliers(data,stats[0]);
  const timeSeries = analyzeTimeSeries(data,settings);
  return {stats,outliers,timeSeries,omitted:Math.max(0,new Set([settings.metric,...numeric]).size-names.length),settings:{...settings},fileName:data.fileName,totalRows:data.totalRows};
}
export type AnalysisReport = ReturnType<typeof runAdvancedAnalysis>;

export async function fingerprint(data: ParsedCsv) {
  // Hash the parsed schema and ordered records, independent of filename/format.
  const names = data.columns.map(c=>c.name);
  const bytes = new TextEncoder().encode(JSON.stringify([names,data.rows.map(row=>names.map(name=>row[name]??""))]));
  const hash = await crypto.subtle.digest("SHA-256",bytes);
  return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,"0")).join("");
}
export type Workflow = { version:1; sha256:string; settings:AnalysisSettings };
export async function createWorkflow(data: ParsedCsv, settings:AnalysisSettings): Promise<Workflow> {
  validateSettings(data,settings);
  return {version:ANALYSIS_VERSION,sha256:await fingerprint(data),settings:{...settings}};
}
export async function importWorkflow(data:ParsedCsv, text:string):Promise<AnalysisSettings> {
  if(text.length>65536) throw new Error("Workflow exceeds 64 KB.");
  const doc: unknown = JSON.parse(text);
  if (!doc || typeof doc!=="object") throw new Error("Invalid workflow.");
  const w = doc as Partial<Workflow>;
  const s = w.settings;
  if(w.version!==ANALYSIS_VERSION || typeof w.sha256!=="string" || !/^[a-f0-9]{64}$/.test(w.sha256) || !s ||
    typeof s.metric!=="string" || (s.date!==null && typeof s.date!=="string")) throw new Error("Unsupported or invalid workflow.");
  validateSettings(data,s);
  if (w.sha256!==await fingerprint(data)) throw new Error("This workflow belongs to a different parsed dataset. Load the original data first.");
  return {metric:s.metric,date:s.date,period:s.period,aggregation:s.aggregation,horizon:s.horizon};
}
