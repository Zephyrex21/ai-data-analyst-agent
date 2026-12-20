import { useCooldown } from "../hooks/useCooldown";
import { WorkspaceIcon } from "./WorkspaceIcon";

interface Props { title: string; questions: string[]; onAsk: (question: string) => void; isBusy: boolean; cooldownUntil?: number; initial?: boolean; }

export function QuestionSuggestions({ title, questions, onAsk, isBusy, cooldownUntil = 0, initial = false }: Props) {
  const { cooling } = useCooldown(cooldownUntil);
  if (!questions.length) return null;
  return (
    <section className={initial ? "analysis-suggestions initial-suggestions" : "analysis-suggestions"} aria-label={title}>
      <h2 className="text-xs font-medium text-[var(--color-text-muted)] mb-2">{title}</h2>
      <div className="suggestion-grid">
        {questions.map((question, index) => (
          <button key={question} type="button" disabled={isBusy || cooling} className="suggestion-button" onClick={() => onAsk(question)} style={{ animationDelay: `${index * 35}ms` }}>
            <WorkspaceIcon name={initial ? "spark" : "chat"} width={15} height={15}/><span>{question}</span><WorkspaceIcon className="suggestion-arrow" name="arrow" width={14} height={14}/>
          </button>
        ))}
      </div>
    </section>
  );
}
