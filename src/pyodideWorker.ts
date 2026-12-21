/// <reference lib="webworker" />
import { loadPyodide, type PyodideAPI } from "pyodide";
import policy from "./lib/pythonPolicy.py?raw";

// Must match the installed npm "pyodide" package version.
const PYODIDE_VERSION = "314.0.3";
const PYODIDE_CDN_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;

let pyodide: PyodideAPI | null = null;

async function ensurePyodide(): Promise<PyodideAPI> {
  if (pyodide) return pyodide;

  const instance = await loadPyodide({ indexURL: PYODIDE_CDN_INDEX_URL });
  // Required — if this throws, `pyodide` stays null so the NEXT call
  // retries from scratch instead of being permanently stuck.
  await instance.loadPackage(["pandas"]);

  // scipy added in Phase 25 so regression questions can use scipy.stats.linregress
  // instead of the model hand-rolling coefficients inline every time. NOTE: outlier
  // detection deliberately does NOT use scipy at all — see api/generate-query.ts's
  // system prompt for the history here: mean/std z-score (masking) and median/MAD
  // z-score (too conservative on small samples, see ENGINEERING_JOURNAL) were both
  // tried and rejected in favor of plain pandas Tukey IQR fences, so scipy staying
  // optional doesn't affect the outlier path either way.
  // Deliberately optional: if it fails to load (network hiccup, package
  // temporarily unavailable), Python still works for everything except
  // scipy-specific code — code that tries to import it anyway will hit a
  // normal Python ImportError, which the existing self-correction retry
  // loop already knows how to feed back and recover from. Better than the
  // entire Python engine becoming permanently unusable over one optional
  // package, which is what happened before this fix: a scipy failure used
  // to leave `pyodide` set but broken, with no way to retry.
  try {
    await instance.loadPackage(["scipy"]);
  } catch (err) {
    console.error("scipy failed to load — Python will still work without it:", err);
  }

  await instance.runPythonAsync(policy);
  pyodide = instance;
  return pyodide;
}

interface WorkerRequest {
  id: number;
  type: "loadCsv" | "runCode";
  payload: string;
}

interface WorkerResponse {
  id: number;
  ok: boolean;
  result?: string;
  error?: string;
}

self.onmessage = async (event: MessageEvent<WorkerRequest>) => {
  const { id, type, payload } = event.data;

  try {
    const py = await ensurePyodide();

    if (type === "loadCsv") {
      py.globals.set("_csv_text", payload);
      await py.runPythonAsync(`
import pandas as pd
import io as _io
_source_frame = pd.read_csv(_io.StringIO(_csv_text), keep_default_na=False, na_values=[""])
del _csv_text
`);
      const response: WorkerResponse = { id, ok: true };
      self.postMessage(response);
      return;
    }

    if (type === "runCode") {
      py.globals.set("_user_code",payload);
      let jsonResult: string;
      try { jsonResult = await py.runPythonAsync("run_statistical_code(_user_code, _source_frame)"); }
      finally { py.globals.delete("_user_code"); }
      const response: WorkerResponse = { id, ok: true, result: jsonResult as string };
      self.postMessage(response);
      return;
    }
  } catch (err) {
    const response: WorkerResponse = {
      id,
      ok: false,
      error: err instanceof Error ? err.message : String(err),
    };
    self.postMessage(response);
  }
};
