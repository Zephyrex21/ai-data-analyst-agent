import { SAMPLE_QUESTIONS } from "../lib/sampleData";
import { QuestionSuggestions } from "./QuestionSuggestions";

interface SampleQuestionsProps {
  onAsk: (question: string) => void;
  isBusy: boolean;
  cooldownUntil?: number;
}

export function SampleQuestions(props: SampleQuestionsProps) {
  return <QuestionSuggestions {...props} title="Try a sample question" questions={SAMPLE_QUESTIONS} initial/>;
}
