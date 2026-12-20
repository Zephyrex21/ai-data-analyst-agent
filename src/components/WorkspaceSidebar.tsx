import { useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import type { ConversationTurn } from "../hooks/useAskQuestion";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface Props {
  data: ParsedCsv | null;
  turns: ConversationTurn[];
  isSample: boolean;
  onReset: () => void;
  onPreview: () => void;
  onJump: (id: number) => void;
  busy: boolean;
}

const TYPE_LABEL: Record<ParsedCsv["columns"][number]["type"], string> = {
  number: "#", string: "Aa", boolean: "01", date: "Dt", empty: "—",
};

export function WorkspaceSidebar({ data, turns, isSample, onReset, onPreview, onJump, busy }: Props) {
  const [search, setSearch] = useState("");
  const columns = data?.columns.filter((col) => col.name.toLowerCase().includes(search.trim().toLowerCase())) ?? [];
  return (
    <div className="workspace-sidebar-content flex flex-col min-h-0 gap-6 p-4">
      <section aria-label="Dataset" className="flex flex-col gap-3">
        <div className="flex items-center justify-between">
          <h2 className="workspace-section-label">Dataset</h2>
          {data && <button type="button" disabled={busy} onClick={onReset} className="workspace-icon-button" title="Replace dataset" aria-label="Replace dataset"><WorkspaceIcon name="plus"/></button>}
        </div>
        {data ? (
          <>
            <div className="workspace-dataset-card">
              <div className="workspace-file-icon"><WorkspaceIcon name="file" width={20} height={20}/></div>
              <div className="min-w-0"><p className="font-medium text-sm truncate" title={data.fileName}>{data.fileName}</p><p className="text-xs text-[var(--color-text-muted)] mt-0.5">{isSample ? "Sample dataset" : "Uploaded file"}</p></div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div className="workspace-stat"><p>Rows</p><strong>{data.totalRows.toLocaleString("en-US")}</strong></div>
              <div className="workspace-stat"><p>Columns</p><strong>{data.columns.length}</strong></div>
            </div>
            <button onClick={onPreview} className="workspace-sidebar-action"><WorkspaceIcon name="table"/><span>Open data preview</span><WorkspaceIcon className="ml-auto" name="chevron" width={14}/></button>
          </>
        ) : <p className="text-sm text-[var(--color-text-muted)] leading-relaxed">Upload a file to inspect its schema and start analyzing.</p>}
      </section>
      {data && (
        <section aria-label="Column schema" className="flex flex-col gap-2">
          <h2 className="workspace-section-label">Column schema</h2>
          <div className="workspace-search"><WorkspaceIcon name="search" width={16}/><input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Filter columns" aria-label="Filter columns"/></div>
          <ul className="space-y-1">
            {columns.map((col) => <li className="workspace-column" key={col.name}><span className="workspace-type-icon">{TYPE_LABEL[col.type]}</span><span className="truncate min-w-0 text-xs font-medium" title={col.name}>{col.name}</span><span className="ml-auto shrink-0 text-[10px] text-[var(--color-text-muted)]">{col.type}</span></li>)}
          </ul>
          {!columns.length && <p className="text-xs text-[var(--color-text-muted)] py-2">No matching columns.</p>}
        </section>
      )}
      <section aria-label="Session questions" className="flex flex-col gap-2">
        <h2 className="workspace-section-label">Session questions</h2>
        {turns.length === 0 ? <p className="text-xs text-[var(--color-text-muted)] leading-relaxed">Your questions will appear here.</p> : (
          <ul className="space-y-1">{turns.map((turn) => <li key={turn.id}><button className="workspace-sidebar-action w-full text-left" onClick={() => onJump(turn.id)}><WorkspaceIcon name="chat" width={15} height={15}/><span className="truncate flex-1" title={turn.question}>{turn.question}</span><span className="workspace-turn-state" data-state={turn.stage} title={turn.stage === "done" ? "Complete" : turn.stage === "error" ? "Failed" : "In progress"} aria-label={turn.stage === "done" ? "Complete" : turn.stage === "error" ? "Failed" : "In progress"}/></button></li>)}</ul>
        )}
      </section>
    </div>
  );
}
