import { useEffect, useRef, useState, type CSSProperties } from "react";
import { WorkspaceIcon, type WorkspaceIconName } from "./WorkspaceIcon";

const STEPS: { label: string; detail: string; icon: WorkspaceIconName; artifact: string; example: string; explanation: string }[] = [
  { label: "Upload", detail: "Parse CSV, Excel or JSON locally.", icon: "file", artifact: "Dataset", example: "sales.csv → rows + columns", explanation: "Read the file, infer its column types and prepare a normalized dataset for the execution engines." },
  { label: "Ask", detail: "Describe what you want to find.", icon: "chat", artifact: "Question", example: "Which region leads in revenue?", explanation: "Use the question and selected schema context to prepare an analysis request." },
  { label: "Route & validate", detail: "Generate and check analysis code.", icon: "shield", artifact: "Generated SQL", example: "SELECT region, SUM(revenue) ...", explanation: "Choose SQL or Python, generate code and validate it before attempting execution." },
  { label: "Execute", detail: "Run SQL or Python in the browser.", icon: "cpu", artifact: "Compute", example: "DuckDB-WASM / Pyodide", explanation: "Execute the generated analysis locally. Failures can be retried with error feedback." },
  { label: "Explore", detail: "Inspect numbers, charts and tables.", icon: "bar", artifact: "Result", example: "North · 361,540.22", explanation: "Return the computed result. Inspect the evidence, switch visualization or export the data." },
];

export function ArchitectureVisual() {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(() => typeof window.matchMedia !== "function" || !window.matchMedia("(prefers-reduced-motion: reduce)").matches);
  const panelRef = useRef<HTMLDivElement>(null);
  const visible = useRef(true);
  const hovered = useRef(false);
  const focused = useRef(false);
  useEffect(() => {
    const panel = panelRef.current;
    if (!panel || typeof IntersectionObserver === "undefined") return;
    const observer = new IntersectionObserver(([entry]) => {
      visible.current = entry.isIntersecting;
      panel.dataset.inview = String(entry.isIntersecting);
    });
    observer.observe(panel);
    return () => observer.disconnect();
  }, []);
  useEffect(() => {
    if (!playing) return;
    const timer = window.setInterval(() => {
      if (!document.hidden && visible.current && !hovered.current && !focused.current) setActive(i => (i + 1) % STEPS.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [playing]);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const media = window.matchMedia("(prefers-reduced-motion: reduce)");
    const onChange = (event: MediaQueryListEvent) => { if (event.matches) setPlaying(false); };
    media.addEventListener?.("change", onChange);
    return () => media.removeEventListener?.("change", onChange);
  }, []);
  const step = STEPS[active];
  return <div className="landing-pipeline" ref={panelRef} data-playing={playing} onMouseEnter={() => { hovered.current = true; }} onMouseLeave={() => { hovered.current = false; }} onFocusCapture={() => { focused.current = true; }} onBlurCapture={e => { if (!e.currentTarget.contains(e.relatedTarget)) focused.current = false; }}>
    <div className="pipeline-playback"><span>Analysis workflow</span><button type="button" aria-label={playing ? "Pause pipeline walkthrough" : "Play pipeline walkthrough"} onClick={() => { hovered.current = false; focused.current = false; setPlaying(p => !p); }}><WorkspaceIcon name={playing ? "pause" : "play"} width={17} height={17}/>{playing ? "Pause" : "Play"}</button></div>
    <ol>{STEPS.map((item,i) => <li key={item.label} data-active={active === i} data-passed={active > i} style={{ "--step-delay": `${i*100}ms` } as CSSProperties}>
      <button type="button" className="pipeline-step" aria-pressed={active === i} onClick={() => { setActive(i); setPlaying(false); }}>
        <span className="pipeline-icon"><WorkspaceIcon name={item.icon} width={25} height={25}/></span><span className="pipeline-step-title">{item.label}</span><span className="pipeline-step-detail">{item.detail}</span>
      </button>
      {i < STEPS.length - 1 && <span className="pipeline-connector" aria-hidden="true"><span/></span>}
    </li>)}</ol>
    <div className="pipeline-detail" key={step.label}><div><span className="pipeline-detail-label">{step.artifact}</span><strong>{step.example}</strong></div><p>{step.explanation}</p></div>
    <p className="pipeline-note"><WorkspaceIcon name="shield" width={15} height={15}/> Files are processed locally. AI providers can receive the question, schema and sample rows.</p>
  </div>;
}
