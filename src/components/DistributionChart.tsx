import { CartesianGrid, ResponsiveContainer, Scatter, ScatterChart, Tooltip, XAxis, YAxis } from "recharts";
import { histogram } from "../lib/distribution";
import { chartNumber } from "../lib/chartSelection";
import type { QueryResult } from "../lib/duckdb";
import { ResultChart } from "./ResultChart";

export function DistributionChart({result, fields, mode, color}:{
  result: QueryResult; fields: string[]; mode:"scatter"|"histogram"; color:string;
}) {
  const [x,y] = fields;
  if (mode === "histogram") {
    const rows = histogram(result,x);
    return rows.length ? <><p className="result-chart-note">Distribution of {x} · non-missing values</p>
      <ResultChart spec={{labelKey:"range",valueKey:"count",type:"bar"}} result={{columns:["range","count"],rows}} accentColor={color}/></>
      : <p className="result-export-status">No plottable values.</p>;
  }
  const points = result.rows.flatMap(row => {
    const a=chartNumber(row[x]), b=chartNumber(row[y]);
    return a===null || b===null ? [] : [{a,b}];
  });
  return <figure className="result-chart">
    <figcaption className="result-chart-caption">{y} by {x}</figcaption>
    <div className="result-chart-canvas"><ResponsiveContainer width="100%" height="100%" minWidth={0}>
      <ScatterChart margin={{top:18,right:20,bottom:8,left:0}}>
        <CartesianGrid stroke="var(--color-border)" strokeDasharray="3 5"/>
        <XAxis type="number" dataKey="a" name={x} domain={["auto","auto"]} tick={{fontSize:12}}/>
        <YAxis type="number" dataKey="b" name={y} domain={["auto","auto"]} tick={{fontSize:12}}/>
        <Tooltip contentStyle={{backgroundColor:"var(--color-surface)",borderRadius:10}}/>
        <Scatter data={points} fill={color || "var(--color-accent)"} opacity={0.8} isAnimationActive={false}/>
      </ScatterChart>
    </ResponsiveContainer></div>
    <p className="result-chart-note">{points.length} complete pairs · X = {x} · Y = {y}</p>
  </figure>;
}
