import { ProactiveInsights } from "../components/ProactiveInsights";
import { Observability } from "../components/Observability";
import { RelationalWorkspace } from "../components/RelationalWorkspace";
import { DataStudio } from "../components/DataStudio";
import { PanelDivider } from "../components/PanelDivider";
import { ResultPanel, type Snapshot } from "../components/ResultPanel";
import { DatasetLab } from "../components/DatasetLab";
import { takeLaunch, type WorkspaceLaunch } from "../lib/workspaceLaunch";
import { type CSSProperties, useEffectEvent, useEffect, useMemo, useRef, useState } from "react";
import { createEngineFile } from "../lib/engineFile";
import { useCsvData } from "../hooks/useCsvData";
import { useDuckDb } from "../hooks/useDuckDb";
import { useAskQuestion } from "../hooks/useAskQuestion";
import { useCooldown } from "../hooks/useCooldown";
import { useDevMode } from "../hooks/useDevMode";
import { useWelcomeSummary } from "../hooks/useWelcomeSummary";
import { suggestFollowUps } from "../lib/followUpSuggestions";
import { downloadConversationReport } from "../lib/downloadConversationReport";
import { FileUpload } from "../components/FileUpload";
import { DataTable } from "../components/DataTable";
import { AskBar } from "../components/AskBar";
import { ProviderSelector } from "../components/ProviderSelector";
import { DevModeToggle } from "../components/DevModeToggle";
import { AnswerCard } from "../components/AnswerCard";
import { QuestionSuggestions } from "../components/QuestionSuggestions";
import { SampleQuestions } from "../components/SampleQuestions";
import { FollowUpChips } from "../components/FollowUpChips";
import { WelcomeSummary } from "../components/WelcomeSummary";
import { WorkspaceHeader } from "../components/WorkspaceHeader";
import { WorkspaceSidebar } from "../components/WorkspaceSidebar";
import { WorkspaceIcon } from "../components/WorkspaceIcon";

export function ToolPage() {
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [isSampleData, setIsSampleData] = useState(false);
  const [panelWidth,setPanelWidth] = useState(280);
  const [sidebarOpen, setSidebarOpen] = useState(() => window.matchMedia("(min-width: 1024px)").matches);
  const [pins, setPins] = useState<Snapshot[]>([]);
  const studioPin = useRef(-1);
  const [studioAdvanced,setStudioAdvanced] = useState(false);
  const [labDemo,setLabDemo]=useState(false);
  const [view, setView] = useState<"analysis" | "preview" | "studio" | "dashboard" | "lab">("analysis");
  const [jumpTarget, setJumpTarget] = useState<number | null>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const contentRef = useRef<HTMLDivElement>(null);
  const [showLatest, setShowLatest] = useState(false);
  const csv = useCsvData();
  const duckDb = useDuckDb();
  const ask = useAskQuestion(csv.data, uploadedFile, duckDb.loadTable);
  const devMode = useDevMode();
  const welcome = useWelcomeSummary(csv.data, duckDb.isTableReady);

  useEffect(() => {
    const wide = window.matchMedia("(min-width: 1024px)");
    const resize = (event: MediaQueryListEvent) => setSidebarOpen(event.matches);
    wide.addEventListener?.("change", resize);
    return () => wide.removeEventListener?.("change", resize);
  }, []);

  const [launchQuestion, setLaunchQuestion] = useState("");
  const pendingQuestion = ask.turns.length === 0 ? launchQuestion : "";
  const startLaunch = useEffectEvent(() => {
    const launch = takeLaunch();
    if (launch) void loadFile(launch.file, launch.sample, launch.question, launch.target);
  });
  useEffect(() => { startLaunch(); }, []);
  const submitLaunch = useEffectEvent(() => {
    if (!pendingQuestion || !uploadedFile || !csv.data || !duckDb.isTableReady) return;
    void ask.ask(pendingQuestion);
  });
  useEffect(() => { submitLaunch(); }, [duckDb.isTableReady, uploadedFile, csv.data, pendingQuestion]);

  async function loadFile(file: File, isSample: boolean, question = "", target?: WorkspaceLaunch["target"]) {
    setLaunchQuestion(question);
    setPins([]);
    setUploadedFile(null);
    setIsSampleData(isSample);
    setView(target==="lab"?"lab":target?"studio":"analysis");
    setLabDemo(target==="lab");
    setStudioAdvanced(target === "advanced");
    setJumpTarget(null);
    ask.reset();
    duckDb.resetTable();
    const parsed = await csv.loadFile(file);
    if (!parsed) return;
    const engineFile = createEngineFile(parsed, file);
    setUploadedFile(engineFile);
    if (listRef.current) listRef.current.scrollTop = 0;
    void duckDb.loadTable(engineFile);
  }

  function handleReset() {
    if (ask.isBusy || csv.isLoading || duckDb.isLoadingTable) return;
    if (ask.turns.length && !window.confirm("Replace the dataset and clear this analysis session? Export your conversation first if you want to keep it.")) return;
    setLaunchQuestion("");
    setPins([]);
    setStudioAdvanced(false);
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
  const starters = useMemo(() => csv.data ? suggestFollowUps(csv.data, []) : [], [csv.data]);
  const latestTurn = ask.turns.length ? ask.turns[ask.turns.length - 1] : null;
  const latestTurnId = latestTurn?.id;
  const latestStage = latestTurn?.stage;
  const followUps = useMemo(() => {
    if (!csv.data || !latestTurn || latestTurn.stage !== "done") return [];
    return suggestFollowUps(csv.data, askedQuestions, latestTurn.result);
  }, [csv.data, latestTurn, askedQuestions]);

  useEffect(() => {
    if (listRef.current && jumpTarget === null) listRef.current.scrollTop = 0;
  }, [view, jumpTarget]);

  function updateLatestVisibility() {
    const list = listRef.current;
    // Keep the jump control off the chart when the latest turn is already in view.
    const turns = contentRef.current?.querySelectorAll(".workspace-turn-anchor");
    const latest = turns?.[turns.length - 1];
    setShowLatest(Boolean(list && latest && latest.getBoundingClientRect().top >= list.getBoundingClientRect().bottom));
  }

  useEffect(() => {
    if (typeof ResizeObserver === "undefined" || !contentRef.current || !listRef.current) return;
    const observer = new ResizeObserver(updateLatestVisibility);
    observer.observe(contentRef.current);
    observer.observe(listRef.current);
    return () => observer.disconnect();
  }, []);

  function scrollToLatest() {
    const list = listRef.current;
    if (!list) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (typeof list.scrollTo === "function") list.scrollTo({ top: list.scrollHeight, behavior: reduce ? "instant" : "smooth" });
    else list.scrollTop = list.scrollHeight;
    setShowLatest(false);
  }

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
    if (csv.data) downloadConversationReport(ask.turns, csv.data.fileName, devMode.devMode);
  }

  return (
    <div className="workspace-shell workspace-route-enter" data-loaded={Boolean(csv.data)} data-sidebar={sidebarOpen ? "open" : "closed"}>
      <WorkspaceHeader onToggle={() => setSidebarOpen((open) => !open)} sidebarExpanded={sidebarOpen}/>
      <div className="workspace-body" style={{"--panel-width":panelWidth+"px"} as CSSProperties}>
        {sidebarOpen && <button className="workspace-backdrop" aria-label="Close sidebar" onClick={() => setSidebarOpen(false)}/>}
        {sidebarOpen && (
          <aside id="workspace-dataset-sidebar" className="workspace-sidebar" aria-label="Dataset navigation">
            <WorkspaceSidebar key={uploadedFile ? `${uploadedFile.name}-${uploadedFile.lastModified}` : "empty"} data={csv.data} turns={ask.turns} isSample={isSampleData} onReset={handleReset} onPreview={() => { setView("preview"); if (!window.matchMedia("(min-width: 1024px)").matches) setSidebarOpen(false); }} onJump={handleJump} busy={resetDisabled}/>
          </aside>
        )}
        {sidebarOpen && <PanelDivider width={panelWidth} setWidth={setPanelWidth}/>}
        <main className="workspace-main">
          <div className="workspace-toolbar">
            <div className="flex items-center gap-1 min-w-0" role="group" aria-label="Workspace view">
              <button aria-pressed={view === "analysis"} className="workspace-tab" onClick={() => setView("analysis")}><WorkspaceIcon name="chat" width={16}/><span>Analysis</span></button>
              <button aria-pressed={view === "preview"} className="workspace-tab" disabled={!csv.data} onClick={() => setView("preview")}><WorkspaceIcon name="table" width={16}/><span>Data preview</span></button>
              {csv.data && <button aria-pressed={view === "studio"} className="workspace-tab" onClick={() => setView("studio")}><WorkspaceIcon name="table" width={16}/><span>Data Studio</span></button>}
              {csv.data && <button aria-pressed={view === "lab"} className="workspace-tab" onClick={() => setView("lab")}><WorkspaceIcon name="layers" width={16}/><span>Analysis Lab</span></button>}
              {csv.data && <button aria-pressed={view === "dashboard"} className="workspace-tab" onClick={() => setView("dashboard")}><WorkspaceIcon name="layers" width={16}/><span>Dashboard{pins.length ? " · " + pins.length : ""}</span></button>}
            </div>
            {ask.isBusy ? <button className="workspace-small-button" onClick={ask.stop}>Stop</button> : csv.data && <div className="engine-state flex gap-2 items-center shrink-0 text-xs text-[var(--color-text-muted)]" role="status">
              <span className={`workspace-status-dot ${duckDb.isTableReady ? "ready" : ""}`}/>
              {duckDb.tableError ? "Engine unavailable" : duckDb.isTableReady ? "Ready" : "Preparing"}
            </div>}
          </div>
          <div className="workspace-scroll-region">
          <div className="workspace-scroll" ref={listRef} onScroll={updateLatestVisibility}>
            <div className="workspace-content" ref={contentRef}>
              {!csv.data && (
                <section className="workspace-welcome hero-enter upload-welcome">
                  <img alt="" src="/favicon.svg" width="44" height="44"/>
                  <h1 className="workspace-welcome-heading">Explore your <span>data.</span></h1>
                  <p className="workspace-welcome-description">Choose a file or explore 1,440 sample sales records.</p>
                  <div className="w-full mt-7"><FileUpload onFileSelected={(file) => loadFile(file, false)} onSampleSelected={(file) => loadFile(file, true)} isLoading={csv.isLoading || duckDb.isLoadingTable}/></div>
                </section>
              )}
              {csv.error && <div role="alert" className="workspace-error">{csv.error}</div>}
              {duckDb.tableError && <div role="alert" className="workspace-error">The analysis engine could not load. {duckDb.tableError} {uploadedFile && <button type="button" className="workspace-small-button" onClick={() => void duckDb.loadTable(uploadedFile)}>Retry loading</button>}</div>}
              {csv.data && view === "dashboard" && <section className="board">
                <header><h1>Dashboard</h1>
                  <p>{pins.length ? "Snapshots from this session. Changing datasets or refreshing clears them." : "Pin a result from Analysis to compare charts and tables here."}</p>
                  {pins.length > 0 && <button className="workspace-small-button" onClick={() => window.print()}>Print / Save PDF</button>}
                </header>
                <div className="board-grid">{pins.map((pin,i) => <article key={pin.id}>
                  <header><h2>{pin.question}</h2>
                    {i > 0 && <button className="analysis-action" onClick={() => setPins([pin,...pins.filter(x => x !== pin)])}>Move first</button>}
                    <button className="analysis-action" onClick={() => setPins(pins.filter(x => x !== pin))}>Remove</button>
                  </header>
                  <ResultPanel {...pin}/>
                </article>)}</div>
              </section>}
              {csv.data && <div hidden={view!=="lab"}><div className="flex justify-end mb-3"><DevModeToggle devMode={devMode.devMode} onChange={devMode.setDevMode}/></div><RelationalWorkspace key={uploadedFile?.lastModified+":"+uploadedFile?.name} data={csv.data} busy={resetDisabled} demo={labDemo} devMode={devMode.devMode}/>{devMode.devMode&&<Observability metrics={ask.metrics} turns={ask.turns}/>}</div>}
              {csv.data && view === "studio" && <DataStudio data={csv.data} initialAdvanced={studioAdvanced} busy={resetDisabled} apply={file => {
                if (ask.turns.length && !window.confirm("Apply cleaning and clear this session? Export your conversation first if needed.")) return;
                void loadFile(file,false);
              }} pin={snapshot => {
                const id = studioPin.current--;
                setPins(prev => [...prev,{...snapshot,id}]);
              }}/>}
              {csv.data && view === "preview" && <div className="hero-enter">
                <DatasetLab data={csv.data} profile={welcome.profile} busy={resetDisabled || welcome.loading}
                  apply={file => {
                    if (ask.turns.length && !window.confirm("Start a joined session and clear this conversation? Export it first if needed.")) return;
                    setJumpTarget(null);
                    void loadFile(file, false);
                  }}/>
                <DataTable data={csv.data} onReset={handleReset} resetDisabled={resetDisabled} expanded/></div>}
              {csv.data && view === "analysis" && csv.data.warnings.length > 0 && (
                <details className="workspace-warning"><summary>Dataset warnings ({csv.data.warnings.length})</summary><ul className="list-disc pl-5 mt-2 space-y-1">{csv.data.warnings.map((warning, index) => <li key={index}>{warning}</li>)}</ul></details>
              )}
              {csv.data && view === "analysis" && (
                <>
                  {pendingQuestion && <div className="workspace-analysis-welcome hero-enter" role="status">
                    <h1 className="workspace-ready-heading [overflow-wrap:anywhere]">{pendingQuestion}</h1>
                    <p className="workspace-ready-description">{duckDb.tableError ? "Your question is queued. Retry loading to continue." : "Preparing your dataset…"}</p>
                  </div>}
                  {!pendingQuestion && ask.turns.length === 0 && <div className="workspace-analysis-welcome hero-enter">
                    <div className="workspace-welcome-icon"><WorkspaceIcon name="spark" width={28} height={28}/></div>
                    <h1 className="workspace-ready-heading">What would you like to discover?</h1>
                    <p className="workspace-ready-description">Ask a question about <span className="font-medium break-all">{csv.data.fileName}</span>.</p>
                    {welcome.text && <div className="mt-5"><WelcomeSummary text={welcome.text}/></div>}
                    {welcome.loading && !welcome.text && <p className="text-xs text-[var(--color-text-muted)] mt-4">Inspecting your dataset…</p>}
                    <ProactiveInsights data={csv.data} onAsk={handleAsk} disabled={isBusy || cooling}/><div className="mt-6">{isSampleData ? <SampleQuestions onAsk={handleAsk} isBusy={isBusy} cooldownUntil={ask.cooldownUntil}/> : <QuestionSuggestions title="Suggested questions for your dataset" questions={starters} onAsk={handleAsk} isBusy={isBusy} cooldownUntil={ask.cooldownUntil} initial/>}</div>
                  </div>}
                  {ask.turns.map((turn, i) => (
                    <div key={turn.id} id={`workspace-turn-${turn.id}`} className="workspace-turn-anchor">
                      <AnswerCard data={csv.data??undefined} turn={turn} pinned={pins.some(pin => pin.id === turn.id)}
                        onPin={snapshot => setPins(prev => prev.some(pin => pin.id === turn.id)
                          ? prev.filter(pin => pin.id !== turn.id) : [...prev, { ...snapshot, id: turn.id }])} number={i + 1} devMode={devMode.devMode} disableActions={isBusy || cooling} onRegenerate={ask.regenerate}/>
                    </div>
                  ))}
                  {latestTurn?.plan && latestTurn.verification?.status==="verified" && latestStage==="done" && <div className="memory-suggestions"><span>Continue this analysis</span>{["Same again","Same but overall",...(latestTurn.plan.column?["Same but average"]:[]),...csv.data.columns.filter(c=>c.type==="string").slice(0,2).map(c=>"Same but by "+c.name)].map(q=><button key={q} disabled={isBusy||cooling} className="workspace-small-button" onClick={()=>handleAsk(q)}>{q}</button>)}</div>}
                  {ask.turns.length > 0 && latestStage === "done" && <FollowUpChips suggestions={followUps} onAsk={handleAsk} isBusy={isBusy} cooldownUntil={ask.cooldownUntil}/>}
                </>
              )}
            </div>
          </div>
          {view === "analysis" && ask.turns.length > 0 && showLatest && <button type="button" className="workspace-latest-button" onClick={scrollToLatest}><WorkspaceIcon name="chevron" width={16} height={16}/> Latest response</button>}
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
                <div className="workspace-privacy-note flex flex-wrap justify-center gap-x-4 gap-y-1"><label><input type="checkbox" checked={Boolean(ask.shareDataContext)} disabled={isBusy} onChange={e => ask.setShareDataContext(e.target.checked)}/> Share sample values and results with AI</label>{ask.canSaveHistory && <label><input type="checkbox" checked={ask.saveHistory} disabled={isBusy} onChange={e => ask.setSaveHistory(e.target.checked)}/> Save analysis history to account</label>}<span>Files stay local; questions and schema go to AI.</span></div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}
