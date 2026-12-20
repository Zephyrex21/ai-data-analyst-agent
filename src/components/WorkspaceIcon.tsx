import type { SVGProps } from "react";

const paths = {
  clip: "m20 11-8.6 8.6a5.5 5.5 0 0 1-7.8-7.8l9.1-9.1a3.7 3.7 0 0 1 5.3 5.2l-9.2 9.2a1.8 1.8 0 0 1-2.6-2.6l8.5-8.5",
  logo: "M4 19V5m0 14h16M8 15l4-5 4 2 4-7",
  panel: "M4 4h16v16H4zM9 4v16",
  home: "M3 11l9-8 9 8M5 10v10h14V10M10 20v-6h4v6",
  file: "M5 3h9l5 5v13H5zM14 3v5h5M8 12h8M8 16h8",
  bar: "M4 4v16h16M8 16v-5M13 16V6M18 16V9",
  line: "M4 4v16h16M7 14l5-5 4 3 4-7",
  pie: "M12 3a9 9 0 1 0 9 9h-9zM15 3v6h6a9 9 0 0 0-6-6z",
  table: "M3 5h18v14H3zM3 10h18M9 10v9M15 10v9",
  chat: "M20 11a7 7 0 0 1-7 7H8l-5 3 2-6a7 7 0 0 1 6-11h2a7 7 0 0 1 7 7z",
  history: "M3 12a9 9 0 1 1 3 7M3 5v7h7M12 7v5l3 2",
  plus: "M12 5v14M5 12h14",
  download: "M12 3v12m-5-5 5 5 5-5M4 17v4h16v-4",
  close: "M6 6l12 12M18 6 6 18",
  arrow: "M5 12h14m-6-6 6 6-6 6",
  check: "m5 12 4 4L19 6",
  spark: "M12 2l2.5 7.5L22 12l-7.5 2.5L12 22l-2.5-7.5L2 12l7.5-2.5z",
  chevron: "m9 5 7 7-7 7",
  send: "M12 19V5m-6 6 6-6 6 6",
  code: "m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16",
  copy: "M8 8h12v13H8zM16 8V3H4v13h4",
  refresh: "M20 11a8 8 0 1 0-3 7m3-13v6h-6",
  cpu: "M7 7h10v10H7zM9 3v4m6-4v4M9 17v4m6-4v4M3 9h4m-4 6h4m10-6h4m-4 6h4",
  warning: "M12 3 2 20h20L12 3zm0 6v5m0 3v.1",
  pause: "M9 5v14M15 5v14",
  play: "M8 5l12 7-12 7z",
  shield: "M12 3l8 4v5c0 4-4 7-8 9-4-2-8-5-8-9V7l8-4zm-3 9 2 2 4-4",
  layers: "m12 3 10 5-10 5L2 8l10-5zm-10 9 10 5 10-5M2 16l10 5 10-5",
  search: "M10 4a6 6 0 1 0 0 12 6 6 0 0 0 0-12zm5 11 5 5",
} as const;

export type WorkspaceIconName = keyof typeof paths;

export function WorkspaceIcon({ name, ...props }: SVGProps<SVGSVGElement> & { name: WorkspaceIconName }) {
  return <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}><path d={paths[name]}/></svg>;
}
