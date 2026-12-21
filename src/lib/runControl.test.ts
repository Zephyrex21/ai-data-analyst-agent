import { afterEach, expect, it, vi } from "vitest";
import { runControl } from "./runControl";
afterEach(() => { vi.useRealTimers(); });
it("stops a pending analysis exactly once", () => {
  vi.useFakeTimers();
  const notify = vi.fn();
  const run = runControl(notify, 50);
  run.stop(); run.stop(); vi.advanceTimersByTime(60);
  expect(run.signal.aborted).toBe(true);
  expect(notify).toHaveBeenCalledTimes(1);
});
it("times out pending work without cancelling completed work", () => {
  vi.useFakeTimers();
  const notify = vi.fn();
  const pending = runControl(notify, 50);
  const done = runControl(notify, 50);
  done.finish(); vi.advanceTimersByTime(50);
  expect(pending.signal.aborted).toBe(true);
  expect(done.signal.aborted).toBe(false);
  expect(notify).toHaveBeenCalledWith(expect.stringContaining("timed out"));
});
