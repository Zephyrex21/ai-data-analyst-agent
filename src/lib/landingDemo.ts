// Precomputed from public/sample-sales-data.csv, verified by landingDemo.test.ts.
// This keeps the hero instant, offline-friendly, and independent of AI quota.
export const DEMO_ROWS = 1440;
export const DEMO_TOTAL = 1176456.37;
export const DEMO_REGIONS = [
  { label: "North", value: 361540.22 }, { label: "West", value: 295753.02 },
  { label: "South", value: 284399.02 }, { label: "East", value: 234764.11 },
];
export const DEMO_PRODUCTS = [
  { label: "Widget C", value: 527752.65 }, { label: "Widget A", value: 320491.27 },
  { label: "Widget B", value: 200549.30 }, { label: "Widget D", value: 127663.15 },
];
export const DEMO_WEEKS = [
  { label: "2025-09-29", value: 61558.86 }, { label: "2025-10-06", value: 99290.96 },
  { label: "2025-10-13", value: 89461.52 }, { label: "2025-10-20", value: 84749.21 },
  { label: "2025-10-27", value: 91427.98 }, { label: "2025-11-03", value: 89899.78 },
  { label: "2025-11-10", value: 84792.37 }, { label: "2025-11-17", value: 96248.97 },
  { label: "2025-11-24", value: 92698.74 }, { label: "2025-12-01", value: 97337.27 },
  { label: "2025-12-08", value: 95474.76 }, { label: "2025-12-15", value: 89911.29 },
  { label: "2025-12-22", value: 89877.30 }, { label: "2025-12-29", value: 13727.36 },
];
export const DEMO_VIEWS = [
  { id: "region", title: "By region", question: "Which region leads in revenue?", metric: DEMO_REGIONS[0].value, caption: "North · highest revenue", rows: DEMO_REGIONS },
  { id: "trend", title: "Over time", question: "How is revenue changing over time?", metric: DEMO_TOTAL, caption: "Total revenue · Oct–Dec 2025", rows: DEMO_WEEKS },
  { id: "product", title: "By product", question: "Which product generates the most revenue?", metric: DEMO_PRODUCTS[0].value, caption: "Widget C · highest revenue", rows: DEMO_PRODUCTS },
] as const;
