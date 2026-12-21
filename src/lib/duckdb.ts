import type { AsyncDuckDB } from "@duckdb/duckdb-wasm";
import { DataType } from "apache-arrow";
import type { Field } from "apache-arrow";

export interface QueryResult {
  columns: string[];
  rows: Record<string, unknown>[];
  truncated?: boolean;
}

export class SqlExecutionError extends Error {}

let dbSingleton: AsyncDuckDB | null = null;
let dbInitPromise: Promise<AsyncDuckDB> | null = null;
let generation = 0;

export function interruptDatabase() {
  const db = dbSingleton;
  generation++;
  dbSingleton = null;
  dbInitPromise = null;
  if (db) void db.terminate().catch(() => {});
}

/**
 * Lazily initializes a single shared AsyncDuckDB instance for the whole app.
 * Both @duckdb/duckdb-wasm and apache-arrow are dynamically imported here
 * (not at module top-level) so their JS glue code isn't part of the initial
 * page bundle — it's only fetched once someone actually uploads a CSV,
 * keeping the cold-load bundle smaller for everyone who's just looking
 * around. Uses the jsDelivr-hosted bundles so we don't need any special
 * Vite/worker bundling config, and duckdb-wasm auto-selects a bundle that
 * works without cross-origin-isolation headers (falls back to the MVP bundle).
 */
async function getDb(): Promise<AsyncDuckDB> {
  if (dbSingleton) return dbSingleton;
  if (dbInitPromise) return dbInitPromise;

  const version = generation;
  dbInitPromise = (async () => {
    const duckdb = await import("@duckdb/duckdb-wasm");
    const bundles = duckdb.getJsDelivrBundles();
    const bundle = await duckdb.selectBundle(bundles);

    const workerUrl = URL.createObjectURL(
      new Blob([`importScripts("${bundle.mainWorker}");`], {
        type: "text/javascript",
      })
    );

    const worker = new Worker(workerUrl);
    const logger = new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING);
    const db = new duckdb.AsyncDuckDB(logger, worker);
    try { await db.instantiate(bundle.mainModule, bundle.pthreadWorker); }
    catch (error) { worker.terminate(); throw error; }
    finally { URL.revokeObjectURL(workerUrl); }

    if (version !== generation) { await db.terminate(); throw new SqlExecutionError("Database initialization cancelled."); }
    dbSingleton = db;
    return db;
  })().catch(error => { if (version === generation) dbInitPromise = null; throw error; });

  return dbInitPromise;
}

/**
 * Registers a CSV file's contents as a queryable table (dropping/replacing
 * any existing table of the same name so re-uploads work cleanly).
 */
export async function loadCsvAsTable(file: File, tableName: string): Promise<void> {
  // A new dataset receives a fresh database and a fresh external-access policy.
  interruptDatabase();
  const version=generation;
  const db = await getDb();
  const text = await file.text();
  if(version!==generation) throw new SqlExecutionError("Dataset load cancelled.");
  const virtualFileName = `${tableName}.csv`;

  await db.registerFileText(virtualFileName, text);

  const conn = await db.connect();
  try {
    await conn.query(
      `CREATE OR REPLACE TABLE ${quoteIdent(tableName)} AS
       SELECT * FROM read_csv_auto('${virtualFileName}', header=true, sample_size=-1)`
    );
    await db.dropFile(virtualFileName);
    await conn.query("SET enable_external_access = false");
  } catch (err) {
    throw new SqlExecutionError(
      `DuckDB couldn't load this CSV: ${err instanceof Error ? err.message : String(err)}`
    );
  } finally {
    await conn.close();
  }
}

export async function runQuery(sql: string): Promise<QueryResult> {
  const db = await getDb();
  const conn = await db.connect();
  try {
    const result = await conn.query(sql);
    const fields = result.schema.fields;
    const columns = fields.map((f) => f.name);
    if (result.numRows > 5000 || result.numCols > 2048) throw new SqlExecutionError("Result exceeds the row or column limit. Narrow the query.");
    const rows = result.toArray().map((row) => serializeRow(row.toJSON(), fields));
    if (JSON.stringify(rows).length > 2_000_000) throw new SqlExecutionError("Result exceeds 2 MB. Select fewer rows or columns.");
    return { columns, rows };
  } catch (err) {
    throw new SqlExecutionError(err instanceof Error ? err.message : String(err));
  } finally {
    await conn.close();
  }
}

// Arrow can return BigInt (int64), raw epoch numbers/Date objects for
// date/timestamp columns, and other non-JSON-safe types. Normalize them
// using the actual Arrow field type (not just runtime typeof) so, e.g.,
// a DATE column reliably renders as "2025-01-05" instead of a raw epoch
// number like 1736035200000.
function serializeRow(
  row: Record<string, unknown>,
  fields: Field[]
): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null);
  for (const field of fields) {
    const col = field.name;
    const value = row[col];

    if (value === null || value === undefined) {
      out[col] = value;
    } else if (DataType.isDate(field.type) || DataType.isTimestamp(field.type)) {
      const asDate = value instanceof Date ? value : new Date(Number(value));
      out[col] = DataType.isDate(field.type)
        ? asDate.toISOString().slice(0, 10)
        : asDate.toISOString().replace("T", " ").slice(0, 19);
    } else if (typeof value === "bigint") {
      out[col] = Number.isSafeInteger(Number(value)) ? Number(value) : value.toString();
    } else if (value instanceof Date) {
      out[col] = value.toISOString().slice(0, 10);
    } else {
      out[col] = value;
    }
  }
  return out;
}

// Basic identifier quoting so table/column names with odd characters don't break a query.
export function quoteIdent(ident: string): string {
  return `"${ident.replace(/"/g, '""')}"`;
}

/** Independent, short-lived relational workspace database; never shares chat state.
 * Only trusted, compiler-generated statements are passed to callback. */
export async function withRelationalDb<T>(files: {name:"data"|"source_left"|"source_right"; file:File}[], viewSql:string|null, action:(run:(sql:string)=>Promise<QueryResult>)=>Promise<T>):Promise<T> {
  const duckdb=await import("@duckdb/duckdb-wasm");
  const bundle=await duckdb.selectBundle(duckdb.getJsDelivrBundles());
  const url=URL.createObjectURL(new Blob([`importScripts("${bundle.mainWorker}");`],{type:"text/javascript"}));
  const worker=new Worker(url);
  const db=new duckdb.AsyncDuckDB(new duckdb.ConsoleLogger(duckdb.LogLevel.WARNING),worker);
  let timer:ReturnType<typeof setTimeout>|undefined;
  try{
    return await Promise.race([new Promise<never>((_,reject)=>{timer=setTimeout(()=>{worker.terminate();reject(new SqlExecutionError("Relational computation timed out."));},30000);}), (async()=>{
      await db.instantiate(bundle.mainModule,bundle.pthreadWorker);
      const conn=await db.connect();
      try{
        for(const {name,file} of files){
          const virtual=name+".csv";
          await db.registerFileText(virtual,await file.text());
          await conn.query(`CREATE TABLE ${quoteIdent(name)} AS SELECT * FROM read_csv_auto('${virtual}',header=true,all_varchar=true,sample_size=-1)`);
          await db.dropFile(virtual);
        }
        await conn.query("SET enable_external_access = false");
        if(viewSql)await conn.query("CREATE VIEW data AS "+viewSql);
        return await action(async sql=>{
          const result=await conn.query(sql),fields=result.schema.fields;
          if(result.numRows>5000||result.numCols>512)throw new SqlExecutionError("Result exceeds limits.");
          const rows=result.toArray().map(row=>serializeRow(row.toJSON(),fields));
          if(JSON.stringify(rows).length>2_000_000)throw new SqlExecutionError("Result exceeds 2 MB.");
          return {columns:fields.map(f=>f.name),rows};
        });
      }finally{await conn.close();}
    })()]);
  }finally{if(timer)clearTimeout(timer);worker.terminate();URL.revokeObjectURL(url);}
}
