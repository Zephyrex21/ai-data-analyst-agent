import type { CSSProperties } from "react";
import { WorkspaceIcon, type WorkspaceIconName } from "./WorkspaceIcon";

const STEPS: { label: string; detail: string; icon: WorkspaceIconName }[] = [
  { label: "Upload", detail: "Parse CSV, Excel or JSON locally.", icon: "file" },
  { label: "Ask", detail: "Describe what you want to find.", icon: "chat" },
  { label: "Route & validate", detail: "Generate and check analysis code.", icon: "shield" },
  { label: "Execute", detail: "Run SQL or Python in the browser.", icon: "cpu" },
  { label: "Explore", detail: "Inspect numbers, charts and tables.", icon: "bar" },
];

export function ArchitectureVisual() {
  return <div className="landing-pipeline"><ol>{STEPS.map((step,i) => <li key={step.label} style={{ "--step-delay": `${i*100}ms` } as CSSProperties}>
    <span className="pipeline-icon"><WorkspaceIcon name={step.icon} width={23} height={23}/></span><h3>{step.label}</h3><p>{step.detail}</p>
    {i < STEPS.length - 1 && <span className="pipeline-connector" aria-hidden="true"><span/></span>}
  </li>)}</ol><p className="pipeline-note"><WorkspaceIcon name="shield" width={15} height={15}/> Local file processing; selected analysis context is shared with AI providers.</p></div>;
}
