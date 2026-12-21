import type { ConversationTurn } from "../hooks/useAskQuestion";
import { formatDisplayValue } from "./formatValue";
import { slugifyForFilename } from "./downloadCsv";

const ENGINE_LABELS: Record<string, string> = {
  sql: "SQL",
  python: "Python",
  insights: "Insights",
  meta: "Info",
};

// Cells are data, not Markdown or HTML. Keep each value within its own column.
const markdownCell=(value:unknown)=>formatDisplayValue(value).replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/\\/g,"\\\\").replace(/\|/g,"\\|").replace(/\r\n|\r|\n/g," ↵ ");

function formatResultAsMarkdownTable(turn: ConversationTurn): string | null {
  if (!turn.result || turn.result.rows.length === 0) return null;
  const { columns, rows } = turn.result;
  const preview = rows.slice(0, 20); // reports stay readable; full data is still a CSV download away
  const header = `| ${columns.map(markdownCell).join(" | ")} |`;
  const divider = `| ${columns.map(() => "---").join(" | ")} |`;
  const body = preview
    .map((row) => `| ${columns.map((c) => markdownCell(row[c])).join(" | ")} |`)
    .join("\n");
  const truncatedNote = rows.length > preview.length ? `\n\n*(showing ${preview.length} of ${rows.length} rows)*` : "";
  return `${header}\n${divider}\n${body}${truncatedNote}`;
}

function formatTurnAsMarkdown(turn: ConversationTurn, index: number, includeDiagnostics: boolean): string {
  const lines: string[] = [`## ${index + 1}. ${turn.question}`];

  if (includeDiagnostics && turn.engine) {
    const label = ENGINE_LABELS[turn.engine] ?? turn.engine;
    lines.push(`*Engine: ${label}*`);
  }

  if (turn.error) {
    lines.push(`\n> ${turn.error}`);
    return lines.join("\n");
  }

  if (turn.narrative) {
    lines.push(`\n${turn.narrative}`);
  }

  if(turn.summary && turn.summary!==turn.narrative) lines.push(`
### Key takeaway

${turn.summary}`);
  if(turn.statsSummary) lines.push(`
### Data summary

${turn.statsSummary}`);
  if(turn.result?.truncated) lines.push("\nResult limited to the first 5,000 rows.");
  if(!includeDiagnostics&&turn.result&&turn.verification?.status==="not_checked") lines.push("\nThis calculation has not been independently cross-checked.");
  if (includeDiagnostics && turn.memory) lines.push(`\nContext: turn #${turn.memory.sourceTurnId} — ${turn.memory.sourceQuestion}; filters retained.`);
  if (includeDiagnostics && turn.sourceTurnId) lines.push(`\nReused result from turn #${turn.sourceTurnId}.`);
  if (includeDiagnostics && turn.verification) lines.push(`\nVerification: ${turn.verification.status} — ${turn.verification.detail}`);
  if (includeDiagnostics && turn.workflow) {
    lines.push("\nVerified task graph:");
    for(const step of turn.workflow.evidence)lines.push(`\n- ${step.id}: ${step.question} (dependencies: ${step.dependencies.join(", ")||"source data"}; ${step.verification})\n\x60\x60\x60sql\n${step.sql}\n\x60\x60\x60\n${JSON.stringify(step.result.rows.slice(0,20))}`);
  }
  if (includeDiagnostics && turn.plan) lines.push(`\n\`\`\`json\n${JSON.stringify(turn.plan,null,2)}\n\`\`\``);
  if (includeDiagnostics && turn.sql) {
    const lang = turn.engine === "python" ? "python" : "sql";
    lines.push(`\n\`\`\`${lang}\n${turn.sql}\n\`\`\``);
  }

  const table = formatResultAsMarkdownTable(turn);
  if (table) lines.push(`\n${table}`);

  return lines.join("\n");
}

/** Builds a self-contained Markdown report of the whole conversation so far. Exported for testing. */
export function buildConversationReport(turns: ConversationTurn[], datasetName: string, includeDiagnostics = true): string {
  const doneTurns = turns.filter((t) => t.stage === "done" || t.stage === "error");
  const header = `# Conversation report — ${datasetName}\n\n${doneTurns.length} question${doneTurns.length === 1 ? "" : "s"} answered.`;
  const body = doneTurns.map((t, i) => formatTurnAsMarkdown(t, i, includeDiagnostics)).join("\n\n---\n\n");
  return `${header}\n\n---\n\n${body}\n`;
}

export function downloadConversationReport(turns: ConversationTurn[], datasetName: string, includeDiagnostics = true): void {
  const markdown = buildConversationReport(turns, datasetName, includeDiagnostics);
  const blob = new Blob([markdown], { type: "text/markdown;charset=utf-8;" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${slugifyForFilename(datasetName)}-conversation.md`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
