import { useEffect, useId, useRef, useState } from "react";
import { DEMO_ROWS, DEMO_VIEWS, DEMO_WEEKS } from "../lib/landingDemo";
import { WorkspaceIcon } from "./WorkspaceIcon";

const amount = new Intl.NumberFormat("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });

function TrendChart() {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  const points = DEMO_WEEKS.map((row, i) => ({ ...row, x: 44 + i * 302 / (DEMO_WEEKS.length - 1), y: 118 - row.value / 100000 * 104 }));
  const line = points.map(p => `${p.x},${p.y}`).join(" ");
  return <div className="hero-trend">
    <svg viewBox="0 0 360 144" className="hero-trend-svg" aria-label="Weekly revenue, October to December 2025, first and final weeks are partial" role="img">
      <defs><linearGradient id={id} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor="currentColor" stopOpacity=".25"/><stop offset="100%" stopColor="currentColor" stopOpacity="0"/></linearGradient></defs>
      {[0, 50000, 100000].map(v => <g key={v}><line x1="43" x2="347" y1={118-v/100000*104} y2={118-v/100000*104} className="hero-trend-grid"/><text x="2" y={121-v/100000*104} className="hero-trend-label">{compact.format(v)}</text></g>)}
      <polygon points={`44,118 ${line} 346,118`} fill={`url(#${id})`} className="hero-trend-area"/>
      <polyline points={line} pathLength="1" stroke="currentColor" fill="none" strokeWidth="2.4" strokeLinejoin="round" strokeLinecap="round" className="hero-trend-line"/>
      {points.map((p,i) => <circle key={p.label} cx={p.x} cy={p.y} r="2.6" className="hero-trend-point" style={{ animationDelay: `${i*36}ms` }}><title>{p.label}: {amount.format(p.value)}</title></circle>)}
      <text x="44" y="138" className="hero-trend-label">Oct</text><text x="181" y="138" className="hero-trend-label">Nov</text><text x="310" y="138" className="hero-trend-label">Dec</text>
    </svg>
    <p className="hero-chart-note">Weekly revenue · first and last weeks are partial</p>
  </div>;
}

export function TerminalDemo({ onViewChange }: { onViewChange?: (index: number) => void } = {}) {
  const [index, setIndex] = useState(0);
  const [playing, setPlaying] = useState(() => typeof window.matchMedia !== "function" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const pausedByPointer = useRef(false);
  const pausedByFocus = useRef(false);
  const stageRef = useRef<HTMLDivElement>(null);
  const visible = useRef(true);
  useEffect(() => {
    const el = stageRef.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    const shown = new Set<Element>();
    const observer = new IntersectionObserver(entries => {
      for (const entry of entries) {
        if (entry.isIntersecting) shown.add(entry.target);
        else shown.delete(entry.target);
      }
      visible.current = shown.size > 0;
    });
    observer.observe(el.closest("main")?.querySelector(".agent-hero") ?? el);
    if (el.closest("main")) observer.observe(el);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && visible.current && !pausedByPointer.current && !pausedByFocus.current) setIndex(i => (i + 1) % DEMO_VIEWS.length);
    }, 7000);
    return () => window.clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (e: MediaQueryListEvent) => { if (e.matches) setPlaying(false); };
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);
  useEffect(() => { onViewChange?.(index); }, [index, onViewChange]);
  const view = DEMO_VIEWS[index];
  const dimension = view.id === "trend" ? "DATE_TRUNC('week', date)" : view.id;
  const sql = `SELECT ${dimension},
       ROUND(SUM(revenue), 2) AS total
FROM data
GROUP BY 1
ORDER BY ${view.id === "trend" ? "1" : "total DESC"};`;

  return (
    <div className="hero-demo-stage hero-prism" ref={stageRef} data-playing={playing} onMouseEnter={() => { pausedByPointer.current = true; }} onMouseLeave={() => { pausedByPointer.current = false; }} onFocusCapture={() => { pausedByFocus.current = true; }} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) pausedByFocus.current = false; }}>
      <div className="example-bar">
        <div><WorkspaceIcon name="table" width={17}/> Sample analysis <span> / </span><small>{DEMO_ROWS.toLocaleString("en-US")} sales records</small></div>
        <div className="prism-controls" role="group" aria-label="Sample analysis views">
          {DEMO_VIEWS.map((item,i) => <button type="button" key={item.id} aria-pressed={index === i} onClick={() => { setIndex(i); setPlaying(false); }}>{item.title}</button>)}
          <button type="button" className="prism-play" aria-label={playing ? "Pause automatic demo" : "Play automatic demo"} title={playing ? "Pause charts and headline" : "Play charts and headline"} onClick={() => { pausedByFocus.current = false; pausedByPointer.current = false; setPlaying(p => !p); }}><WorkspaceIcon name={playing ? "pause" : "play"} width={15} height={15}/></button>
        </div>
      </div>
      <div className="example-body">
        <div className="example-question" key={view.id}>
          <div className="example-label"><WorkspaceIcon name="spark" width={16}/> Sample question</div>
          <h2>{view.question}</h2>
          <p>{view.id === "region" ? "North leads all four regions, followed by West and South." : view.id === "product" ? "Widget C generated the most revenue, followed by Widget A." : "Weekly revenue peaked in the week of October 6. The first and last weeks are partial."}</p>
          <details onToggle={e => { if (e.currentTarget.open) setPlaying(false); }}>
            <summary><WorkspaceIcon name="code" width={16}/> View sample SQL <WorkspaceIcon name="chevron" width={14}/></summary>
            <pre>{sql}</pre>
          </details>
        </div>
        <div className="prism-card">
          <div className="prism-result" key={view.id}>
            <div className="prism-metric"><span>{view.caption}</span><strong>{amount.format(view.metric)}</strong></div>
            {view.id === "trend" ? <TrendChart/> : <div className="prism-chart" role="img" aria-label={`Revenue ${view.title.toLowerCase()}`}>
              <div className="prism-chart-grid" aria-hidden="true"/>
              {view.rows.map((row,i) => <div className="prism-column" key={row.label} aria-label={`${row.label}: ${amount.format(row.value)}`} title={`${row.label}: ${amount.format(row.value)}`}>
                <span className="prism-column-value">{compact.format(row.value)}</span>
                <div className="prism-column-area"><div className="prism-column-fill" style={{height:`${row.value / view.rows[0].value*100}%`,animationDelay:`${i*100}ms`}}/></div>
                <span className="prism-column-label">{row.label}</span>
              </div>)}
            </div>}
          </div>
        </div>
      </div>
    </div>
  );
}
