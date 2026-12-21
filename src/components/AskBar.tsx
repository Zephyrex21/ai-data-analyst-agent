import { useState } from "react";
import { useCooldown } from "../hooks/useCooldown";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface AskBarProps {
  onAsk: (question: string) => void;
  isBusy: boolean;
  cooldownUntil?: number;
}

export function AskBar({ onAsk, isBusy, cooldownUntil = 0 }: AskBarProps) {
  const [value, setValue] = useState("");
  const { cooling, remaining } = useCooldown(cooldownUntil);
  const canSend = Boolean(value.trim()) && !isBusy && !cooling;

  function submit() {
    if (!canSend) return;
    onAsk(value.trim());
    setValue("");
  }

  return (
    <form onSubmit={(e) => { e.preventDefault(); submit(); }} className="analysis-composer-form">
      <textarea
        maxLength={2000}
        rows={2}
        aria-label="Ask a question about your data"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
            e.preventDefault();
            submit();
          }
        }}
        placeholder="Ask anything about your dataset…"
        className="analysis-composer-input"
      />
      <div className="analysis-composer-bottom">
        <span className="text-xs text-[var(--color-text-muted)]" aria-live="polite">{isBusy ? "Analysis in progress" : cooling ? `Available in ${remaining}s` : <><span className="hidden sm:inline">Shift + Enter for a new line</span><span className="sm:hidden">Ask about your data</span></>}</span>
        <button type="submit" disabled={!canSend} className="analysis-send" aria-label="Send question" title="Send question">
          {isBusy ? <span className="analysis-spinner" aria-hidden="true"/> : <WorkspaceIcon name="send" width={20} height={20}/>}
        </button>
      </div>
    </form>
  );
}
