import { WorkspaceIcon } from "./WorkspaceIcon";

interface DevModeToggleProps {
  devMode: boolean;
  onChange: (next: boolean) => void;
}

export function DevModeToggle({ devMode, onChange }: DevModeToggleProps) {
  return (
    <button type="button" onClick={() => onChange(!devMode)} aria-pressed={devMode} aria-label={devMode ? "Turn off Dev Mode" : "Turn on Dev Mode"} title="Show execution details, plans, generated code and result evidence" className="dev-toggle">
      <WorkspaceIcon name="code" width={16} height={16}/>
      <span>Dev Mode</span><span className="dev-toggle-track" aria-hidden="true"><span/></span>
    </button>
  );
}
