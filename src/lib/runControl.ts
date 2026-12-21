// Bound the whole attempt sequence, including network requests and worker execution.
export function runControl(onStop: (message: string) => void, timeout = 90_000) {
  const controller = new AbortController();
  let finished = false;
  const timer = setTimeout(() => stop("Analysis timed out. Try a narrower question."), timeout);
  function stop(message = "Analysis stopped. You can retry when ready.") {
    if (finished) return;
    finished = true;
    clearTimeout(timer);
    controller.abort();
    onStop(message);
  }
  return {
    signal: controller.signal, stop,
    finish() { finished = true; clearTimeout(timer); },
  };
}
