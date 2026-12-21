import { useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import type { ConversationTurn } from "../hooks/useAskQuestion";
import { buildResultEvidence, evidenceJson } from "../lib/resultEvidence";
import { WorkspaceIcon } from "./WorkspaceIcon";
export function EvidencePanel({data,turn}:{data:ParsedCsv;turn:ConversationTurn}){
  const [status,setStatus]=useState("");
  const [busy,setBusy]=useState(false);
  async function download(){
    setBusy(true);setStatus("");
    try{
      const evidence=await buildResultEvidence(data,turn);
      const url=URL.createObjectURL(new Blob([evidenceJson(evidence)],{type:"application/json"}));
      const a=document.createElement("a");a.href=url;a.download="analysis-"+turn.id+"-evidence.json";a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
      setStatus("Evidence exported locally.");
    }catch{setStatus("Evidence export failed. A secure browser context is required for hashing.");}
    finally{setBusy(false);}
  }
  return <details className="analysis-code mb-3"><summary><WorkspaceIcon name="shield" width={16}/> Result provenance <WorkspaceIcon name="chevron" width={14} className="ml-auto"/></summary>
    <div className="p-3 text-sm space-y-2"><p className="break-all">Source: {data.fileName} · {data.rows.length.toLocaleString()} parsed records</p><p>Returned: {turn.result?.rows.length} rows{turn.result?.truncated?" (limited)":""} · {turn.verification?.status??"not checked"}</p>
    {turn.sourceTurnId&&<p>Reused result from turn #{turn.sourceTurnId}.</p>}
    <p className="text-xs text-[var(--color-text-muted)]">Export includes the dataset SHA-256, plan, code, verification status, dependency evidence and up to 20 result rows. Contains local analysis details; share carefully.</p>
    <button className="analysis-action" onClick={download} disabled={busy}><WorkspaceIcon name="download" width={15}/>{busy?"Building evidence…":"Export evidence JSON"}</button>{status&&<p role="status">{status}</p>}</div>
  </details>;
}
