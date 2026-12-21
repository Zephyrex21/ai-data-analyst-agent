import { datasetHash } from "../lib/resultEvidence";
import { useMemo,useState } from "react";
import type { ParsedCsv } from "../lib/csv";
import { parseDataFile } from "../lib/dataFile";
import { createEngineFile } from "../lib/engineFile";
import { withRelationalDb } from "../lib/duckdb";
import { detectRelationships,prepareJoin } from "../lib/relationalAnalysis";
import { planAnalysisGraph,executeAnalysisGraph } from "../lib/analysisGraph";
import { downloadText } from "../lib/analysisReport";
import { ResultPanel } from "./ResultPanel";

const demoLookup:ParsedCsv={fileName:"region-teams-demo.csv",columns:[{name:"region",type:"string"},{name:"team",type:"string"}],rows:[{region:"North",team:"Alpine"},{region:"West",team:"Coastal"},{region:"South",team:"Delta"}],totalRows:3,warnings:[]};
export function RelationalWorkspace({data,busy,demo=false,devMode=false}:{data:ParsedCsv;busy:boolean;demo?:boolean;devMode?:boolean}){
  const [sources,setSources]=useState<ParsedCsv[]>(()=>demo?[data,demoLookup]:[data]);
  const [left,setLeft]=useState(0),[right,setRight]=useState(demo?1:-1);
  const [keyLeft,setKeyLeft]=useState(""),[keyRight,setKeyRight]=useState("");
  const [question,setQuestion]=useState(demo?"Total revenue by lookup_team":"");
  const [running,setRunning]=useState(false),[error,setError]=useState("");
  const [output,setOutput]=useState<Awaited<ReturnType<typeof executeAnalysisGraph>>|null>(null);
  const candidates=useMemo(()=>right>=0&&right!==left?detectRelationships(sources[left],sources[right]):[],[sources,left,right]);
  const locked=busy||running;
  const reset=()=>{setOutput(null);setError("");};
  async function upload(files:FileList|null){
    if(!files?.length||locked)return;
    setRunning(true);reset();
    try{
      if(sources.length+files.length>5)throw Error("Keep at most five datasets in this session.");
      if(Array.from(files).reduce((n,f)=>n+f.size,0)>25*1024*1024)throw Error("Uploads exceed the 25 MB batch limit.");
      const parsed=await Promise.all(Array.from(files).map(parseDataFile));
      const next=[...sources,...parsed];
      if(next.reduce((n,d)=>n+d.rows.length*d.columns.length,0)>2_000_000)throw Error("Session exceeds two million cells.");
      const size=next.reduce((n,d)=>n+createEngineFile(d,new File([],d.fileName)).size,0);
      if(size>25*1024*1024)throw Error("Session exceeds 25 MB.");
      setSources(next);
    }catch(e){setError(e instanceof Error?e.message:"Upload failed.");}finally{setRunning(false);}
  }
  async function run(){
    if(locked||!question.trim())return;
    reset();setRunning(true);
    try{
      const l=sources[left],r=right>=0?sources[right]:null;
      const relationship=keyLeft&&keyRight?{left:keyLeft,right:keyRight}:null;
      if(r&&!relationship)throw Error("Confirm a relationship or choose the keys manually.");
      const joined=r?prepareJoin(l,r,relationship!):null;
      const analytical=joined?.data??l;
      const planned=planAnalysisGraph(question,analytical);
      if(planned.kind!=="graph")throw Error(planned.message);
      const file=(d:ParsedCsv)=>createEngineFile(d,new File([],d.fileName));
      const result=await withRelationalDb(r?[{name:"source_left",file:file(l)},{name:"source_right",file:file(r)}]:[{name:"data",file:file(l)}],joined?.sql??null,run=>executeAnalysisGraph(planned.graph,analytical,run));
      setOutput(result);
    }catch(e){setError(e instanceof Error?e.message:"Analysis failed.");}finally{setRunning(false);}
  }
  async function exportEvidence(){
    if(!output||running)return;
    setRunning(true);setError("");
    try {
      const primary=sources[left],lookup=right>=0?sources[right]:null;
      const identities=await Promise.all([primary,...(lookup?[lookup]:[])].map(async d=>({name:d.fileName,sha256:await datasetHash(d),parsedRows:d.rows.length})));
      downloadText("verified-workflow.json",JSON.stringify({version:3,question,sources:identities,primary:primary.fileName,lookup:lookup?.fileName??null,relationship:keyLeft&&keyRight?{left:keyLeft,right:keyRight}:null,...output},(_,value)=>typeof value==="bigint"?value.toString():value,2),"application/json");
    }catch(e){setError(e instanceof Error?e.message:"Evidence export failed.");}finally{setRunning(false);}
  }
  const availableColumns=[...sources[left].columns.map(c=>c.name)];
  if(right>=0&&keyRight){const names=new Set(availableColumns.map(c=>c.toLowerCase()));for(const col of sources[right].columns.filter(c=>c.name!==keyRight)){let name="lookup_"+col.name;while(names.has(name.toLowerCase()))name="lookup_"+name;names.add(name.toLowerCase());availableColumns.push(name);}}
  const metric=sources[left].columns.find(c=>c.type==="number")?.name;
  return <section className="studio">
    <header className="studio-heading"><div><h1>Analysis Lab</h1><p>Combine datasets and execute checked, dependent analytical steps.</p></div><span className="studio-local"><span className="workspace-status-dot ready"/> Local · no API calls</span></header>
    <div className="dataset-lab studio-section"><h2 className="lab-title">Active datasets</h2>
      <div className="grid gap-2 sm:grid-cols-2">{sources.map((s,i)=><div key={i} className="border border-[var(--color-border)] rounded-xl p-3 min-w-0"><strong className="block truncate">{s.fileName}</strong><p>{s.totalRows.toLocaleString()} rows · {s.columns.length} columns</p>{i>0&&<button disabled={locked} className="analysis-action" onClick={()=>{setSources(sources.filter((_,j)=>j!==i));setLeft(0);setRight(-1);setKeyLeft("");setKeyRight("");reset();}}>Remove</button>}</div>)}</div>
      <label className="block mt-3 text-sm">Add datasets (CSV, Excel, JSON)<input className="block mt-2 max-w-full" type="file" multiple accept=".csv,.xlsx,.xls,.json" disabled={locked||sources.length>=5} onChange={e=>{void upload(e.target.files);e.currentTarget.value="";}}/></label>
    </div>
    <div className="dataset-lab studio-section"><h2 className="lab-title">Relationship planner</h2><div className="grid gap-4 sm:grid-cols-2">
      <label>Primary dataset<select className="lab-select w-full mt-1" disabled={locked} value={left} onChange={e=>{setLeft(Number(e.target.value));setRight(-1);setKeyLeft("");setKeyRight("");reset();}}>{sources.map((s,i)=><option key={i} value={i}>{s.fileName}</option>)}</select></label>
      <label>Lookup dataset<select className="lab-select w-full mt-1" disabled={locked} value={right} onChange={e=>{setRight(Number(e.target.value));setKeyLeft("");setKeyRight("");reset();}}><option value={-1}>None · single dataset</option>{sources.map((s,i)=>i!==left&&<option key={i} value={i}>{s.fileName}</option>)}</select></label>
    </div>{right>=0&&<>
      <p className="mt-3">Detected candidates use complete, unique lookup keys and exact matches. Confirm before running; unmatched primary rows are retained.</p>
      {candidates.slice(0,8).map((r,i)=><button disabled={locked} className="workspace-small-button mr-2 mb-2" key={i} onClick={()=>{setKeyLeft(r.left);setKeyRight(r.right);reset();}}>{r.left} → {r.right} · {r.matched}/{r.total} matches</button>)}
      <div className="grid gap-4 sm:grid-cols-2"><label>Primary key column<select className="lab-select w-full mt-1" disabled={locked} value={keyLeft} onChange={e=>{setKeyLeft(e.target.value);reset();}}><option value="">Select</option>{sources[left].columns.map(c=><option key={c.name}>{c.name}</option>)}</select></label><label>Unique lookup key<select className="lab-select w-full mt-1" disabled={locked} value={keyRight} onChange={e=>{setKeyRight(e.target.value);reset();}}><option value="">Select</option>{sources[right].columns.map(c=><option key={c.name}>{c.name}</option>)}</select></label></div>
    </>}</div>
    <form className="dataset-lab studio-section" onSubmit={e=>{e.preventDefault();void run();}}><h2 className="lab-title">Execute a verified workflow</h2>
      <p>Use column names or their spacing-normalized equivalents. Compose nested calculations and dependent thresholds. Ambiguous names require confirmation. Lookup columns use the lookup_ prefix.</p>
      <details><summary>Available column names</summary><p className="break-words">{availableColumns.join(" · ")}</p></details>
      <div className="flex gap-2 flex-wrap">{["How many rows?",...(metric?[`Total ${metric}`,`Ratio of total ${metric} versus count rows`,`Difference of maximum ${metric} versus minimum ${metric}`,`count_above(${metric}, average ${metric})`,`share(count_above(${metric}, average ${metric}), count rows)`]:[])].map(q=><button key={q} disabled={locked} type="button" className="workspace-small-button" onClick={()=>{setQuestion(q);reset();}}>{q}</button>)}</div>
      <label className="block mt-3">Analytical question<textarea className="w-full mt-2 rounded-lg border border-[var(--color-border)] bg-transparent p-3" rows={3} maxLength={1000} value={question} disabled={locked} onChange={e=>{setQuestion(e.target.value);reset();}} placeholder="Share of total revenue where region = 'North' versus total revenue"/></label>
      <button className="workspace-small-button" disabled={locked||!question.trim()} type="submit">{running?"Computing…":"Run verified analysis"}</button>
      {error&&<p className="workspace-error" role="alert">{error}</p>}
    </form>
    {output&&<div className="dataset-lab studio-section"><h2 className="lab-title">Verified conclusion</h2><p role="status">{output.conclusion}</p><ResultPanel spec={null} forceTable={false} result={output.result} question={question} answerMode={!devMode}/>
      {devMode&&output.evidence.map(e=><details className="analysis-code" key={e.id}><summary>{e.id} · {e.question} · verified · {e.ms} ms</summary>{e.dependencies.length>0&&<p className="text-sm">Depends on: {e.dependencies.join(", ")}</p>}<pre>{e.sql}</pre><ResultPanel spec={null} forceTable={true} result={e.result} question={e.question}/></details>)}
      {devMode&&output.formulaSql&&<details className="analysis-code"><summary>Final calculation SQL</summary><pre>{output.formulaSql}</pre></details>}
      {devMode&&<button className="workspace-small-button" disabled={locked} onClick={()=>void exportEvidence()}>Export evidence JSON</button>}
    </div>}
  </section>;
}
