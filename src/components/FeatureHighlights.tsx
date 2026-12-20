import type { PointerEvent } from "react";
import { Reveal } from "./Reveal";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { DEMO_REGIONS } from "../lib/landingDemo";

function updateSpotlight(event: PointerEvent<HTMLDivElement>) {
  if (event.pointerType !== "mouse") return;
  const card = (event.target as Element).closest<HTMLElement>(".landing-feature");
  if (!card) return;
  const bounds = card.getBoundingClientRect();
  card.style.setProperty("--spot-x", `${event.clientX - bounds.left}px`);
  card.style.setProperty("--spot-y", `${event.clientY - bounds.top}px`);
}

export function FeatureHighlights() {
  return <div className="landing-bento" onPointerMove={updateSpotlight}>
    <Reveal className="bento-evidence">
      <article className="landing-feature">
        <div className="feature-heading"><span className="landing-feature-icon"><WorkspaceIcon name="code" width={21} height={21}/></span><h3>Evidence, not estimates.</h3><p>Inspect the generated SQL or Python behind each result in Dev Mode.</p></div>
        <div className="feature-code-example">
          <div className="feature-code-header"><span><i/><i/><i/></span><span>Revenue by region · SQL</span></div>
          <pre><code><span>SELECT</span> region, <span>SUM</span>(revenue) <span>AS</span> total<br/><span>FROM</span> data<br/><span>GROUP BY</span> region<br/><span>ORDER BY</span> total <span>DESC</span>;</code></pre>
          <div className="feature-code-output"><div className="feature-code-output-head"><WorkspaceIcon name="table" width={14} height={14}/> Sample query result</div>{DEMO_REGIONS.slice(0,2).map(r => <div className="feature-code-row" key={r.label}><span>{r.label}</span><strong>{r.value.toLocaleString("en-US", {minimumFractionDigits:2})}</strong></div>)}</div>
        </div>
      </article>
    </Reveal>
    <Reveal className="bento-engines" delayMs={70}>
      <article className="landing-feature">
        <div className="feature-heading"><span className="landing-feature-icon"><WorkspaceIcon name="cpu" width={21} height={21}/></span><h3>The right engine for the job.</h3><p>SQL for analytical queries. Python for deeper computations and statistical questions.</p></div>
        <div className="feature-engine-visual"><div className="feature-router"><WorkspaceIcon name="spark" width={20} height={20}/> AI router</div><div className="feature-engine-lines" aria-hidden="true"/><div className="feature-engine-pair"><div><span className="engine-sql">SQL</span><strong>DuckDB</strong><small>Aggregation & filtering</small></div><div><span className="engine-python">Py</span><strong>Pyodide</strong><small>Python & statistics</small></div></div></div>
      </article>
    </Reveal>
    <Reveal delayMs={50}>
      <article className="landing-feature landing-feature-small">
        <span className="landing-feature-icon"><WorkspaceIcon name="refresh" width={21} height={21}/></span><h3>Built to recover.</h3><p>Generated code is checked before execution. Failed attempts can be retried with error feedback.</p>
        <div className="feature-mini-flow"><span>Validate</span><WorkspaceIcon name="arrow" width={14} height={14}/><span>Execute</span><WorkspaceIcon name="refresh" width={14} height={14}/><span>Retry if needed</span></div>
      </article>
    </Reveal>
    <Reveal delayMs={110}>
      <article className="landing-feature landing-feature-small">
        <span className="landing-feature-icon"><WorkspaceIcon name="shield" width={21} height={21}/></span><h3>Computation stays local.</h3><p>Files are parsed and queried in your browser. Selected schema and analytical context may be sent to AI providers.</p>
        <div className="feature-mini-flow"><span><WorkspaceIcon name="file" width={13} height={13}/> Your file</span><WorkspaceIcon name="arrow" width={14} height={14}/><span><WorkspaceIcon name="cpu" width={13} height={13}/> Browser engine</span></div>
      </article>
    </Reveal>
  </div>;
}
