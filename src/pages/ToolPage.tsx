import { useEffect, useMemo, useRef, useState } from "react";
import { createEngineFile } from "../lib/engineFile";
import { useCsvData } from "../hooks/useCsvData";
import { useDuckDb } from "../hooks/useDuckDb";
import { useAskQuestion } from "../hooks/useAskQuestion";
import { useCooldown } from "../hooks/useCooldown";
import { useDevMode } from "../hooks/useDevMode";
import { useWelcomeSummary } from "../hooks/useWelcomeSummary";
import { warmUpPyodide } from "../lib/pyodide";
import { suggestFollowUps } from "../lib/followUpSuggestions";
import { downloadConversationReport } from "../lib/downloadConversationReport";
import { FileUpload } from "../components/FileUpload";
import { DataTable } from "../components/DataTable";
import { AskBar } from "../components/AskBar";
import { ProviderSelector } from "../components/ProviderSelector";
import { DevModeToggle } from "../components/DevModeToggle";
import { AnswerCard } from "../components/AnswerCard";
import { SampleQuestions } from "../components/SampleQuestions";
import { FollowUpChips } from "../components/FollowUpChips";
import { WelcomeSummary } from "../components/WelcomeSummary";
import { WorkspaceHeader } from "../components/WorkspaceHeader";
import { WorkspaceSidebar } from "../components/WorkspaceSidebar";
import { WorkspaceIcon } from "../components/WorkspaceIcon";

export function ToolPage() {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isSampleData, setIsSampleData] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const [view, setView] = useState<"analysis" | "preview">("analysis");
  const [jumpTarget, setJumpTarget] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const csv = useCsvData();
  const duckDb = useDuckDb();
  const ask = useAskQuestion(csv.data, uploadedFile);
  const devMode = useDevMode();
  const welcome = useWelcomeSummary(csv.data, duckDb.isTableReady);

  async function loadFile(file: File, isSample: boolean) {
    setUploadedFile(null);
    setIsSampleData(isSample);
    setView("analysis");
    ask.reset();
    duckDb.resetTable();
    const parsed = await csv.loadFile(file);
    if (!parsed) return;
    const engineFile = createEngineFile(parsed, file);
    setUploadedFile(engineFile);
    void duckDb.loadTable(engineFile);
    warmUpPyodide(engineFile);
  }

  function handleReset() {
    if (ask.isBusy || csv.isLoading || duckDb.isLoadingTable) return;
    if (ask.turns.length && !window.confirm("Replace the dataset and clear this analysis session? Export your conversation first if you want to keep it.")) return;
    setUploadedFile(null);
    setIsSampleData(false);
    setView("analysis");
    setJumpTarget(null);
    csv.reset();
    duckDb.resetTable();
    ask.reset();
  }

  const { cooling } = useCooldown(ask.cooldownUntil);
  const isBusy = ask.isBusy || duckDb.isLoadingTable || !duckDb.isTableReady;
  const resetDisabled = ask.isBusy || csv.isLoading || duckDb.isLoadingTable;
  const askedQuestions = useMemo(() => ask.turns.map((t) => t.question), [ask.turns]);
  const latestTurn = ask.turns.length ? ask.turns[ask.turns.length - 1] : null;
  const latestTurnId = latestTurn?.id;
  const latestStage = latestTurn?.stage;
  const followUps = useMemo(() => {
    if (!csv.data || !latestTurn || latestTurn.stage !== "done") return [];
    return suggestFollowUps(csv.data, askedQuestions);
  }, [csv.data, latestTurn, askedQuestions]);

  useEffect(() => {
    if (view !== "analysis" || latestTurnId === undefined || jumpTarget !== null) return;
    const list = listRef.current;
    if (!list) return;
    // Follow a newly submitted question; never pull readers down when its output grows.
    list.scrollTop = list.scrollHeight;
  }, [latestTurnId, view, jumpTarget]);

  useEffect(() => {
    if (view !== "analysis" || jumpTarget === null) return;
    const target = document.getElementById(`workspace-turn-${jumpTarget}`);
    target?.scrollIntoView({ block: "start", behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth" });
  }, [view, jumpTarget]);

  useEffect(() => {
    if (!sidebarOpen) return;
    function closeOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape" && !window.matchMedia("(min-width: 1024px)").matches) setSidebarOpen(false);
    }
    window.addEventListener("keydown", closeOnEscape);
    return () => window.removeEventListener("keydown", closeOnEscape);
  }, [sidebarOpen]);

  function handleAsk(question: string) {
    setJumpTarget(null);
    return ask.ask(question);
  }

  function handleJump(id: number) {
    setView("analysis");
    setJumpTarget(id);
    if (view === "analysis" && jumpTarget === id) {
      document.getElementById(`workspace-turn-${id}`)?.scrollIntoView({ block: "start" });
    }
    if (!window.matchMedia("(min-width: 1024px)").matches) setSidebarOpen(false);
  }

  function handleExportConversation() {
    if (csv.data) downloadConversationReport(ask.turns, csv.data.fileName);
  }

  return (
    <div className="workspace-shell workspace-route-enter" data-sidebar={sidebarOpen ? "open" : "closed"}>
      <WorkspaceHeader onToggle={() => setSidebarOpen((open) => !open)} sidebarExpanded={sidebarOpen}/>
      <div className="workspace-body">
        {sidebarOpen && <button className="workspace-backdrop" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}/>}
        {sidebarOpen && (
          <aside id="workspace-dataset-sidebar" className="workspace-sidebar" aria-label="Dataset navigation">
            <WorkspaceSidebar key={uploadedFile ? `${uploadedFile.name}-${uploadedFile.lastModified}` : "empty"} data={csv.data} turns={ask.turns} isSample={isSampleData} onReset={handleReset} onPreview={() => { setView("preview"); if (!window.matchMedia("(min-width: 1024px)").matches) setSidebarOpen(false); }} onJump={handleJump} busy={resetDisabled}/>
          </aside>
        )}
        <main className="workspace-main">
          <div className="workspace-toolbar">
            <div className="flex items-center gap-1 min-w-0" role="group" aria-label="Workspace view">
              <button aria-pressed={view === "analysis"} className="workspace-tab" onClick={() => setView("analysis")}><WorkspaceIcon name="chat" width={16}/><span>Analysis</span></button>
              <button aria-pressed={view === "preview"} className="workspace-tab" disabled={!csv.data} onClick={() => setView("preview")}><WorkspaceIcon name="table" width={16}/><span>Data preview</span></button>
            </div>
            {csv.data && <div className="flex gap-2 items-center shrink-0 text-xs text-[var(--color-text-muted)]" role="status">
              <span className={`workspace-status-dot ${duckDb.isTableReady ? "ready" : ""}`}/>
              {duckDb.tableError ? "Engine unavailable" : duckDb.isTableReady ? "Ready" : "Preparing"}
            </div>}
          </div>
          <div className="workspace-scroll" ref={listRef}>
            <div className="workspace-content">
              {!csv.data && (
                <section className="workspace-welcome hero-enter upload-welcome">
                  <div className="workspace-welcome-icon"><WorkspaceIcon name="spark" width={32} height={32}/></div>
                  <h1 className="text-3xl sm:text-5xl tracking-tight font-semibold">Explore your data.</h1>
                  <p className="mt-3 text-sm sm:text-base text-[var(--color-text-muted)] max-w-md text-center">Upload a dataset, ask a question and get answers backed by real computation.</p>
                  <div className="w-full mt-7"><FileUpload onFileSelected={(file) => loadFile(file, false)} onSampleSelected={(file) => loadFile(file, true)} isLoading={csv.isLoading || duckDb.isLoadingTable}/></div>
                </section>
              )}
              {csv.error && <div role="alert" className="workspace-error">{csv.error}</div>}
              {duckDb.tableError && <div role="alert" className="workspace-error">DuckDB error: {duckDb.tableError}</div>}
              {csv.data && view === "preview" && <div className="hero-enter"><DataTable data={csv.data} onReset={handleReset} resetDisabled={resetDisabled} expanded/></div>}
              {csv.data && view === "analysis" && csv.data.warnings.length > 0 && (
                <details className="workspace-warning"><summary>Dataset warnings ({csv.data.warnings.length})</summary><ul className="list-disc pl-5 mt-2 space-y-1">{csv.data.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>
              )}
              {csv.data && view === "analysis" && (
                <>
                  {ask.turns.length === 0 && <div className="workspace-analysis-welcome hero-enter">
                    <div className="workspace-welcome-icon"><WorkspaceIcon name="spark" width={28} height={28}/></div>
                    <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight mt-4">What would you like to discover?</h1>
                    <p className="text-sm text-[var(--color-text-muted)] mt-2">Ask a question about <span className="font-medium break-all">{csv.data.fileName}</span>.</p>
                    {welcome.text && <div className="mt-5"><WelcomeSummary text={welcome.text}/></div>}
                    {welcome.loading && !welcome.text && <p className="text-xs text-[var(--color-text-muted)] mt-4">Inspecting your dataset…</p>}
                    {isSampleData && <div className="mt-5"><SampleQuestions onAsk={handleAsk} isBusy={isBusy} cooldownUntil={ask.cooldownUntil}/></div>}
                  </div>}
                  {ask.turns.map((turn, i) => (
                    <div key={turn.id} id={`workspace-turn-${turn.id}`} className="workspace-turn-anchor">
                      <AnswerCard turn={turn} number={i + 1} devMode={devMode.devMode} disableActions={isBusy || cooling} onRegenerate={ask.regenerate}/>
                    </div>
                  ))}
                  {ask.turns.length > 0 && latestStage === "done" && <FollowUpChips suggestions={followUps} onAsk={handleAsk} isBusy={isBusy} cooldownUntil={ask.cooldownUntil}/>}
                </>
              )}
            </div>
          </div>
          {csv.data && (
            <div className="workspace-composer" hidden={view !== "analysis"}>
              <div className="workspace-composer-inner">
                <div className="flex items-center gap-x-2 gap-y-2 flex-wrap justify-between mb-2.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <ProviderSelector value={ask.provider} onChange={ask.setProvider} disabled={isBusy}/>
                    <DevModeToggle devMode={devMode.devMode} onChange={devMode.setDevMode}/>
                  </div>
                  {ask.turns.some((t) => t.stage === "done") && <button type="button" onClick={handleExportConversation} className="workspace-small-button flex items-center gap-1.5"><WorkspaceIcon name="download" width={14} height={14}/> Export</button>}
                </div>
                <AskBar key={uploadedFile ? `${uploadedFile.name}-${uploadedFile.lastModified}` : "empty"} onAsk={handleAsk} isBusy={isBusy} cooldownUntil={ask.cooldownUntil}/>
                <p className="text-[10px] text-center text-[var(--color-text-muted)] mt-2">Files are processed locally. Selected data context may be sent to the AI provider.</p>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
