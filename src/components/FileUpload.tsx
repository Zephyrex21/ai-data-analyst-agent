import { useRef, useState } from "react";
import { fetchSampleDataFile } from "../lib/sampleData";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface FileUploadProps {
  onFileSelected: (file: File) => void;
  onSampleSelected: (file: File) => void;
  isLoading: boolean;
}

export function FileUpload({ onFileSelected, onSampleSelected, isLoading }: FileUploadProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [isSampleLoading, setIsSampleLoading] = useState(false);
  const [sampleError, setSampleError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const dragDepth = useRef(0);
  const samplePending = useRef(false);
  const busy = isLoading || isSampleLoading;
  function handleDrop(e: React.DragEvent<HTMLDivElement>) {
    e.preventDefault();
    dragDepth.current = 0;
    setIsDragActive(false);
    const file = e.dataTransfer.files?.[0];
    if (file && !busy && !samplePending.current) { setSampleError(null); onFileSelected(file); }
  }
  function handleInputChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file && !busy && !samplePending.current) { setSampleError(null); onFileSelected(file); }
    e.target.value = "";
  }
  async function handleTrySample() {
    if (busy || samplePending.current) return;
    samplePending.current = true;
    setSampleError(null);
    setIsSampleLoading(true);
    try { onSampleSelected(await fetchSampleDataFile()); }
    catch (err) { setSampleError(err instanceof Error ? err.message : "Couldn't load the sample dataset."); }
    finally { samplePending.current = false; setIsSampleLoading(false); }
  }
  return (
    <div className="upload-panel">
      <input ref={inputRef} type="file" accept=".csv,.xlsx,.xls,.json" className="hidden" onChange={handleInputChange} disabled={busy}/>
      <div className="upload-zone" data-dragging={isDragActive && !busy} data-busy={busy}
        onDragEnter={(e) => { e.preventDefault(); if (!busy) { dragDepth.current++; setIsDragActive(true); } }}
        onDragOver={(e) => { e.preventDefault(); e.dataTransfer.dropEffect = busy ? "none" : "copy"; }}
        onDragLeave={(e) => { e.preventDefault(); dragDepth.current = Math.max(0, dragDepth.current - 1); if (!dragDepth.current) setIsDragActive(false); }}
        onDrop={handleDrop}>
        <button type="button" className="upload-zone-button" disabled={busy} onClick={() => inputRef.current?.click()} aria-label="Upload a data file — CSV, Excel or JSON">
          <span className="upload-orbit" aria-hidden="true"><span/><span/><span className="upload-file-icon">{isLoading ? <span className="analysis-spinner"/> : <WorkspaceIcon name="file" width={30} height={30}/>}</span></span>
          <strong>{isLoading ? "Preparing your dataset…" : isDragActive ? "Release to upload" : "Drop your dataset here"}</strong>
          <span className="upload-description">or browse files on your device</span>
          <span className="upload-format-row"><span>CSV</span><span>XLSX</span><span>XLS</span><span>JSON</span><span>Up to 25 MB</span></span>
        </button>
      </div>
      <button type="button" onClick={handleTrySample} disabled={busy} className="upload-sample"><span className="upload-sample-icon">{isSampleLoading ? <span className="analysis-spinner"/> : <WorkspaceIcon name="table" width={20} height={20}/>}</span><span><strong>{isSampleLoading ? "Loading sample data…" : "Explore sample sales data"}</strong><small>1,440 rows · No file needed</small></span><WorkspaceIcon name="arrow" className="upload-sample-arrow" width={18} height={18}/></button>
      {sampleError && <p role="alert" className="workspace-error">{sampleError}</p>}
      {busy && <p className="sr-only" role="status">{isLoading ? "Preparing file" : "Loading sample data"}</p>}
    </div>
  );
}
