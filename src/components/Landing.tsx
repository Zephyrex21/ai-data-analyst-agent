import { FeatureHighlights } from "./FeatureHighlights";
import { ArchitectureVisual } from "./ArchitectureVisual";
import { TechStackBadges } from "./TechStackBadges";
import { TerminalDemo } from "./TerminalDemo";
import { Reveal } from "./Reveal";

interface LandingProps { onTryDemo: () => void; }

export function Landing({ onTryDemo }: LandingProps) {
  return (
    <main className="w-full max-w-6xl flex flex-col gap-20 sm:gap-24 pb-8">
      <section className="hero-stage grid lg:grid-cols-[1fr_1fr] items-center gap-10 lg:gap-14 py-12 sm:py-16 lg:py-24">
        <div className="hero-enter min-w-0">
          <div className="flex items-center gap-2 text-xs font-semibold text-[var(--color-accent)] mb-5"><span className="h-2 w-2 rounded-full bg-[var(--color-accent)]"/> AI-powered data analysis</div>
          <h1 className="text-[clamp(2.75rem,5.3vw,4.7rem)] leading-[1.04] tracking-[-0.055em] font-semibold">Your data.<br/>Real answers.<br/><span className="text-[var(--color-accent)]">Zero guesswork.</span></h1>
          <p className="mt-5 text-base sm:text-lg leading-relaxed text-[var(--color-text-muted)] max-w-lg">Ask questions in plain English and get results backed by executed SQL, Python, and computed statistics.</p>
          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button onClick={onTryDemo} className="clay clay-pressable clay-solid-accent px-5 py-3 text-sm font-semibold flex items-center gap-3">Launch workspace <span aria-hidden="true">→</span></button>
            <a href="https://github.com/Zephyrex21/ai-data-analyst-agent" className="clay clay-pressable px-5 py-3 text-sm font-medium" target="_blank" rel="noreferrer">View source</a>
          </div>
          <p className="mt-4 text-xs text-[var(--color-text-muted)]">CSV, Excel and JSON · Try sample data without signing in</p>
        </div>
        <div className="hero-enter min-w-0" style={{ animationDelay: "140ms" }}><TerminalDemo/></div>
      </section>
      <section id="features" className="scroll-mt-28 flex flex-col gap-6">
        <div><h2 className="text-3xl sm:text-4xl font-semibold tracking-tight">Built for questions, not guesswork.</h2><p className="mt-2 text-[var(--color-text-muted)]">From natural language to results you can inspect.</p></div>
        <FeatureHighlights />
      </section>
      <section id="architecture" className="scroll-mt-28 flex flex-col gap-6">
        <h2 className="text-3xl sm:text-4xl font-semibold tracking-tight">From question to evidence.</h2>
        <Reveal><ArchitectureVisual /></Reveal>
      </section>
      <section className="flex flex-col gap-5"><h2 className="text-2xl font-semibold tracking-tight">Built with</h2><Reveal><TechStackBadges /></Reveal></section>
      <section className="clay text-center p-8 sm:p-12">
        <h2 className="text-3xl font-semibold tracking-tight">Ready to explore your data?</h2>
        <p className="mt-2 text-[var(--color-text-muted)]">Start with a file of your own or the included sales dataset.</p>
        <button onClick={onTryDemo} className="clay clay-pressable clay-solid-accent mt-5 px-6 py-3 text-sm font-semibold">Start analyzing →</button>
      </section>
    </main>
  );
}
