import { useState, type CSSProperties } from "react";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { prepareLaunch, type WorkspaceLaunch } from "../lib/workspaceLaunch";
import { agentDemo } from "../lib/showcaseDemo";

const modes = [
  { id:"semantic", icon:"search", label:"Semantic intelligence", title:"Understand before calculating.", description:"Resolve exact and normalized schema names. Request clarification when a metric may hide different definitions or units, instead of guessing.", details:["Explicit column bindings","Ambiguity-aware clarification","No calculation until meaning is clear"], target:undefined },
  { id:"memory", icon:"history", label:"Analytical memory", title:"Continue the thought.", description:"Build on the last verified aggregate. Change its grouping or operation while retaining existing filters, then independently check the new calculation.", details:["Session-only verified context","Explicit follow-up commands","No model call for supported transformations"], target:undefined },
  { id:"join", icon:"layers", label:"Multi-dataset analysis", title:"Connect the evidence.", description:"Discover candidate relationships across active files, confirm unique lookup keys, and execute checked analytical workflows over the joined data.", details:["Up to five active datasets","Exact match coverage","Guard against duplicate lookup keys"], target:"lab" },
  { id:"evidence", icon:"shield", label:"Result provenance", title:"Make every result inspectable.", description:"Trace a completed calculation back to its parsed dataset, execution plan, code and independent check. Export a portable evidence record.", details:["SHA-256 parsed dataset identity","Dependency and execution evidence","Explicit verification status"], target:undefined },
  { id:"agent", icon:"cpu", label:"Verified task graphs", title:"Follow the execution.", description:"Resolve schema ambiguity, break supported questions into dependent calculations, and verify each step before returning a conclusion.", details:["Schema-aware clarification","Verified dependency graphs","Inspectable execution evidence"], target:undefined },
] as const;
type Mode=typeof modes[number];
function Preview({mode}:{mode:Mode}) {
  return <div className="showcase-screen" key={mode.id}>
    <div className="showcase-screen-top"><div><span className="showcase-screen-dot"/><span>{mode.label}</span></div><small>Example output</small></div>
    {mode.id==="semantic"&&<div className="showcase-screen-body"><div className="showcase-query"><WorkspaceIcon name="chat"/> Total revenue</div><div className="showcase-callout"><WorkspaceIcon name="warning"/> Which metric do you mean?</div><div className="showcase-option">gross_revenue_usd <small>USD · gross</small></div><div className="showcase-option">net_revenue_eur <small>EUR · net</small></div><p className="showcase-note">Illustrative schema · no calculation executed until clarified.</p></div>}
    {mode.id==="memory"&&<div className="showcase-screen-body"><div className="showcase-query"><WorkspaceIcon name="chat"/> Total revenue where region = 'North'</div><div className="showcase-option">Verified aggregate <strong>180</strong></div><div className="showcase-query mt-4"><WorkspaceIcon name="chat"/> Same but average</div><div className="showcase-visual-heading"><div><p>Recalculated under the same filter</p><strong>90</strong></div><span className="showcase-flag neutral">Context retained</span></div><p className="showcase-note">Synthetic demo · North rows: 120, 60 · no additional model call.</p></div>}
    {mode.id==="join"&&<div className="showcase-screen-body"><div className="showcase-join"><div>revenue.csv <small>4 rows</small></div><WorkspaceIcon name="layers" width={24}/><div>region-teams.csv <small>3 rows</small></div></div><div className="showcase-option">region → region <strong>4/4 matches</strong></div><div className="showcase-mini-table"><div><span>Team</span><span>Revenue</span><span>Source</span></div>{[["Alpine","180"],["Coastal","80"],["Delta","45"]].map(([team,value])=><div key={team}><span>{team}</span><span>{value}</span><span className="valid">Matched</span></div>)}</div><p className="showcase-note">Synthetic join · user confirms the relationship before execution.</p></div>}
    {mode.id==="evidence"&&<div className="showcase-screen-body"><div className="showcase-query"><WorkspaceIcon name="file"/> analysis-evidence.json</div><div className="showcase-option">Dataset <strong>4 records</strong></div><div className="showcase-option">SHA-256 <strong>Computed on export</strong></div><div className="showcase-option">SQL result <strong>305</strong></div><div className="showcase-option">Independent check <strong className="showcase-valid">Verified</strong></div><p className="showcase-note">Illustrative evidence record · actual exports include code, plan, checks and result previews.</p></div>}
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
    const setup = mode.id==="semantic" ? {name:"revenue-metrics-demo.csv",csv:"gross_revenue_usd,net_revenue_eur\n120,90\n80,55\n"} :
      {name:"regional-revenue-demo.csv",csv:agentDemo};
    const request:WorkspaceLaunch={file:new File([setup.csv],setup.name,{type:"text/csv"}),question:mode.id==="agent"?"What percentage of rows have revenue above its average?":mode.id==="memory"?"Total revenue where region = 'North'":mode.id==="semantic"||mode.id==="evidence"?"Total revenue":"",sample:false,target:mode.target};
    prepareLaunch(request);open();
  }
  return <section id="advanced-showcase" className="showcase" aria-labelledby="showcase-title">
    <div className="showcase-heading"><div><p className="showcase-kicker"><WorkspaceIcon name="spark" width={16}/> Advanced capabilities</p><h2 id="showcase-title">An analytical agent.<br/><span>Not just a chatbot.</span></h2></div><p>Inspect the execution plan, numerical checks, context and evidence behind supported analytical workflows.</p></div>
    <div className="showcase-frame">
      <div className="showcase-tabs" role="group" aria-label="Advanced capability examples">
        {[modes.find(m=>m.id==="agent")!,...modes.filter(m=>m.id!=="agent")].map(item=><button key={item.id} aria-pressed={active===item.id} onClick={()=>setActive(item.id)}><WorkspaceIcon name={item.icon} width={19}/><span>{item.label}</span></button>)}
      </div>
      <div className="showcase-panel">
        <div className="showcase-copy" key={mode.id}>
          <div className="showcase-icon"><WorkspaceIcon name={mode.icon} width={23} height={23}/></div>
          <h3>{mode.title}</h3><p>{mode.description}</p>
          <ul>{mode.details.map(detail=><li key={detail}><WorkspaceIcon name="check" width={15}/>{detail}</li>)}</ul>
          <button className="showcase-cta" onClick={launch}>Try with example data <WorkspaceIcon name="arrow" width={17}/></button>
        </div>
        <Preview mode={mode}/>
      </div>
      <div className="showcase-bottom"><span><WorkspaceIcon name="shield" width={15}/> Advanced analytics run locally</span><span><WorkspaceIcon name="code" width={15}/> Inspectable methods</span><span><WorkspaceIcon name="file" width={15}/> Exportable results</span></div>
    </div>
  </section>;
}
