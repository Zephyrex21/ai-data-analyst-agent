import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AskBar } from "./AskBar";
import { AnswerCard } from "./AnswerCard";
import { ProviderSelector } from "./ProviderSelector";
import type { ConversationTurn } from "../hooks/useAskQuestion";

const complete: ConversationTurn = {
  id: 1, stage: "done", question: "Show revenue", sql: "SELECT 1", engine: "sql", provider: "groq", requestedProvider: "groq", result: null, narrative: null, statsSummary: null, error: null, attemptsUsed: 1, displayOverride: null, summary: "Revenue is 1.",
};

describe("conversation controls", () => {
  let root: Root;
  let host: HTMLDivElement;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  });
  function type(value: string) {
    const input = host.querySelector("textarea")!;
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(input, value);
      input.dispatchEvent(new Event("input", { bubbles: true }));
    });
    return input;
  }

  it("supports multiline drafts and sends a trimmed question with Enter", () => {
    const onAsk = vi.fn();
    act(() => root.render(createElement(AskBar, { onAsk, isBusy: false })));
    const input = type("  Show revenue\nby region  ");
    act(() => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", shiftKey: true, bubbles: true })));
    expect(onAsk).not.toHaveBeenCalled();
    act(() => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(onAsk).toHaveBeenCalledWith("Show revenue\nby region");
    expect(input.value).toBe("");
  });
  it("preserves a draft while busy without submitting it", () => {
    const onAsk = vi.fn();
    act(() => root.render(createElement(AskBar, { onAsk, isBusy: true })));
    const input = type("Next question");
    expect(host.querySelector<HTMLButtonElement>('[aria-label="Send question"]')?.disabled).toBe(true);
    act(() => input.dispatchEvent(new KeyboardEvent("keydown", { key: "Enter", bubbles: true })));
    expect(onAsk).not.toHaveBeenCalled();
    expect(input.value).toBe("Next question");
  });
  it("shows real execution stage without claiming completion", () => {
    act(() => root.render(createElement(AnswerCard, { turn: { ...complete, stage: "validating", summary: null }, number: 1, disableActions: true, onRegenerate: vi.fn() })));
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Analyzing your data");
    act(() => root.render(createElement(AnswerCard, { turn: { ...complete, stage: "validating", summary: null }, number: 1, devMode: true, disableActions: true, onRegenerate: vi.fn() })));
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Checking the code");
    expect(host.querySelector(".analysis-complete")).toBeNull();
  });
  it("displays actual provider attribution and keeps generated code behind Dev Mode", () => {
    act(() => root.render(createElement(AnswerCard, { turn: complete, number: 1, disableActions: false, onRegenerate: vi.fn() })));
    expect(host.textContent).not.toContain("instead of the requested");
    expect(host.querySelector(".analysis-code")).toBeNull();
    act(() => root.render(createElement(AnswerCard, { turn: { ...complete, provider: "gemini" }, number: 1, devMode: true, disableActions: false, onRegenerate: vi.fn() })));
    expect(host.textContent).toContain("Answered by Gemini instead of the requested provider");
    expect(host.querySelector("pre")?.textContent).toBe("SELECT 1");
  });
  it("shows the answer in both modes but only mounts execution diagnostics in Dev Mode", () => {
    const turn: ConversationTurn = {...complete,result:{columns:["sum"],rows:[{sum:180}]},plan:{version:1,operation:"sum",column:"revenue",groupBy:[],filters:[],sort:"desc",limit:5000},verification:{status:"verified",detail:"Matched source rows"},trace:[{stage:"running-query",elapsed:10},{stage:"done",elapsed:20}],summary:"Total revenue is 180."};
    const props = {turn,number:1,disableActions:false,onRegenerate:vi.fn()};
    act(() => root.render(createElement(AnswerCard, props)));
    expect(host.textContent).toContain("Total revenue");
    expect(host.textContent).toContain("Key takeaway");
    expect(host.querySelector(".result-metric strong")?.textContent).toBe("180");
    for(const label of ["Execution timeline","Analytical plan","Numerically cross-checked","Compiled SQL"]) expect(host.textContent).not.toContain(label);
    act(() => root.render(createElement(AnswerCard, {...props,devMode:true})));
    for(const label of ["Execution timeline","Analytical plan","Numerically cross-checked","Compiled SQL"]) expect(host.textContent).toContain(label);
    act(() => root.render(createElement(AnswerCard, props)));
    expect(host.querySelector(".run-trace")).toBeNull();
    expect(host.querySelector(".result-metric strong")?.textContent).toBe("180");
  });
  it("copies the actual explanation without regenerating the answer", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    const previous = Object.getOwnPropertyDescriptor(navigator, "clipboard");
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    try {
      const regenerate = vi.fn();
      act(() => root.render(createElement(AnswerCard, { turn: complete, number: 1, disableActions: false, onRegenerate: regenerate })));
      await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Copy explanation"]')!.click());
      expect(writeText).toHaveBeenCalledWith("Revenue is 1.");
      expect(host.querySelector('[aria-label="Copy explanation"]')?.textContent).toContain("Copied");
      expect(regenerate).not.toHaveBeenCalled();
    } finally {
      if (previous) Object.defineProperty(navigator, "clipboard", previous);
      else Reflect.deleteProperty(navigator, "clipboard");
    }
  });
  it("offers retry on failed analysis without changing the original question", () => {
    const retry = vi.fn();
    act(() => root.render(createElement(AnswerCard, { turn: { ...complete, stage: "error", error: "Query failed", summary: null }, number: 1, disableActions: false, onRegenerate: retry })));
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Query failed");
    act(() => host.querySelector<HTMLButtonElement>('[aria-label="Retry analysis"]')!.click());
    expect(retry).toHaveBeenCalledWith(1);
  });
  it("selects a provider and closes the dropdown", () => {
    const onChange = vi.fn();
    act(() => root.render(createElement(ProviderSelector, { value: "groq", onChange })));
    const dropdown = host.querySelector("details")!;
    dropdown.open = true;
    act(() => Array.from(host.querySelectorAll("button")).find((x) => x.textContent?.includes("Gemini"))!.click());
    expect(onChange).toHaveBeenCalledWith("gemini");
    expect(dropdown.open).toBe(false);
  });
});
