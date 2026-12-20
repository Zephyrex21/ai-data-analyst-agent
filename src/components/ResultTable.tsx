import { useMemo, useState } from "react";
import type { QueryResult } from "../lib/duckdb";
import { formatDisplayValue } from "../lib/formatValue";
import { downloadResultAsCsv } from "../lib/downloadCsv";
import { WorkspaceIcon } from "./WorkspaceIcon";
import { chartNumber } from "../lib/chartSelection";

const PAGE_SIZE = 25;

export function ResultTable({ result, questionForFilename }: { result: QueryResult; questionForFilename: string }) {
  const [page, setPage] = useState(0);
  const [sort, setSort] = useState<{ column: string; direction: "asc" | "desc" } | null>(null);
  const [exportFailed, setExportFailed] = useState(false);
  const numericColumns = useMemo(() => new Set(result.columns.filter(col =>
    result.rows.some(row => chartNumber(row[col]) !== null) &&
    result.rows.every(row => row[col] == null || chartNumber(row[col]) !== null)
  )), [result]);
  const sortedRows = useMemo(() => {
    if (!sort) return result.rows;
    const { column, direction } = sort;
    return [...result.rows].sort((a, b) => {
      const x = a[column], y = b[column];
      if (x == null) return y == null ? 0 : 1;
      if (y == null) return -1;
      const diff = numericColumns.has(column) ? chartNumber(x)! - chartNumber(y)! : String(x).localeCompare(String(y), "en", { numeric: true });
      return direction === "asc" ? diff : -diff;
    });
  }, [result, sort, numericColumns]);
  const pages = Math.max(1, Math.ceil(sortedRows.length / PAGE_SIZE));
  const current = Math.min(page, pages - 1);
  const start = current * PAGE_SIZE;
  const visible = sortedRows.slice(start, start + PAGE_SIZE);
  function changeSort(column: string) {
    setSort(prev => ({ column, direction: prev?.column === column && prev.direction === "asc" ? "desc" : "asc" }));
    setPage(0);
  }
  function download() {
    try { downloadResultAsCsv({ ...result, rows: sortedRows }, questionForFilename); setExportFailed(false); }
    catch { setExportFailed(true); }
  }
  return (
    <div className="result-table">
      <div className="result-table-toolbar">
        <span>{result.rows.length.toLocaleString("en-US")} rows · {result.columns.length} columns</span>
        <button type="button" className="analysis-action" onClick={download}><WorkspaceIcon name="download" width={14} height={14}/> CSV</button>
      </div>
      {exportFailed && <p role="status" className="result-export-status">CSV download failed. Please try again.</p>}
      <div className="result-table-scroll" tabIndex={0} role="region" aria-label="Query result table">
        <table className="result-grid">
          <thead><tr><th scope="col" className="result-row-index">#</th>{result.columns.map(col => (
            <th key={col} scope="col" aria-sort={sort?.column === col ? (sort.direction === "asc" ? "ascending" : "descending") : "none"} className={numericColumns.has(col) ? "result-number" : ""}>
              <button type="button" onClick={() => changeSort(col)} title={`Sort by ${col}`}>{col}<span aria-hidden="true" className="result-sort">{sort?.column === col ? sort.direction === "asc" ? "↑" : "↓" : "↕"}</span></button>
            </th>
          ))}</tr></thead>
          <tbody>{visible.map((row, i) => <tr key={start + i}>
            <td className="result-row-index">{start + i + 1}</td>
            {result.columns.map(col => <td key={col} className={numericColumns.has(col) ? "result-number" : ""} title={row[col] == null ? "Missing value" : String(row[col])}>{row[col] == null ? <span className="result-null">—</span> : formatDisplayValue(row[col])}</td>)}
          </tr>)}</tbody>
        </table>
        {!visible.length && <p className="result-empty">No rows returned.</p>}
      </div>
      <div className="result-table-toolbar result-pagination">
        <span>{visible.length ? start + 1 : 0}–{start + visible.length} of {sortedRows.length.toLocaleString("en-US")}</span>
        <div className="flex items-center gap-2"><button type="button" className="analysis-action" aria-label="Previous page" disabled={current === 0} onClick={() => setPage(current - 1)}><WorkspaceIcon name="chevron" className="rotate-180" width={14} height={14}/></button><span>{current + 1} / {pages}</span><button type="button" className="analysis-action" aria-label="Next page" disabled={current + 1 >= pages} onClick={() => setPage(current + 1)}><WorkspaceIcon name="chevron" width={14} height={14}/></button></div>
      </div>
    </div>
  );
}
