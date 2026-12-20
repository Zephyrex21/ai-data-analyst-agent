import { slugifyForFilename } from "./downloadCsv";

// Standard SVG → canvas → PNG rasterization. Recharts renders a real,
// fully-sized <svg> (via ResponsiveContainer, which measures its container
// and sets explicit width/height on mount) — this reads that live element
// directly rather than trying to reconstruct the chart, so whatever's
// actually on screen is exactly what gets exported.
//
// NOTE: this is the one piece of Phase 29 that's genuinely hard to verify
// without a real browser — canvas/Image/SVG-serialization behavior can have
// subtle cross-browser quirks this sandbox can't exercise. Flagged in
// PHASE_20_QA_CHECKLIST.md for a real pass.

const EXPORT_SCALE = 2; // renders at 2x the on-screen size for a crisper download

export class ChartExportError extends Error {}

function getSvgDimensions(svg: SVGSVGElement): { width: number; height: number } {
  const rect = svg.getBoundingClientRect();
  const width = rect.width || svg.viewBox.baseVal.width || 600;
  const height = rect.height || svg.viewBox.baseVal.height || 320;
  return { width, height };
}

export async function downloadSvgAsPng(svg: SVGSVGElement, questionForFilename: string, options?: { background?: string; foreground?: string; title?: string; legend?: { label: string; color: string }[] }): Promise<void> {
  const { width, height } = getSvgDimensions(svg);

  const clone = svg.cloneNode(true) as SVGSVGElement;
  clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  clone.setAttribute("width", String(width));
  clone.setAttribute("height", String(height));

  const svgText = new XMLSerializer().serializeToString(clone);
  const svgDataUrl = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svgText)}`;

  const image = await loadImage(svgDataUrl);

  const canvas = document.createElement("canvas");
  const titleHeight = options?.title ? 48 : 0;
  const legend = options?.legend ?? [];
  const legendHeight = legend.length * 24 + (legend.length ? 12 : 0);
  canvas.width = Math.max(width, 320) * EXPORT_SCALE;
  canvas.height = (height + titleHeight + legendHeight) * EXPORT_SCALE;
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new ChartExportError("Couldn't get a 2D canvas context.");

  ctx.fillStyle = options?.background || "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.scale(EXPORT_SCALE, EXPORT_SCALE);
  ctx.fillStyle = options?.foreground || "#161925";
  if (options?.title) {
    ctx.font = "600 16px sans-serif";
    ctx.fillText(options.title, 16, 30, canvas.width / EXPORT_SCALE - 32);
  }
  ctx.drawImage(image, 0, titleHeight, width, height);
  ctx.font = "12px sans-serif";
  legend.forEach((item, i) => {
    const y = titleHeight + height + 18 + i * 24;
    ctx.fillStyle = item.color;
    ctx.fillRect(16, y - 10, 10, 10);
    ctx.fillStyle = options?.foreground || "#161925";
    ctx.fillText(item.label, 34, y, canvas.width / EXPORT_SCALE - 50);
  });

  const pngDataUrl = canvas.toDataURL("image/png");

  const link = document.createElement("a");
  link.href = pngDataUrl;
  link.download = `${slugifyForFilename(questionForFilename)}.png`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new ChartExportError("Couldn't render the chart for export."));
    img.src = src;
  });
}
