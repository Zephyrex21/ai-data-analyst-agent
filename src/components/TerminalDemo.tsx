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
    const observer = new IntersectionObserver(([entry]) => { visible.current = entry.isIntersecting; el.dataset.inview = String(entry.isIntersecting); });
    observer.observe(el);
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

  return (
    <div className="hero-demo-stage" ref={stageRef} data-playing={playing} onMouseEnter={() => { pausedByPointer.current = true; }} onMouseLeave={() => { pausedByPointer.current = false; }} onFocusCapture={() => { pausedByFocus.current = true; }} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) pausedByFocus.current = false; }}>
      <div className="hero-demo-halo" aria-hidden="true"/><div className="hero-demo-orbit orbit-one" aria-hidden="true"/><div className="hero-demo-orbit orbit-two" aria-hidden="true"/>
      <div className="hero-signal-field" aria-hidden="true"><div className="hero-signal-ring ring-inner"><i/><i/><i/></div><div className="hero-signal-ring ring-outer"><i/><i/><i/></div><div className="hero-signal-ring ring-cross"><i/><i/></div><span className="hero-signal-core"/></div>
      <div className="hero-data-stream" aria-hidden="true">{Array.from({length:12}, (_,i) => <i key={i} style={{ animationDelay: `${i*-.31}s` }}/>)}</div>
      <div className="hero-float hero-float-file" aria-hidden="true"><span className="hero-float-icon"><WorkspaceIcon name="file" width={17} height={17}/></span><span><strong>sales.csv</strong><small>{DEMO_ROWS.toLocaleString("en-US")} rows</small></span></div>
      <div className="hero-dashboard">
        <header className="hero-dashboard-header">
          <span className="hero-dashboard-brand"><span className="hero-dashboard-logo"><WorkspaceIcon name="logo" width={19} height={19}/></span><span><strong>Analysis workspace</strong><small>Sample sales data</small></span></span>
          <span className="hero-demo-label"><span/> Demo preview</span>
        </header>
        <div className="hero-dashboard-body">
          <div className="hero-query-row"><span className="hero-query-icon"><WorkspaceIcon name="spark" width={17} height={17}/></span><p key={view.id} className="hero-query-text">{view.question}</p></div>
          <div className="hero-demo-tabs" role="group" aria-label="Sample analysis views">
            {DEMO_VIEWS.map((item,i) => <button type="button" key={item.id} aria-pressed={index === i} onClick={() => { setIndex(i); setPlaying(false); }}>{item.title}</button>)}
            <button type="button" className="hero-demo-play" aria-label={playing ? "Pause automatic demo" : "Play automatic demo"} title={playing ? "Pause charts and headline" : "Play charts and headline"} onClick={() => setPlaying(p => !p)}><WorkspaceIcon name={playing ? "pause" : "play"} width={14} height={14}/></button>
          </div>
          <div className="hero-preview-result" key={view.id}>
            <div className="hero-metric-row"><div><p>{view.caption}</p><strong>{amount.format(view.metric)}</strong></div><span className="hero-metric-icon"><WorkspaceIcon name={view.id === "trend" ? "line" : "bar"} width={22} height={22}/></span></div>
            {view.id === "trend" ? <TrendChart/> : <div className="hero-demo-bars" aria-label={`Revenue ${view.title.toLowerCase()}`}>{view.rows.map((row,i) => <div className="hero-bar-row" key={row.label} aria-label={`${row.label}: ${amount.format(row.value)}`}>
              <span>{row.label}</span><div className="hero-bar-track"><div className="hero-bar-fill" style={{ width: `${row.value / view.rows[0].value*100}%`, animationDelay: `${i*80}ms`, opacity: 1-i*.12 }}/></div><strong title={amount.format(row.value)}>{compact.format(row.value)}</strong>
            </div>)}</div>}
          </div>
        </div>
        <footer className="hero-dashboard-footer"><span><WorkspaceIcon name="code" width={14} height={14}/> SQL / DuckDB</span><span className="hero-data-source"><WorkspaceIcon name="check" width={14} height={14}/> From bundled dataset</span></footer>
      </div>
      <div className="hero-float hero-float-proof" aria-hidden="true"><span className="hero-proof-icon"><WorkspaceIcon name="check" width={18} height={18}/></span><span><strong>Data-backed answer</strong><small>Actual sample totals</small></span></div>
    </div>
  );
}
