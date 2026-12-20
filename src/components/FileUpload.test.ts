import { act, createElement } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { FileUpload } from "./FileUpload";

describe("dataset upload controls", () => {
  let root: Root, host: HTMLDivElement;
  beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); host = document.createElement("div"); document.body.append(host); root = createRoot(host); });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
  it("uses a native button and selection input without nested click recursion", () => {
    const selected = vi.fn();
    act(() => root.render(createElement(FileUpload, { onFileSelected: selected, onSampleSelected: vi.fn(), isLoading: false })));
    const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
    const file = new File(["x\n1"], "test.csv");
    Object.defineProperty(input, "files", { value: [file] });
    act(() => input.dispatchEvent(new Event("change", { bubbles: true })));
    expect(selected).toHaveBeenCalledWith(file);
    expect(host.querySelector("button.upload-zone-button")?.contains(input)).toBe(false);
  });
  it("disables both dataset actions during processing", () => {
    act(() => root.render(createElement(FileUpload, { onFileSelected: vi.fn(), onSampleSelected: vi.fn(), isLoading: true })));
    expect(Array.from(host.querySelectorAll("button")).every(b => b.disabled)).toBe(true);
    expect(host.querySelector('[role="status"]')?.textContent).toContain("Preparing file");
  });
});
