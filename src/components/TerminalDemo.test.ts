import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ArchitectureVisual } from "./ArchitectureVisual";
import { Landing } from "./Landing";
import { TerminalDemo } from "./TerminalDemo";

describe("flagship homepage hero", () => {
  let root: Root, host: HTMLDivElement;
  beforeEach(() => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: false, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    vi.useFakeTimers();
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  const render = () => act(() => root.render(createElement(TerminalDemo)));
  function click(label: string) {
    const button = Array.from(host.querySelectorAll("button")).find(b => b.textContent?.trim() === label || b.getAttribute("aria-label") === label);
    expect(button).toBeDefined();
    act(() => button!.click());
  }
  it("switches from sample regional revenue to product and weekly trend views", () => {
    render();
    expect(host.textContent).toContain("361,540.22");
    expect(host.querySelector(".hero-prism .prism-card")).not.toBeNull();
    expect(host.querySelectorAll(".prism-column")).toHaveLength(4);
    expect(host.querySelector(".hero-dashboard")).toBeNull();
    click("By product");
    expect(host.textContent).toContain("527,752.65");
    expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("By product");
    click("Over time");
    expect(host.textContent).toContain("1,176,456.37");
    expect(host.querySelector(".hero-trend-svg")).not.toBeNull();
    expect(host.textContent).toContain("first and last weeks are partial");
  });
  it("manual selection stops autoplay and play/pause controls are available", () => {
    render();
    expect(host.querySelector('[aria-label="Pause automatic demo"]')).not.toBeNull();
    click("By product");
    expect(host.querySelector('[aria-label="Play automatic demo"]')).not.toBeNull();
    act(() => vi.advanceTimersByTime(21000));
    expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("By product");
    click("Play automatic demo");
    expect(host.querySelector('[aria-label="Pause automatic demo"]')).not.toBeNull();
    click("Pause automatic demo");
    expect(host.querySelector('[aria-label="Play automatic demo"]')).not.toBeNull();
  });
  it("keeps the homepage headline synchronized with the selected demo", () => {
    act(() => root.render(createElement(Landing, {onTryDemo: vi.fn()})));
    expect(host.querySelector(".hero-headline-phrase.is-active")?.textContent).toBe("See the proof.");
    click("By product");
    expect(host.querySelector(".hero-headline-phrase.is-active")?.textContent).toBe("Find answers.");
    click("Over time");
    expect(host.querySelector(".hero-headline-phrase.is-active")?.textContent).toBe("Find the signal.");
  });
  it("pauses automatic changes while keyboard focus is inside the demo", () => {
    const spy = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      render();
      const button = host.querySelector<HTMLButtonElement>('[aria-label="Pause automatic demo"]')!;
      act(() => button.focus());
      act(() => vi.advanceTimersByTime(7000));
      expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("By region");
      act(() => button.blur());
      act(() => vi.advanceTimersByTime(7000));
      expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("Over time");
    } finally { spy.mockRestore(); }
  });
  it("starts paused when reduced motion is preferred", () => {
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true, addEventListener: vi.fn(), removeEventListener: vi.fn() })));
    render();
    expect(host.querySelector('[aria-label="Play automatic demo"]')).not.toBeNull();
    expect(host.querySelector(".hero-demo-stage")?.getAttribute("data-playing")).toBe("false");
  });
  it("animates the illustrative pipeline and allows manual selection", () => {
    const spy = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      act(() => root.render(createElement(ArchitectureVisual)));
      expect(host.querySelector(".pipeline-detail")?.textContent).toContain("sales.csv");
      act(() => vi.advanceTimersByTime(3200));
      expect(host.querySelector(".pipeline-detail")?.textContent).toContain("Which region leads in revenue?");
      const selected = Array.from(host.querySelectorAll<HTMLButtonElement>(".pipeline-step")).find(b => b.textContent?.includes("Route & validate"))!;
      act(() => selected.click());
      expect(selected.getAttribute("aria-pressed")).toBe("true");
      expect(host.querySelector(".pipeline-detail")?.textContent).toContain("SELECT region");
      expect(host.querySelector('[aria-label="Play pipeline walkthrough"]')).not.toBeNull();
      act(() => vi.advanceTimersByTime(6400));
      expect(selected.getAttribute("aria-pressed")).toBe("true");
    } finally { spy.mockRestore(); }
  });
  it("rotates automatically when the demo is visible", () => {
    const spy = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    try {
      render();
      act(() => vi.advanceTimersByTime(7000));
      expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("Over time");
      act(() => vi.advanceTimersByTime(7000));
      expect(host.querySelector('[aria-pressed="true"]')?.textContent).toBe("By product");
    } finally { spy.mockRestore(); }
  });
});
