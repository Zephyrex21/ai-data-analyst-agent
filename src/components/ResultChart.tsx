import { useId, useSyncExternalStore } from "react";
import {
  BarChart, Bar, LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis,
  CartesianGrid, Tooltip, Legend, ResponsiveContainer, Label,
} from "recharts";
import { chartNumber, PIE_COLORS, type ChartSpec } from "../lib/chartSelection";
import type { QueryResult } from "../lib/duckdb";
import { formatDisplayValue } from "../lib/formatValue";
import { useTheme } from "../contexts/ThemeContext";

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
function subscribeMotion(callback: () => void) {
  if (typeof window.matchMedia !== "function") return () => {};
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
function reducedMotion() {
  return typeof window.matchMedia !== "function" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function ResultChart({ spec, result, accentColor }: { accentColor?: string; spec: ChartSpec; result: QueryResult }) {
  const { theme } = useTheme();
  const dark = theme === "dark";
  const motion = !useSyncExternalStore(subscribeMotion, reducedMotion, () => true);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const palette = PIE_COLORS[theme];
  const accent = accentColor || (dark ? "#a4adff" : "#4658e6");
  const text = dark ? "#a5adc1" : "#62697b";
  const foreground = dark ? "#f1f3fb" : "#161925";
  const surface = dark ? "#151822" : "#ffffff";
  const grid = dark ? "#303545" : "#e7e9f1";
  // Keep the original precision. Missing measurements become gaps, never zeros.
  const data = result.rows.map((row,i) => {
    const value = chartNumber(row[spec.valueKey]);
    const isForecast = !!spec.forecastStatusKey && row[spec.forecastStatusKey]==="Forecast";
    const nextIsForecast = !!spec.forecastStatusKey && result.rows[i+1]?.[spec.forecastStatusKey]==="Forecast";
    return {
      label: isForecast ? String(row[spec.labelKey]).replace(/^Forecast · /,"") : String(row[spec.labelKey] ?? "Missing"),
      value, observed:isForecast ? null : value, forecast:isForecast || nextIsForecast ? value : null,
    };
  });
  const total = data.reduce((sum, item) => sum + (item.value ?? 0), 0);
  const tooltip = {
    formatter: (value: unknown) => formatDisplayValue(value),
    contentStyle: { backgroundColor: surface, border: `1px solid ${grid}`, borderRadius: 10, fontSize: 13, color: foreground, boxShadow: "0 6px 24px #00000012" },
    labelStyle: { color: foreground, fontWeight: 600 },
    itemStyle: { color: foreground },
    cursor: { fill: dark ? "#ffffff08" : "#5353c709" },
  };
  const axis = { tick: { fontSize: 12, fill: text }, axisLine: false, tickLine: false };
  const shorten = (value: unknown) => String(value).length > 12 ? String(value).slice(0, 11) + "…" : String(value);
  const margin = { top: 16, right: 16, left: 0, bottom: 8 };
  return (
    <figure className="result-chart" aria-label={`${spec.valueKey} by ${spec.labelKey}, ${spec.type} chart`}>
      <figcaption className="result-chart-caption"><span>{spec.valueKey}</span><span>by {spec.labelKey}</span></figcaption>
      <div className="result-chart-canvas">
        <ResponsiveContainer width="100%" height="100%" minWidth={0}>
          {spec.type === "bar" ? (
            <BarChart data={data} margin={margin}>
              <defs><linearGradient id={id} x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={accent}/><stop offset="100%" stopColor={accent} stopOpacity={.62}/></linearGradient></defs>
              <CartesianGrid vertical={false} strokeDasharray="3 5" stroke={grid}/>
              <XAxis dataKey="label" {...axis} tickFormatter={shorten} minTickGap={18}/>
              <YAxis {...axis} width={60} tickFormatter={v => compact.format(v)}/>
              <Tooltip {...tooltip}/>
              <Bar dataKey="value" name={spec.valueKey} fill={`url(#${id})`} radius={[5, 5, 5, 5]} maxBarSize={60} activeBar={{ stroke: accent, strokeWidth: 1.5, fillOpacity: .85 }} isAnimationActive={motion} animationDuration={650}/>
            </BarChart>
          ) : spec.type === "line" ? (
            <LineChart data={data} margin={margin}>
              <CartesianGrid vertical={false} strokeDasharray="3 5" stroke={grid}/>
              <XAxis dataKey="label" {...axis} tickFormatter={shorten} minTickGap={18}/>
              <YAxis {...axis} width={60} tickFormatter={v => compact.format(v)}/>
              <Tooltip {...tooltip}/>
              {spec.forecastStatusKey && <Legend iconSize={12} wrapperStyle={{fontSize:12}}/>}
              {spec.forecastStatusKey && <Line type="linear" dataKey="forecast" name="Forecast" stroke={dark?"#5eead4":"#0d9488"} strokeWidth={2.5} strokeDasharray="6 4" dot={data.length<=20?{r:3}:false} connectNulls={false} isAnimationActive={motion} animationDuration={650}/>}
              <Line type="linear" dataKey={spec.forecastStatusKey ? "observed" : "value"} name={spec.forecastStatusKey ? "Observed" : spec.valueKey} stroke={accent} strokeWidth={2.5} dot={data.length <= 20 ? { r: 3, fill: surface, strokeWidth: 2 } : false} activeDot={{ r: 5 }} connectNulls={false} isAnimationActive={motion} animationDuration={650}/>
            </LineChart>
          ) : (
            <PieChart>
              <Tooltip {...tooltip}/>
              <Legend iconType="circle" iconSize={8} wrapperStyle={{ fontSize: 13, paddingTop: 12 }} formatter={value => <span style={{ color: text }}>{value}</span>}/>
              <Pie data={data} dataKey="value" nameKey="label" innerRadius="59%" outerRadius="88%" paddingAngle={2} stroke={surface} strokeWidth={2} isAnimationActive={motion} animationDuration={650}>
                {data.map((_, i) => <Cell key={i} fill={palette[i % palette.length]}/>)}
                <Label value={compact.format(total)} position="center" fill={foreground} fontSize={22} fontWeight={650}/>
              </Pie>
            </PieChart>
          )}
        </ResponsiveContainer>
      </div>
      <p className="result-chart-note">{data.length.toLocaleString("en-US")} data {data.length === 1 ? "point" : "points"}{data.some(d => d.value === null) ? " · Missing values omitted" : ""}</p>
    </figure>
  );
}
