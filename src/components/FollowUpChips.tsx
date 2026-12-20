import { QuestionSuggestions } from "./QuestionSuggestions";

interface FollowUpChipsProps {
  suggestions: string[];
  onAsk: (question: string) => void;
  isBusy: boolean;
  cooldownUntil?: number;
}

export function FollowUpChips({ suggestions, ...props }: FollowUpChipsProps) {
  return <QuestionSuggestions {...props} title="Continue exploring" questions={suggestions}/>;
}
