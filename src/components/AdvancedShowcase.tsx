import { useState, type CSSProperties } from "react";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { prepareLaunch, type WorkspaceLaunch } from "../lib/workspaceLaunch";
import { agentDemo, measurementData, outlierDemo, preparationDemo, showcaseCsv, statsDemo, trendData, trendDemo } from "../lib/showcaseDemo";

const modes = [
  { id:"semantic", icon:"search", label:"Semantic intelligence", title:"Understand before calculating.", description:"Resolve exact and normalized schema names. Request clarification when a metric may hide different definitions or units, instead of guessing.", details:["Explicit column bindings","Ambiguity-aware clarification","No calculation until meaning is clear"], target:undefined },
  { id:"memory", icon:"history", label:"Analytical memory", title:"Continue the thought.", description:"Build on the last verified aggregate. Change its grouping or operation while retaining existing filters, then independently check the new calculation.", details:["Session-only verified context","Explicit follow-up commands","No model call for supported transformations"], target:undefined },
  { id:"join", icon:"layers", label:"Multi-dataset analysis", title:"Connect the evidence.", description:"Discover candidate relationships across active files, confirm unique lookup keys, and execute checked analytical workflows over the joined data.", details:["Up to five active datasets","Exact match coverage","Guard against duplicate lookup keys"], target:"lab" },
  { id:"insights", icon:"spark", label:"Proactive insights", title:"Discover before you ask.", description:"Get a first-pass view of unusual measurements, incomplete numeric fields and distributions as soon as your dataset is ready.", details:["Local IQR screening","Bounded automatic profiling","No hidden API requests"], target:undefined },
  { id:"evidence", icon:"shield", label:"Result provenance", title:"Make every result inspectable.", description:"Trace a completed calculation back to its parsed dataset, execution plan, code and independent check. Export a portable evidence record.", details:["SHA-256 parsed dataset identity","Dependency and execution evidence","Explicit verification status"], target:undefined },
  { id:"evaluation", icon:"bar", label:"Reproducible evaluation", title:"Measured, not assumed.", description:"Reproduce the controlled component experiment and inspect the raw cases. Compare coverage against a frozen baseline and see how verification handles deliberately corrupted results.", details:["Independent Python gold oracle","26 fixed numerical and clarification cases","Six injected numerical faults blocked"], target:undefined },
  { id:"forecast", icon:"line", label:"Forecasting", title:"Explore what may come next.", description:"Turn dated records into daily, weekly or monthly trends and projected values. Compare the model’s holdout error with a last-value baseline.", details:["1–12 future periods","Chronological validation","Observed and forecast series"], target:"advanced" },
  { id:"outlier", icon:"warning", label:"Anomaly detection", title:"Find unusual observations.", description:"Screen measurements using Tukey’s IQR fences, and review flagged records with their original parsed row positions.", details:["Explicit upper and lower fences","Exact flagged record count","No automatic deletion"], target:"advanced" },
  { id:"stats", icon:"bar", label:"Statistical analysis", title:"Understand the distribution.", description:"Calculate summary statistics, sample standard deviation, quartiles and data completeness directly from your uploaded records.", details:["Up to 32 profiled columns","Missing and invalid value counts","Local calculations"], target:"advanced" },
  { id:"report", icon:"file", label:"Reports & replay", title:"Make the analysis reproducible.", description:"Generate a printable report and save a versioned workflow. Replay the same settings on a matching dataset, verified using SHA-256.", details:["Standalone HTML reports","JSON workflow recipes","Dataset fingerprint verification"], target:"advanced" },
  { id:"prepare", icon:"layers", label:"Data preparation", title:"Prepare data with confidence.", description:"Inspect data quality, preview cleaning operations and enrich files with lookup joins. Export a new CSV without modifying the original file.", details:["Duplicate and missing-value checks","Previewable cleaning","Exact-key lookup joins"], target:"studio" },
  { id:"agent", icon:"cpu", label:"Verified task graphs", title:"Follow the execution.", description:"Resolve schema ambiguity, break supported questions into dependent calculations, and verify each step before returning a conclusion.", details:["Schema-aware clarification","Verified dependency graphs","Inspectable execution evidence"], target:undefined },
] as const;
type Mode=typeof modes[number];
const fmt=(n:number|null)=>n===null?"—":new Intl.NumberFormat("en-US",{maximumFractionDigits:2}).format(n);

function Bars({items, kind}:{items:{label:string;value:number;projected?:boolean;flagged?:boolean}[];kind:string}) {
  const max=Math.max(...items.map(i=>i.value));
  return <div className="showcase-bars" role="img" aria-label={kind+": "+items.map(i=>i.label+" "+i.value+(i.projected?" projected":i.flagged?" flagged":"")).join(", ")}>
    {items.map((item,i)=><div className="showcase-bar-col" key={item.label} data-projected={!!item.projected} data-flagged={!!item.flagged}>
      <div className="showcase-bar-track"><div className="showcase-bar" style={{"--level":(item.value/max*100)+"%","--i":i} as CSSProperties}><span>{fmt(item.value)}</span></div></div>
      <span className="showcase-bar-label">{item.label}</span>
    </div>)}
  </div>;
}
function Metric({label,value}:{label:string;value:string}) {
  return <div className="showcase-metric"><span>{label}</span><strong>{value}</strong></div>;
}

function Preview({mode}:{mode:Mode}) {
  return <div className="showcase-screen" key={mode.id}>
    <div className="showcase-screen-top"><div><span className="showcase-screen-dot"/><span>{mode.label}</span></div><small>{mode.id==="evaluation"?"Published benchmark":mode.id==="forecast"||mode.id==="outlier"||mode.id==="stats"||mode.id==="insights"?"Calculated demo":"Example output"}</small></div>
    {mode.id==="forecast"&&<div className="showcase-screen-body">
      <div className="showcase-visual-heading"><div><p>Daily revenue</p><strong>{fmt(trendDemo.forecast.at(-1)!.value)}<small> projected</small></strong></div><div className="showcase-legend"><span><i/>Observed</span><span><i className="projected"/>Forecast</span></div></div>
      <Bars kind="Daily revenue" items={[...trendDemo.observed.map(x=>({label:x.period.slice(-2),value:x.value})),...trendDemo.forecast.map(x=>({label:x.period.slice(-2),value:x.value,projected:true}))]}/>
      <div className="showcase-metrics"><Metric label="Trend MAE" value={fmt(trendDemo.validation!.trendMAE)}/><Metric label="Baseline MAE" value={fmt(trendDemo.validation!.naiveMAE)}/><Metric label="Forecast horizon" value="3 days"/></div>
      <p className="showcase-note">Synthetic daily data · linear trend · January, days 01–09</p>
    </div>}
    {mode.id==="outlier"&&<div className="showcase-screen-body">
      <div className="showcase-visual-heading"><div><p>IQR screening</p><strong>{outlierDemo.count}<small> flagged record</small></strong></div><span className="showcase-flag"><WorkspaceIcon name="warning" width={14}/> Review required</span></div>
      <Bars kind="Measurements by record" items={measurementData.rows.map((row,i)=>({label:String(i+1),value:Number(row.measurement),flagged:outlierDemo.rows.some(x=>x.row===i+1)}))}/>
      <div className="showcase-metrics"><Metric label="Lower fence" value={fmt(outlierDemo.lower)}/><Metric label="Upper fence" value={fmt(outlierDemo.upper)}/><Metric label="Flagged value" value={fmt(outlierDemo.rows[0].value)}/></div>
      <p className="showcase-note">Synthetic measurements · one-based parsed row positions</p>
    </div>}
    {mode.id==="stats"&&<div className="showcase-screen-body">
      <div className="showcase-visual-heading"><div><p>Measurement profile</p><strong>{fmt(statsDemo.mean)}<small> mean</small></strong></div><span className="showcase-flag neutral">{statsDemo.count} valid values</span></div>
      <div className="showcase-range"><div className="showcase-range-line"><div className="showcase-range-box" style={{left:((statsDemo.q1!-statsDemo.min!)/(statsDemo.max!-statsDemo.min!)*100)+"%",width:((statsDemo.q3!-statsDemo.q1!)/(statsDemo.max!-statsDemo.min!)*100)+"%"}}/><div className="showcase-range-median" style={{left:((statsDemo.median!-statsDemo.min!)/(statsDemo.max!-statsDemo.min!)*100)+"%"}}/><i/><i/></div><div className="showcase-range-labels"><span>Min {fmt(statsDemo.min)}</span><span>Max {fmt(statsDemo.max)}</span></div><div className="showcase-quartiles"><span>Q1 <b>{fmt(statsDemo.q1)}</b></span><span>Median <b>{fmt(statsDemo.median)}</b></span><span>Q3 <b>{fmt(statsDemo.q3)}</b></span></div></div>
      <div className="showcase-metrics"><Metric label="Sample SD" value={fmt(statsDemo.sd)}/><Metric label="Missing" value={String(statsDemo.missing)}/><Metric label="Invalid" value={String(statsDemo.invalid)}/></div>
      <p className="showcase-note">Computed from nine synthetic measurements</p>
    </div>}
    {mode.id==="report"&&<div className="showcase-screen-body showcase-dual">
      <div className="showcase-document"><div className="showcase-file"><WorkspaceIcon name="file"/> <span>analysis.html</span><small>HTML</small></div><h4>Analytical report</h4><p>Daily revenue · 6 records</p><div className="showcase-document-stat"><span>Forecast horizon</span><strong>3 days</strong></div><div className="showcase-document-stat"><span>Trend MAE</span><strong>{fmt(trendDemo.validation!.trendMAE)}</strong></div><div className="showcase-document-stat"><span>Baseline MAE</span><strong>{fmt(trendDemo.validation!.naiveMAE)}</strong></div><div className="showcase-doc-lines"><i/><i/><i/></div></div>
      <div className="showcase-recipe"><div className="showcase-file"><WorkspaceIcon name="code"/><span>workflow.json</span><small>Excerpt</small></div><pre>{'{\n  "version": 1,\n  "sha256": "…",\n  "settings": {\n    "metric": "revenue",\n    "date": "date",\n    "period": "day",\n    "aggregation": "sum",\n    "horizon": 3\n  }\n}'}</pre><div className="showcase-check"><WorkspaceIcon name="shield"/> SHA-256 dataset fingerprint</div><p>Replay settings against matching parsed records.</p></div>
    </div>}
    {mode.id==="prepare"&&<div className="showcase-screen-body">
      <div className="showcase-visual-heading"><div><p>Cleaning preview</p><strong>5 <small>→</small> 3<small> records</small></strong></div><span className="showcase-flag neutral">Original retained</span></div>
      <div className="showcase-mini-table"><div><span>region</span><span>units</span><span>action</span></div>{[["North","12","Keep"],["North","12","Duplicate"],["West","8","Keep"],["South","—","Missing"],["East","6","Keep"]].map(([region,units,action],i)=><div key={i}><span>{region}</span><span>{units}</span><span className={action==="Keep"?"valid":"flagged"}>{action}</span></div>)}</div>
      <div className="showcase-screen-foot"><WorkspaceIcon name="layers"/> Preview cleaning · join lookup data · export CSV</div>
    </div>}
    {mode.id==="semantic"&&<div className="showcase-screen-body"><div className="showcase-query"><WorkspaceIcon name="chat"/> Total revenue</div><div className="showcase-callout"><WorkspaceIcon name="warning"/> Which metric do you mean?</div><div className="showcase-option">gross_revenue_usd <small>USD · gross</small></div><div className="showcase-option">net_revenue_eur <small>EUR · net</small></div><p className="showcase-note">Illustrative schema · no calculation executed until clarified.</p></div>}
    {mode.id==="memory"&&<div className="showcase-screen-body"><div className="showcase-query"><WorkspaceIcon name="chat"/> Total revenue where region = 'North'</div><div className="showcase-option">Verified aggregate <strong>180</strong></div><div className="showcase-query mt-4"><WorkspaceIcon name="chat"/> Same but average</div><div className="showcase-visual-heading"><div><p>Recalculated under the same filter</p><strong>90</strong></div><span className="showcase-flag neutral">Context retained</span></div><p className="showcase-note">Synthetic demo · North rows: 120, 60 · no additional model call.</p></div>}
    {mode.id==="join"&&<div className="showcase-screen-body"><div className="showcase-join"><div>revenue.csv <small>4 rows</small></div><WorkspaceIcon name="layers" width={24}/><div>region-teams.csv <small>3 rows</small></div></div><div className="showcase-option">region → region <strong>4/4 matches</strong></div><div className="showcase-mini-table"><div><span>Team</span><span>Revenue</span><span>Source</span></div>{[["Alpine","180"],["Coastal","80"],["Delta","45"]].map(([team,value])=><div key={team}><span>{team}</span><span>{value}</span><span className="valid">Matched</span></div>)}</div><p className="showcase-note">Synthetic join · user confirms the relationship before execution.</p></div>}
    {mode.id==="insights"&&<div className="showcase-screen-body"><div className="showcase-visual-heading"><div><p>Automatic screening · measurement</p><strong>{outlierDemo.count}<small> unusual observation</small></strong></div><span className="showcase-flag">Review</span></div><Bars kind="Measurements by record" items={measurementData.rows.map((r,i)=>({label:String(i+1),value:Number(r.measurement),flagged:outlierDemo.rows.some(x=>x.row===i+1)}))}/><div className="showcase-metrics"><Metric label="Lower fence" value={fmt(outlierDemo.lower)}/><Metric label="Upper fence" value={fmt(outlierDemo.upper)}/><Metric label="Flagged" value={fmt(outlierDemo.rows[0].value)}/></div><p className="showcase-note">All nine synthetic records screened · a flag is not proof of an error.</p></div>}
    {mode.id==="evidence"&&<div className="showcase-screen-body"><div className="showcase-query"><WorkspaceIcon name="file"/> analysis-evidence.json</div><div className="showcase-option">Dataset <strong>4 records</strong></div><div className="showcase-option">SHA-256 <strong>Computed on export</strong></div><div className="showcase-option">SQL result <strong>305</strong></div><div className="showcase-option">Independent check <strong className="showcase-valid">Verified</strong></div><p className="showcase-note">Illustrative evidence record · actual exports include code, plan, checks and result previews.</p></div>}
    {mode.id==="evaluation"&&<div className="showcase-screen-body"><div className="showcase-visual-heading"><div><p>Controlled ablation · correct outcomes</p><strong>26/26</strong></div><span className="showcase-flag neutral">Published results</span></div><div className="showcase-eval">{[["Exact parser",8],["Semantic parser",17],["Semantic + task graph",26]].map(([label,n])=><div key={label}><span>{label}</span><div><i style={{width:Number(n)/26*100+"%"}}/></div><strong>{n}/26</strong></div>)}</div><p className="showcase-note">22 numerical + 4 clarification cases. Developer-authored controlled evaluation, not general LLM accuracy.</p></div>}
    {mode.id==="agent"&&<div className="showcase-screen-body">
      <div className="showcase-query"><WorkspaceIcon name="chat"/> What percentage of rows have revenue above its average?</div>
      <pre className="showcase-sql"><span>step 1</span> average revenue = 76.25{"\n"}<span>step 2</span> count above step 1 = 2{"\n"}<span>step 3</span> count rows = 4{"\n"}<span>step 4</span> share = 50%</pre>
      <div className="showcase-trace">{["Resolve the revenue column","Calculate and verify the threshold","Count above the verified threshold","Verify the final percentage"].map((step,i)=><div key={step} style={{"--i":i} as CSSProperties}><span className="showcase-trace-dot"><WorkspaceIcon name="check" width={12}/></span>{step}</div>)}</div>
      <p className="showcase-note">Example workflow · each dependency checked separately</p>
    </div>}
  </div>;
}

export function AdvancedShowcase({open}:{open:()=>void}) {
  const [active,setActive]=useState<(typeof modes)[number]["id"]>("agent");
  const mode=modes.find(m=>m.id===active)!;
  function launch() {
    const setup = mode.id==="prepare" ? {name:"cleaning-demo.csv",csv:preparationDemo} :
      ["agent","memory","join","evidence"].includes(mode.id) ? {name:"regional-revenue-demo.csv",csv:agentDemo} :
      mode.id==="semantic"?{name:"revenue-metrics-demo.csv",csv:"gross_revenue_usd,net_revenue_eur\n120,90\n80,55\n"} :
      mode.id==="outlier"||mode.id==="stats"||mode.id==="insights" ? {name:measurementData.fileName,csv:showcaseCsv(measurementData)} :
      {name:trendData.fileName,csv:showcaseCsv(trendData)};
    const request:WorkspaceLaunch={file:new File([setup.csv],setup.name,{type:"text/csv"}),question:mode.id==="agent"?"What percentage of rows have revenue above its average?":mode.id==="memory"?"Total revenue where region = 'North'":mode.id==="semantic"||mode.id==="evidence"?"Total revenue":"",sample:false,target:mode.target};
    prepareLaunch(request);open();
  }
  return <section id="advanced-showcase" className="showcase" aria-labelledby="showcase-title">
    <div className="showcase-heading"><div><p className="showcase-kicker"><WorkspaceIcon name="spark" width={16}/> Advanced capabilities</p><h2 id="showcase-title">An analytical agent.<br/><span>Not just a chatbot.</span></h2></div><p>Inspect the execution plan, numerical checks, context and evidence behind supported analytical workflows.</p></div>
    <div className="showcase-frame">
      <div className="showcase-tabs" role="group" aria-label="Advanced capability examples">
        {[modes.find(m=>m.id==="agent")!,...modes.slice(0,6)].map(item=><button key={item.id} aria-pressed={active===item.id} onClick={()=>setActive(item.id)}><WorkspaceIcon name={item.icon} width={19}/><span>{item.label}</span></button>)}
      </div>
      <div className="showcase-secondary" role="group" aria-label="Additional analytical tools">{modes.filter(m=>["forecast","outlier","stats","report","prepare"].includes(m.id)).map(item=><button key={item.id} aria-pressed={active===item.id} onClick={()=>setActive(item.id)}><WorkspaceIcon name={item.icon} width={15}/>{item.label}</button>)}</div>
      <div className="showcase-panel">
        <div className="showcase-copy" key={mode.id}>
          <div className="showcase-icon"><WorkspaceIcon name={mode.icon} width={23} height={23}/></div>
          <h3>{mode.title}</h3><p>{mode.description}</p>
          <ul>{mode.details.map(detail=><li key={detail}><WorkspaceIcon name="check" width={15}/>{detail}</li>)}</ul>
          {mode.id==="evaluation"?<a className="showcase-cta" href="https://github.com/Zephyrex21/ai-data-analyst-agent/blob/main/docs/ablation.md" target="_blank" rel="noreferrer">Read evaluation report <WorkspaceIcon name="arrow" width={17}/></a>:<button className="showcase-cta" onClick={launch}>Try with example data <WorkspaceIcon name="arrow" width={17}/></button>}
        </div>
        <Preview mode={mode}/>
      </div>
      <div className="showcase-bottom"><span><WorkspaceIcon name="shield" width={15}/> Advanced analytics run locally</span><span><WorkspaceIcon name="code" width={15}/> Inspectable methods</span><span><WorkspaceIcon name="file" width={15}/> Exportable results</span></div>
    </div>
  </section>;
}
