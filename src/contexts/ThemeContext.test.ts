import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { beforeEach, afterEach, describe, expect, it, vi } from "vitest";
import { ThemeProvider } from "./ThemeProvider";
import { useTheme } from "./ThemeContext";
import { ThemeToggle } from "../components/ThemeToggle";

function Probe() {
  const { theme } = useTheme();
  return createElement("div", null, createElement("span", null, theme), createElement(ThemeToggle));
}
describe("theme transition", () => {
  let root: Root, host: HTMLDivElement;
  beforeEach(() => {
    localStorage.clear();
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
    host = document.createElement("div");
    document.body.append(host);
    root = createRoot(host);
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); localStorage.clear(); });
  it("switches immediately and persists theme when reduced motion is preferred", () => {
    act(() => root.render(createElement(ThemeProvider, null, createElement(Probe))));
    expect(document.documentElement.dataset.theme).toBe("light");
    act(() => host.querySelector("button")!.click());
    expect(document.documentElement.dataset.theme).toBe("dark");
    expect(localStorage.getItem("ai-data-analyst-agent:theme")).toBe("dark");
    expect(host.querySelector("button")?.getAttribute("aria-label")).toBe("Switch to light mode");
  });
  it("restores the saved preference on mount", () => {
    localStorage.setItem("ai-data-analyst-agent:theme", "dark");
    act(() => root.render(createElement(ThemeProvider, null, createElement(Probe))));
    expect(document.documentElement.dataset.theme).toBe("dark");
  });
});
