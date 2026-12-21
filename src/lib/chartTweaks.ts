// Phase 29 — "make that a bar chart" / "sort descending" are pure display
// instructions on an answer that's already been computed. They deliberately
// never touch the LLM, the cache, or the cooldown: there's no new data to
// fetch, just a different way to show data that's already sitting in the
// last turn's result. If a question doesn't parse as a tweak, this returns
// null and the caller falls through to the normal engine pipeline —
// nothing here can accidentally swallow a real question.

export type ChartTypeOverride = "bar" | "line" | "pie" | "table";
export type SortOverride = "asc" | "desc";

export interface ChartTweak {
  chartType?: ChartTypeOverride;
  sort?: SortOverride;
}

// Only complete display-only commands are handled locally. New data questions go to the agent.
export function parseChartTweak(question: string): ChartTweak | null {
  const q = question.toLowerCase().trim().replace(/[.!?]+$/, "").replace(/ please$/, "");
  const chunks = q.split(/,\s*|\s+and\s+/);
  const tweak: ChartTweak = {};
  for (const chunk of chunks) {
    const chart = chunk.match(/^(?:just )?(?:(?:make|show|display|put|turn) (?:it|that|this|me)(?: (?:as|into))?|switch to|change to|view as|as) (?:a |the )?(bar(?: chart| graph)?|line(?: chart| graph)?|trend line|pie(?: chart| graph)?|table)$/);
    if (chart) {
      tweak.chartType = chart[1].includes("line") ? "line" : chart[1].split(" ")[0] as ChartTypeOverride;
    } else if (/^(?:sort (?:it )?)?(?:descending|desc|highest to lowest|biggest first|largest first|high to low)$/.test(chunk)) {
      tweak.sort = "desc";
    } else if (/^(?:sort (?:it )?)?(?:ascending|asc|lowest to highest|smallest first|low to high)$/.test(chunk)) {
      tweak.sort = "asc";
    } else return null;
  }
  return tweak.chartType || tweak.sort ? tweak : null;
}
