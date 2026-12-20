import { useState } from "react";
import { Reveal } from "./Reveal";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { DEMO_REGIONS } from "../lib/landingDemo";

const features = [
  { icon: "code", title: "Inspect the query", detail: "Turn on Dev Mode to see the SQL or Python behind an answer and check it against your results." },
  { icon: "cpu", title: "Choose the right engine", detail: "The agent uses DuckDB for SQL queries and Pyodide for statistical analysis in Python." },
  { icon: "refresh", title: "Recover from errors", detail: "When a query fails, the agent can use the error to correct the code and try again." },
  { icon: "shield", title: "Keep computation local", detail: "Your browser processes the file. AI providers may receive your question, column names, sample rows and results." },
] as const;

const examples = [
  [["table", "Sales data", "1,440 records"], ["bar", "Top region", DEMO_REGIONS[0].label], ["check", "Revenue", DEMO_REGIONS[0].value.toLocaleString("en-US")]],
  [["spark", "AI router", "Select engine"], ["table", "DuckDB", "Revenue by region"], ["line", "Pyodide", "Revenue outliers"]],
  [["warning", "Unknown column", "sales_amount"], ["refresh", "Check schema", "Use revenue"], ["check", "Run corrected SQL", "4 regions"]],
  [["file", "Your browser", "Parse file"], ["spark", "AI provider", "Generate code"], ["cpu", "Your browser", "Run analysis"]],
] as const;

export function FeatureHighlights() {
  const [active, setActive] = useState(0);
  return <Reveal className="feature-explorer">
    <div className="feature-menu" role="group" aria-label="Analysis features">
      {features.map(({ icon, title, detail }, i) =>
        <button key={icon} aria-pressed={i === active} aria-controls="feature-preview" onClick={() => setActive(i)}>
          <WorkspaceIcon name={icon} width={21} height={21}/>
          <span>{title}</span><WorkspaceIcon name="chevron" width={16}/>
          {i === active && <small>{detail}</small>}
        </button>
      )}
    </div>
    <div id="feature-preview" className="feature-preview" aria-live="polite">
      <div className="feature-sheet" key={active}>
        <div className="sheet-title"><WorkspaceIcon name={features[active].icon}/>{["Revenue by region · SQL", "Example routing decisions", "Example query correction", "How your data moves"][active]}</div>
        {active === 0 && <pre><b>SELECT</b> region, <b>SUM</b>(revenue) <b>AS</b> total<br/><b>FROM</b> data<br/><b>GROUP BY</b> region<br/><b>ORDER BY</b> total <b>DESC</b></pre>}
        {examples[active].map(([icon, label, value]) =>
          <div className="sheet-row" key={value}><WorkspaceIcon name={icon} width={16}/>{label}<strong>{value}</strong></div>
        )}
      </div>
    </div>
  </Reveal>;
}
