import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { MemoryRouter } from "react-router-dom";
import { ToolPage } from "./ToolPage";

const mocks = vi.hoisted(() => ({
  data: { fileName: "test.csv", totalRows: 2, columns: [{ name: "region", type: "string" }, { name: "revenue", type: "number" }], rows: [{ region: "North", revenue: "10" }, { region: "South", revenue: "20" }], warnings: [] },
  reset: vi.fn(),
  ask: vi.fn(),
  turns: [] as { id: number; question: string; stage: string }[],
  export: vi.fn(),
}));

vi.mock("../hooks/useCsvData", () => ({ useCsvData: () => ({ data: mocks.data, isLoading: false, error: null, reset: mocks.reset, loadFile: vi.fn() }) }));
vi.mock("../hooks/useDuckDb", () => ({ useDuckDb: () => ({ isLoadingTable: false, isTableReady: true, tableError: null, resetTable: vi.fn(), loadTable: vi.fn() }) }));
vi.mock("../hooks/useAskQuestion", () => ({ useAskQuestion: () => ({ metrics: [], turns: mocks.turns, ask: mocks.ask, reset: vi.fn(), isBusy: false, provider: "groq", cooldownUntil: 0, setProvider: vi.fn(), regenerate: vi.fn() }) }));
vi.mock("../hooks/useDevMode", () => ({ useDevMode: () => ({ devMode: false, setDevMode: vi.fn() }) }));
vi.mock("../hooks/useWelcomeSummary", () => ({ useWelcomeSummary: () => ({ text: "", loading: false }) }));
vi.mock("../lib/pyodide", () => ({ warmUpPyodide: vi.fn() }));
vi.mock("../lib/downloadConversationReport", () => ({ downloadConversationReport: mocks.export }));
vi.mock("../contexts/AuthContext", () => ({ useAuth: () => ({ user: null, loading: false }) }));
vi.mock("../contexts/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("../components/AnswerCard", () => ({ AnswerCard: ({ turn }: { turn: { question: string } }) => createElement("p", null, turn.question) }));

describe("analytics workspace", () => {
  let host: HTMLDivElement;
  let root: Root;
  function render() { act(() => root.render(createElement(MemoryRouter, null, createElement(ToolPage)))); }
  function click(target: Element | null) {
    expect(target).not.toBeNull();
    act(() => (target as HTMLElement).click());
  }

  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    Element.prototype.scrollIntoView = vi.fn();
    mocks.turns.length = 0;
    vi.clearAllMocks();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });

  it("keeps the composer in a separate persistent workspace pane", () => {
    render();
    expect(host.querySelector(".workspace-composer textarea")).not.toBeNull();
    expect(host.querySelector(".workspace-scroll .workspace-composer")).toBeNull();
    expect(host.querySelector('[aria-label="Column schema"]')?.textContent).toContain("revenue");
  });
  it("suggests questions based on the uploaded schema without an extra AI call", () => {
    render();
    const starter = Array.from(host.querySelectorAll("button")).find(b => b.textContent?.includes("which region has the highest revenue"));
    expect(starter).toBeDefined();
    expect(mocks.ask).not.toHaveBeenCalled();
    click(starter ?? null);
    expect(mocks.ask).toHaveBeenCalledWith("which region has the highest revenue");
  });
  it("offers a latest-response shortcut when reading older turns", () => {
    mocks.turns.push({ id: 1, question: "First question", stage: "done" }, { id: 2, question: "Second question", stage: "done" });
    render();
    const panel = host.querySelector<HTMLElement>(".workspace-scroll")!;
    Object.defineProperties(panel, { scrollHeight: { value: 1400 }, clientHeight: { value: 400 } });
    panel.scrollTop = 200;
    act(() => panel.dispatchEvent(new Event("scroll", { bubbles: true })));
    const button = host.querySelector(".workspace-latest-button");
    expect(button).not.toBeNull();
    click(button);
    expect(panel.scrollTop).toBe(1400);
    expect(host.querySelector(".workspace-latest-button")).toBeNull();
  });
  it("switches between data preview and analysis without unmounting the composer", () => {
    render();
    const input = host.querySelector(".workspace-composer textarea");
    click(host.querySelectorAll(".workspace-tab")[1]);
    expect(host.querySelector("table")?.textContent).toContain("North");
    expect((host.querySelector(".workspace-composer") as HTMLElement).hidden).toBe(true);
    click(host.querySelectorAll(".workspace-tab")[0]);
    expect(host.querySelector(".workspace-composer textarea")).toBe(input);
    expect((host.querySelector(".workspace-composer") as HTMLElement).hidden).toBe(false);
  });
  it("collapses and restores the dataset sidebar", () => {
    render();
    const toggle = host.querySelector('[aria-label="Toggle workspace sidebar"]');
    click(toggle);
    expect(host.querySelector(".workspace-sidebar")).toBeNull();
    click(toggle);
    expect(host.querySelector(".workspace-sidebar")).not.toBeNull();
  });
  it("renders conversation turns in chronological order and supports export", () => {
    mocks.turns.push({ id: 1, question: "First question", stage: "done" }, { id: 2, question: "Second question", stage: "done" });
    render();
    const anchors = host.querySelectorAll(".workspace-turn-anchor");
    expect(anchors[0].textContent).toContain("First question");
    expect(anchors[1].textContent).toContain("Second question");
    click(Array.from(host.querySelectorAll("button")).find((button) => button.textContent?.trim() === "Export") ?? null);
    expect(mocks.export).toHaveBeenCalledWith(mocks.turns, "test.csv", false);
  });
});
