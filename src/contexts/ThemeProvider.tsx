import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";

import { ThemeContext, type Theme, type Origin } from "./ThemeContext";

const STORAGE_KEY = "ai-data-analyst-agent:theme";
function getInitialTheme(): Theme {
  try { return localStorage.getItem(STORAGE_KEY) === "dark" ? "dark" : "light"; }
  catch { return "light"; }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setTheme] = useState<Theme>(getInitialTheme);
  const transitionActive = useRef(false);

  useLayoutEffect(() => {
    document.documentElement.dataset.theme = theme;
    try { localStorage.setItem(STORAGE_KEY, theme); } catch { /* storage may be blocked */ }
  }, [theme]);

  function toggleTheme(origin?: Origin) {
    const next = theme === "light" ? "dark" : "light";
    if (transitionActive.current) return;
    if (!origin || typeof document.startViewTransition !== "function" ||
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setTheme(next);
      return;
    }
    const root = document.documentElement;
    const radius = Math.hypot(Math.max(origin.x, window.innerWidth-origin.x), Math.max(origin.y, window.innerHeight-origin.y));
    root.style.setProperty("--theme-reveal-x", `${origin.x}px`);
    root.style.setProperty("--theme-reveal-y", `${origin.y}px`);
    root.style.setProperty("--theme-reveal-radius", `${radius}px`);
    root.dataset.themeTransition = "true";
    transitionActive.current = true;
    const cleanup = () => {
      delete root.dataset.themeTransition;
      root.style.removeProperty("--theme-reveal-x");
      root.style.removeProperty("--theme-reveal-y");
      root.style.removeProperty("--theme-reveal-radius");
      transitionActive.current = false;
    };
    try {
      const transition = document.startViewTransition(() => flushSync(() => setTheme(next)));
      void transition.ready.catch(() => {});
      void transition.finished.then(cleanup, cleanup);
    } catch {
      cleanup();
      setTheme(next);
    }
  }

  return <ThemeContext.Provider value={{ theme, toggleTheme }}>{children}</ThemeContext.Provider>;
}
