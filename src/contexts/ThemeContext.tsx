import { createContext, useContext } from "react";
export type Theme = "light" | "dark";
export type Origin = { x: number; y: number };
interface ThemeContextValue {
  theme: Theme;
  toggleTheme: (origin?: Origin) => void;
}
export const ThemeContext = createContext<ThemeContextValue | null>(null);

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used within a ThemeProvider");
  return ctx;
}
