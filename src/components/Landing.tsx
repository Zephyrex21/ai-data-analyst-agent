import { useState } from "react";
import { AgentPrompt } from "./AgentPrompt";
import { SignalWave } from "./SignalWave";
import { FeatureHighlights } from "./FeatureHighlights";
import { ArchitectureVisual } from "./ArchitectureVisual";
import { TechStackBadges } from "./TechStackBadges";
import { TerminalDemo } from "./TerminalDemo";
import { Reveal } from "./Reveal";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface LandingProps { onTryDemo: () => void; }

export function Landing({ onTryDemo }: LandingProps) {
  const [activeView, setActiveView] = useState(0);
  const [paused, setPaused] = useState(false);
  const phrases = ["See the proof.", "Find the signal.", "Find answers."];
  return (
    <main className="landing-main">
      <section className="agent-hero">
        <SignalWave paused={paused}/>
        <div className="agent-intro hero-enter">
          <h1><span className="sr-only">Ask your data. See the proof.</span>
            <span aria-hidden="true">Ask your data. </span>
            <span aria-hidden="true" className="agent-phrase"><span key={activeView} className="hero-headline-phrase is-active">{phrases[activeView]}</span></span>
          </h1>
          <p>Turn a spreadsheet into charts and answers you can verify. <br/>Your AI analyst runs SQL and Python in your browser.</p>
          <AgentPrompt open={onTryDemo}/>
        </div>
        <button className="wave-pause" aria-label={paused ? "Play background animation" : "Pause background animation"} onClick={() => setPaused(!paused)}><WorkspaceIcon name={paused ? "play" : "pause"} width={16}/></button>
      </section>
      <section id="demo" aria-label="Interactive example"><TerminalDemo onViewChange={setActiveView}/></section>
      <section id="features" className="landing-section">
        <Reveal><div className="landing-section-heading"><div><h2>Look inside the analysis.</h2></div><p>Check the code, review the results and see where your data goes.</p></div></Reveal>
        <FeatureHighlights/>
      </section>
      <section id="architecture" className="landing-section">
        <Reveal><div className="landing-section-heading"><h2>From a question<br className="hidden sm:block"/> to a real answer.</h2><p>A self-correcting analysis pipeline runs the computation and returns results from your data.</p></div></Reveal>
        <Reveal><ArchitectureVisual/></Reveal>
      </section>
      <section className="landing-tech"><Reveal><TechStackBadges/></Reveal></section>
      <Reveal><section className="landing-cta"><div className="landing-cta-glow" aria-hidden="true"/><div className="landing-cta-content"><WorkspaceIcon name="logo" width={33} height={33}/><h2>What will you ask first?</h2><p>Bring your own dataset or explore the included sales data.</p><button onClick={onTryDemo} className="landing-primary">Start analyzing <WorkspaceIcon name="arrow" width={19} height={19}/></button></div></section></Reveal>
    </main>
  );
}
