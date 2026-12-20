import { useRef, useState } from "react";
import { fetchSampleDataFile } from "../lib/sampleData";
import { prepareLaunch } from "../lib/workspaceLaunch";
import { WorkspaceIcon } from "./WorkspaceIcon";

const examples = [
  ["bar", "Compare regions", "Compare total revenue by region."],
  ["line", "Find trends", "Show weekly revenue over time."],
  ["layers", "Rank products", "Rank products by total revenue."],
] as const;

export function AgentPrompt({ open }: { open: () => void }) {
  const input = useRef<HTMLInputElement>(null);
  const question = useRef<HTMLTextAreaElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [drag, setDrag] = useState(false);
  function attach(next?: File) {
    if (!next || busy) return;
    if (!/\.(csv|xlsx?|json)$/i.test(next.name) || !next.size || next.size > 25*1024*1024) {
      setError("Choose a non-empty CSV, Excel or JSON file up to 25 MB.");
      return;
    }
    setFile(next);
    setError("");
    question.current?.focus();
  }
  async function launch() {
    if (busy || error) return;
    setBusy(true);
    try {
      const dataset = file ?? await fetchSampleDataFile();
      if (!question.current?.isConnected) return;
      prepareLaunch({file:dataset, sample:!file, question:draft.trim()});
      open();
    } catch {
      setBusy(false);
      setError("Sample unavailable. Try again or attach a file.");
    }
  }
  return <div className="start-area">
    <form className="start-form" data-drag={drag} onSubmit={e => { e.preventDefault(); void launch(); }}
      onDragOver={e => { e.preventDefault(); setDrag(true); }}
      onDragLeave={e => { if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setDrag(false); }}
      onDrop={e => { e.preventDefault(); setDrag(false); attach(e.dataTransfer.files[0]); }}>
      <textarea rows={2} ref={question} value={draft} disabled={busy} aria-label="Ask a question about your data"
        placeholder={drag ? "Drop your dataset here" : "Ask a question about your data…"}
        onChange={e => setDraft(e.target.value)}
        onKeyDown={e => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void launch(); } }}/>
      <div className="start-actions">
        <input ref={input} hidden type="file" accept=".csv,.xlsx,.xls,.json" onChange={e => { attach(e.target.files?.[0]); e.target.value = ""; }}/>
        <button type="button" disabled={busy} className="attach" title="Attach CSV, Excel or JSON" aria-label="Attach a dataset" onClick={() => input.current?.click()}><WorkspaceIcon name="clip"/><span>Attach file</span></button>
        <span className="source-chip"><WorkspaceIcon name="table" width={15}/><span title={file?.name}>{file?.name ?? "Sample sales data"}</span>
          {file && <button disabled={busy} type="button" aria-label="Remove file and use sample data" onClick={() => {setFile(null);setError("");}}><WorkspaceIcon name="close" width={14}/></button>}
        </span>
        <button className="start-submit" disabled={busy || !!error} aria-label={draft.trim() ? "Run analysis" : "Open dataset in workspace"} title={draft.trim() ? "Run analysis" : "Open dataset in workspace"}>
          {busy ? <span className="analysis-spinner"/> : <WorkspaceIcon name="send" width={21} height={21}/>}
        </button>
      </div>
    </form>
    {error && <div role="alert" className="start-error">{error} <button type="button" onClick={() => setError("")}>Dismiss</button></div>}
    {file ? <p className="file-context">Your file is processed locally. AI requests can include column names, sample rows and results.</p> :
      <div className="prompt-examples">{examples.map(([icon,label,text]) => <button key={label} disabled={busy} type="button" onClick={() => { setDraft(text); question.current?.focus(); }}><WorkspaceIcon name={icon} width={16} height={16}/>{label}</button>)}</div>}
  </div>;
}
