import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AgentPrompt } from "./AgentPrompt";
import { fetchSampleDataFile } from "../lib/sampleData";
import { takeLaunch } from "../lib/workspaceLaunch";

vi.mock("../lib/sampleData", () => ({ fetchSampleDataFile: vi.fn() }));

describe("homepage analysis", () => {
  let root: Root, host: HTMLDivElement;
  const open = vi.fn();
  const sample = new File(["region,revenue\nNorth,42"], "sample.csv");
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.mocked(fetchSampleDataFile).mockResolvedValue(sample);
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
    act(() => root.render(createElement(AgentPrompt, { open })));
  });
  afterEach(() => {
    act(() => root.unmount());
    host.remove();
    takeLaunch();
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });
  function attach(file: File) {
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    Object.defineProperty(input, "files", { value: [file], configurable: true });
    act(() => { input.dispatchEvent(new Event("change", { bubbles: true })); });
  }
  const send = () => host.querySelector<HTMLButtonElement>(".start-submit")!;

  it("drafts a suggestion and hands off the question only once on submit", async () => {
    act(() => host.querySelector<HTMLButtonElement>(".prompt-examples button")!.click());
    expect(fetchSampleDataFile).not.toHaveBeenCalled();
    expect(takeLaunch()).toBeNull();
    await act(async () => send().click());
    send().click();
    expect(open).toHaveBeenCalledTimes(1);
    expect(takeLaunch()).toEqual({ question: "Compare total revenue by region.", file: sample, sample: true });
    expect(takeLaunch()).toBeNull();
  });

  it("opens an attached file with no automatic question", async () => {
    const file = new File(["a,b\n1,2"], "my-data.csv");
    attach(file);
    await act(async () => send().click());
    expect(takeLaunch()).toEqual({ file, question: "", sample: false });
    expect(fetchSampleDataFile).not.toHaveBeenCalled();
  });

  it("blocks bad attachments, then restores the sample after removal", async () => {
    attach(new File([], "empty.csv"));
    expect(host.querySelector('[role="alert"]')).toBeTruthy();
    expect(send().disabled).toBe(true);
    attach(new File(["[]"], "test.json"));
    expect(host.querySelector('[role="alert"]')).toBeNull();
    act(() => host.querySelector<HTMLButtonElement>(".source-chip button")!.click());
    await act(async () => send().click());
    expect(takeLaunch()?.sample).toBe(true);
  });

  it("keeps the draft if downloading the sample fails", async () => {
    vi.mocked(fetchSampleDataFile).mockRejectedValueOnce(new Error("offline"));
    act(() => host.querySelector<HTMLButtonElement>(".prompt-examples button")!.click());
    await act(async () => send().click());
    expect(open).not.toHaveBeenCalled();
    expect(host.querySelector("textarea")?.value).toBe("Compare total revenue by region.");
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Sample unavailable");
  });
});
