import { useCallback, useSyncExternalStore } from "react";

/** Shared countdown derived from the actual cooldown deadline. */
export function useCooldown(until = 0) {
  const snapshot = useCallback(() => Math.max(0, Math.ceil((until - Date.now()) / 1000)), [until]);
  const subscribe = useCallback((notify: () => void) => {
    if (until <= Date.now()) return () => {};
    const timer = window.setInterval(() => {
      notify();
      if (Date.now() >= until) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [until]);
  const remaining = useSyncExternalStore(subscribe, snapshot, () => 0);
  return { cooling: remaining > 0, remaining };
}
