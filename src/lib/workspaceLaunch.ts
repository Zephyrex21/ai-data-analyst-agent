// One-shot, in-memory SPA handoff. Files and questions never enter the URL,
// browser history or persistent storage, and Back/Forward can't resubmit.
export interface WorkspaceLaunch { file: File; question: string; sample: boolean; target?: "studio" | "advanced" | "lab" }
let pending: WorkspaceLaunch | null = null;

export function prepareLaunch(launch: WorkspaceLaunch) {
  pending = launch;
}

export function takeLaunch() {
  const launch = pending;
  pending = null;
  return launch;
}
