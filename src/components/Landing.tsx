import { useState } from "react";
import { FeatureHighlights } from "./FeatureHighlights";
import { ArchitectureVisual } from "./ArchitectureVisual";
import { TechStackBadges } from "./TechStackBadges";
import { TerminalDemo } from "./TerminalDemo";
import { Reveal } from "./Reveal";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface LandingProps { onTryDemo: () => void; }

export function Landing({ onTryDemo }: LandingProps) {
  const [activeView, setActiveView] = useState(0);
  const phrases = ["See the proof.", "Find the signal.", "Find answers."];
  return (
    <main className="landing-main">
      <section className="flagship-hero">
        <div className="hero-atmosphere" aria-hidden="true"><span/><span/><span/></div>
        <div className="flagship-hero-copy hero-enter">
          <div className="hero-kicker"><span className="hero-kicker-icon"><WorkspaceIcon name="spark" width={14} height={14}/></span> AI-powered data analysis</div>
          <h1><span className="sr-only">Ask your data. See the proof.</span><span aria-hidden="true" className="hero-headline-first">{["Ask", "your", "data."].map((word, i) => <span key={word} style={{ animationDelay: `${i * 90}ms` }}>{word}{i < 2 ? " " : ""}</span>)}</span><span aria-hidden="true" className="hero-headline-cycle">{phrases.map((phrase, index) => <span key={phrase} className={`hero-headline-phrase ${index === activeView ? "is-active" : ""}`}>{phrase.split(" ").map((word, i, words) => <span key={word} className="hero-gradient-text hero-motion-word" style={{ animationDelay: `${i * 90}ms` }}>{word}{i < words.length - 1 ? " " : ""}</span>)}</span>)}</span></h1>
          <p className="hero-description">Turn a spreadsheet into a conversation. Get charts, statistics and answers backed by real SQL and Python execution — not AI guesswork.</p>
          <div className="hero-actions">
            <button onClick={onTryDemo} className="landing-primary">Launch workspace <WorkspaceIcon name="arrow" width={19} height={19}/></button>
            <a href="#architecture" className="landing-secondary">How it works <WorkspaceIcon name="chevron" width={15} height={15}/></a>
          </div>
          <div className="hero-support"><span><WorkspaceIcon name="check" width={14} height={14}/> No sign-in required</span><span><WorkspaceIcon name="file" width={14} height={14}/> CSV, Excel, JSON</span></div>
        </div>
        <div className="flagship-hero-visual hero-enter" style={{ animationDelay: "120ms" }}><TerminalDemo onViewChange={setActiveView}/></div>
      </section>
      <Reveal className="landing-capabilities">
        <div><WorkspaceIcon name="cpu" width={21} height={21}/><span><strong>2 execution engines</strong><small>DuckDB & Python</small></span></div>
        <div><WorkspaceIcon name="layers" width={21} height={21}/><span><strong>5 AI providers</strong><small>With automatic failover</small></span></div>
        <div><WorkspaceIcon name="shield" width={21} height={21}/><span><strong>Local computation</strong><small>Browser-based execution</small></span></div>
      </Reveal>
      <section id="features" className="landing-section">
        <Reveal><div className="landing-section-heading"><div><h2>Intelligence you can<br className="hidden sm:block"/> actually inspect.</h2></div><p>Go beyond ordinary AI chat. Explore the results, inspect generated queries and follow the evidence behind each answer.</p></div></Reveal>
        <FeatureHighlights/>
      </section>
      <section id="architecture" className="landing-section">
        <Reveal><div className="landing-section-heading"><h2>From a question<br className="hidden sm:block"/> to a real answer.</h2><p>A self-correcting analysis pipeline runs the computation and returns results from your data.</p></div></Reveal>
        <Reveal><ArchitectureVisual/></Reveal>
      </section>
      <section className="landing-tech"><Reveal><TechStackBadges/></Reveal></section>
      <Reveal><section className="landing-cta"><div className="landing-cta-glow" aria-hidden="true"/><div className="landing-cta-content"><WorkspaceIcon name="logo" width={33} height={33}/><h2>Your next insight starts<br className="hidden sm:block"/> with a question.</h2><p>Bring your own dataset or explore the included sales data.</p><button onClick={onTryDemo} className="landing-primary">Start analyzing <WorkspaceIcon name="arrow" width={19} height={19}/></button></div></section></Reveal>
    </main>
  );
}
