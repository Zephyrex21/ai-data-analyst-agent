import type { ParsedCsv, ColumnType } from "./csv";
import type { QueryResult } from "./duckdb";

/** Versioned, deliberately small analytical IR. No executable expressions. */
export const PLAN_VERSION = 1;
const operations = ["count_rows","count","count_distinct","sum","avg","min","max"] as const;
const operators = ["eq","ne","gt","gte","lt","lte","is_null","not_null"] as const;
type Operation = typeof operations[number];
type Operator = typeof operators[number];
type Value = string | number | null;
export interface PlanFilter { column: string; op: Operator; value?: string | number }
export interface AnalysisPlan {
  version: 1;
  operation: Operation;
  column?: string;
  groupBy: string[];
  filters: PlanFilter[];
  sort: "asc" | "desc";
  limit: number;
}
export interface Verification {
  status: "verified" | "not_checked" | "mismatch";
  detail: string;
  rowsChecked?: number;
}
function record(value: unknown): value is Record<string, unknown> {
  return !!value && typeof value === "object" && !Array.isArray(value);
}
function name(value: unknown): value is string {
  return typeof value === "string" && value.length > 0 && value.length <= 200;
}
function keysOnly(obj: Record<string,unknown>, allowed: string[]) {
  return Object.keys(obj).every(key => allowed.includes(key));
}
/** Strict runtime contract at both trust boundaries; returns a normalized copy. */
export function parsePlan(input: unknown): AnalysisPlan {
  if (!record(input) || !keysOnly(input,["version","operation","column","groupBy","filters","sort","limit"]) ||
      input.version !== PLAN_VERSION || !operations.includes(input.operation as Operation) ||
      !Array.isArray(input.groupBy) || input.groupBy.length > 3 || !input.groupBy.every(name) ||
      new Set(input.groupBy).size !== input.groupBy.length ||
      !Array.isArray(input.filters) || input.filters.length > 8 ||
      (input.sort !== "asc" && input.sort !== "desc") ||
      typeof input.limit !== "number" || !Number.isInteger(input.limit) || input.limit < 1 || input.limit > 5000) {
    throw new Error("Invalid analytical plan structure.");
  }
  if (input.operation === "count_rows" ? input.column !== undefined : !name(input.column)) {
    throw new Error("Plan requires a metric column except for count_rows.");
  }
  const filters: PlanFilter[] = input.filters.map(item => {
    if (!record(item) || !keysOnly(item,["column","op","value"]) || !name(item.column) ||
        !operators.includes(item.op as Operator)) throw new Error("Invalid plan filter.");
    const op = item.op as Operator;
    if (op === "is_null" || op === "not_null") {
      if (item.value !== undefined) throw new Error("Null checks do not accept a filter value.");
      return {column:item.column,op};
    }
    if (!(typeof item.value === "string" && item.value.length <= 500 && !item.value.includes("\0")) &&
        !(typeof item.value === "number" && Number.isFinite(item.value))) throw new Error("Invalid filter value.");
    return {column:item.column,op,value:item.value as string|number};
  });
  return {version:1,operation:input.operation as Operation, ...(input.column !== undefined ? {column:input.column as string}:{}),
    groupBy:[...input.groupBy], filters, sort:input.sort, limit:input.limit};
}

function supportedType(csv: ParsedCsv, column: string): ColumnType {
  const type = csv.columns.find(c => c.name === column)?.type;
  if (!type) throw new Error("Plan references a column not present in the schema.");
  if (!["number","string","date","empty"].includes(type)) throw new Error("Plan does not support this column type; use safe SQL instead.");
  return type;
}
export function validatePlan(input: unknown, csv: ParsedCsv): AnalysisPlan {
  const p = parsePlan(input);
  if (p.column) {
    const t = supportedType(csv,p.column);
    if (["sum","avg","min","max"].includes(p.operation) && t !== "number") throw new Error("Metric requires a numeric column.");
  }
  p.groupBy.forEach(c => supportedType(csv,c));
  for (const f of p.filters) {
    const t = supportedType(csv,f.column);
    if (f.op === "is_null" || f.op === "not_null") continue;
    if (t === "number" && typeof f.value !== "number") throw new Error("Numeric filters require a number.");
    if (t !== "number" && (typeof f.value !== "string" || !["eq","ne"].includes(f.op))) throw new Error("Text/date filters support exact equality or inequality only.");
    if (t === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(String(f.value))) throw new Error("Date filters require ISO dates.");
  }
  return p;
}
const ident = (s: string) => '"' + s.replace(/"/g,'""') + '"';
const literal = (v: string | number) => typeof v === "number" ? String(v) : "'" + v.replace(/'/g,"''") + "'";
const expression = (col: string, csv: ParsedCsv) =>
  `CAST(${ident(col)} AS ${supportedType(csv,col)==="number" ? "DOUBLE" : "VARCHAR"})`;
export function metricName(plan: AnalysisPlan): string {
  let alias: string = plan.operation === "count_rows" ? "row_count" : plan.operation;
  while (plan.groupBy.some(g => g.toLowerCase() === alias)) alias += "_value";
  return alias;
}
/** Compile only known operations and quote identifiers/literals; do not concatenate model code. */
export function compilePlan(input: unknown, csv: ParsedCsv): string {
  const p = validatePlan(input,csv);
  const groups = p.groupBy.map(c=>`${expression(c,csv)} AS ${ident(c)}`);
  const metric = p.operation==="count_rows" ? "COUNT(*)" : p.operation==="count_distinct" ?
    `COUNT(DISTINCT ${expression(p.column!,csv)})` : `${p.operation.toUpperCase()}(${expression(p.column!,csv)})`;
  const opSql = {eq:"=",ne:"<>",gt:">",gte:">=",lt:"<",lte:"<="} as const;
  const where = p.filters.map(f=>{
    const col=expression(f.column,csv);
    return f.op==="is_null" ? `${col} IS NULL` : f.op==="not_null" ? `${col} IS NOT NULL` : `${col} ${opSql[f.op]} ${literal(f.value!)}`;
  });
  const alias=ident(metricName(p));
  return `SELECT ${[...groups,`${metric} AS ${alias}`].join(", ")} FROM data`+
    (where.length?` WHERE ${where.join(" AND ")}`:"")+
    (groups.length?` GROUP BY ${p.groupBy.map(c=>expression(c,csv)).join(", ")} ORDER BY ${alias} ${p.sort.toUpperCase()} NULLS LAST, ${p.groupBy.map(c=>ident(c)+" ASC NULLS LAST").join(", ")}`:"")+
    ` LIMIT ${p.limit}`;
}
function cell(raw: string | undefined, type: ColumnType): Value {
  if (raw === undefined || raw === "") return null;
  if (type === "number") {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(raw.trim())) throw new Error("Non-numeric cell in numeric column.");
    const n=Number(raw);
    if (!Number.isFinite(n) || (Number.isInteger(n) && !Number.isSafeInteger(n))) throw new Error("Numeric precision outside verification range.");
    return n;
  }
  if (type === "date" && !/^\d{4}-\d{2}-\d{2}$/.test(raw)) throw new Error("Non-ISO date in verification input.");
  return raw;
}
function matches(v: Value, f: PlanFilter): boolean {
  if(f.op==="is_null")return v===null;
  if(f.op==="not_null")return v!==null;
  if(v===null)return false;
  switch(f.op){
    case "eq":return v===f.value;
    case "ne":return v!==f.value;
    case "gt":return Number(v)>Number(f.value);
    case "gte":return Number(v)>=Number(f.value);
    case "lt":return Number(v)<Number(f.value);
    case "lte":return Number(v)<=Number(f.value);
  }
}
type Bucket = { group: Value[]; count: number; sum: number; compensation: number; min: number; max: number; distinct?: Set<Value> };
function bucket(group:Value[],distinct:boolean):Bucket {return {group,count:0,sum:0,compensation:0,min:Infinity,max:-Infinity,...(distinct?{distinct:new Set<Value>()}:{})};}
function order(a:Value,b:Value):number {
  if(a===b)return 0;if(a===null)return 1;if(b===null)return -1;
  if(typeof a==="number" && typeof b==="number")return a-b;
  // Compare Unicode codepoints (same ordering as DuckDB's UTF-8 binary collation).
  const left=Array.from(String(a)),right=Array.from(String(b));
  for(let i=0;i<Math.min(left.length,right.length);i++){const diff=left[i].codePointAt(0)!-right[i].codePointAt(0)!;if(diff)return diff;}
  return left.length-right.length;
}
/** Independent JS computation against parsed source rows, no DuckDB, SQL or LLM. */
export function evaluatePlan(input: unknown,csv:ParsedCsv): QueryResult {
  const p=validatePlan(input,csv);
  const types=new Map(csv.columns.map(c=>[c.name,c.type]));
  const read=(row:Record<string,string>,col:string)=>cell(Object.hasOwn(row,col)?row[col]:undefined,types.get(col)!);
  const buckets=new Map<string,Bucket>();
  if(!p.groupBy.length)buckets.set("[]",bucket([],p.operation==="count_distinct"));
  for(const row of csv.rows){
    if(!p.filters.every(f=>matches(read(row,f.column),f)))continue;
    const group=p.groupBy.map(c=>read(row,c)),key=JSON.stringify(group);
    let b=buckets.get(key);
    if(!b){if(buckets.size>=50000)throw new Error("Too many groups for independent verification.");b=bucket(group,p.operation==="count_distinct");buckets.set(key,b);}
    const value=p.operation==="count_rows"?1:read(row,p.column!);
    if(value===null)continue;
    b.count++;
    b.distinct?.add(value);
    if(["sum","avg","min","max"].includes(p.operation)){
      const n=Number(value);
      // Kahan compensation reduces accumulated floating point drift.
      const y=n-b.compensation,t=b.sum+y;b.compensation=(t-b.sum)-y;b.sum=t;
      b.min=Math.min(b.min,n);b.max=Math.max(b.max,n);
    }
  }
  const metric=(b:Bucket):number|null=>{
    switch(p.operation){
      case "count_rows":case "count":return b.count;
      case "count_distinct":return b.distinct!.size;
      case "sum":return b.count?b.sum:null;
      case "avg":return b.count?b.sum/b.count:null;
      case "min":return b.count?b.min:null;
      case "max":return b.count?b.max:null;
    }
  };
  const alias=metricName(p);
  const ranked=[...buckets.values()].map(b=>({group:b.group,value:metric(b)}));
  if(p.groupBy.length)ranked.sort((a,b)=>{
    const d=a.value===null||b.value===null?order(a.value,b.value):order(a.value,b.value)*(p.sort==="asc"?1:-1);
    if(d)return d;for(let i=0;i<a.group.length;i++){const cmp=order(a.group[i],b.group[i]);if(cmp)return cmp;}return 0;
  });
  return {columns:[...p.groupBy,alias],rows:ranked.slice(0,p.limit).map(r=>Object.fromEntries([...p.groupBy.map((g,i)=>[g,r.group[i]]),[alias,r.value]]))};
}
export function verifyPlanResult(input:unknown,csv:ParsedCsv,actual:QueryResult):Verification {
  let expected:QueryResult;
  try{expected=evaluatePlan(input,csv);}catch{return {status:"not_checked",detail:"Independent check unavailable for this data type, precision or group count."};}
  const equal=(a:unknown,b:unknown)=>{
    if(typeof a==="number" && (typeof b==="number" || (typeof b==="string" && b.trim()!==""))){
      const n=Number(b);return Number.isFinite(a)&&Number.isFinite(n)&&Math.abs(a-n)<=Math.max(1e-9,Math.abs(a)*1e-10);
    }
    return a===b;
  };
  // Group keys compare exactly; metric tolerance applies only to non-count numerics.
  const p=parsePlan(input);
  const matchesResult=JSON.stringify(expected.columns)===JSON.stringify(actual.columns) &&
    expected.rows.length===actual.rows.length && expected.rows.every((row,i)=>expected.columns.every((col,j)=>
      j<p.groupBy.length || p.operation.startsWith("count") ? row[col]===actual.rows[i][col] ||
        (typeof row[col]==="number" && typeof actual.rows[i][col]==="string" && String(row[col])===actual.rows[i][col]) :
        equal(row[col],actual.rows[i][col])));
  return matchesResult ? {status:"verified",detail:"DuckDB and independent JavaScript calculations agree on the interpreted plan.",rowsChecked:expected.rows.length} :
    {status:"mismatch",detail:"Independent calculation disagrees with the SQL result."};
}

/** Conservative recovery for providers that ignore the JSON-plan contract.
 * Accept only a fully consumed, simple aggregate SELECT grammar. Unknown syntax
 * stays free-form SQL; do not guess a plan or execute unvalidated fragments. */
export function recoverPlanFromSql(sql: string): AnalysisPlan | null {
  type Tok={raw:string;kind:"word"|"quoted"|"string"|"number"|"symbol"};
  const tokens:Tok[]=[];
  const re=/\s+|'(?:[^']|'')*'|"(?:[^"]|"")*"|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?|[A-Za-z_][A-Za-z0-9_]*|<>|!=|>=|<=|[(),*=<>;]/giy;
  let offset=0;
  while(offset<sql.length){
    re.lastIndex=offset;const m=re.exec(sql);if(!m)return null;offset=re.lastIndex;
    const raw=m[0];if(/^\s/.test(raw))continue;
    tokens.push({raw,kind:raw.startsWith("'")?"string":raw.startsWith('"')?"quoted":/^[A-Z_]/i.test(raw)?"word":/^[+\-.\d]/.test(raw)?"number":"symbol"});
  }
  let i=0;
  const word=(w:string)=>tokens[i]?.kind==="word"&&tokens[i].raw.toUpperCase()===w;
  const sym=(s:string)=>tokens[i]?.kind==="symbol"&&tokens[i].raw===s;
  const accept=(s:string)=>{if(word(s)||sym(s)){i++;return true;}return false;};
  const require=(s:string)=>{if(!accept(s))throw Error("Unsupported syntax");};
  const col=()=>{const t=tokens[i++];if(!t||!["word","quoted"].includes(t.kind))throw Error("Expected column");return t.kind==="quoted"?t.raw.slice(1,-1).replace(/""/g,'"'):t.raw;};
  const agg=():{operation:Operation;column?:string}=>{
    const token=tokens[i++];const func=token?.raw.toLowerCase();
    if(token?.kind!=="word"||!["count","sum","avg","min","max"].includes(func))throw Error("Unsupported aggregate");
    require("(");let operation=func as Operation;let column:string|undefined;
    if(func==="count"&&accept("*"))operation="count_rows";
    else {if(func==="count"&&accept("DISTINCT"))operation="count_distinct";column=col();}
    require(")");return {operation,...(column?{column}:{})};
  };
  try{
    require("SELECT");
    const groups:string[]=[];let metric:ReturnType<typeof agg>|undefined;let alias:string|undefined;let metricPosition=0;
    const isAggregate=()=>tokens[i]?.kind==="word"&&["COUNT","SUM","AVG","MIN","MAX"].includes(tokens[i].raw.toUpperCase())&&tokens[i+1]?.raw==="(";
    do{
      if(isAggregate()){
        if(metric) return null;
        metricPosition=groups.length+1;metric=agg();
        if(accept("AS"))alias=col();
        else if(tokens[i]&&(tokens[i].kind==="quoted"||tokens[i].kind==="word"&&!word("FROM")))alias=col();
      }else groups.push(col());
    }while(accept(","));
    if(!metric)return null;
    require("FROM");if(col().toLowerCase()!=="data")return null;
    const filters:PlanFilter[]=[];
    if(accept("WHERE")){
      do{
        const column=col();
        if(accept("IS")){
          const not=accept("NOT");require("NULL");filters.push({column,op:not?"not_null":"is_null"});
        }else{
          const ops:Record<string,Operator>={"=":"eq","<>":"ne","!=":"ne",">":"gt",">=":"gte","<":"lt","<=":"lte"};
          const op=ops[tokens[i++]?.raw];const t=tokens[i++];
          if(!op||!t||!["number","string"].includes(t.kind))return null;
          filters.push({column,op,value:t.kind==="number"?Number(t.raw):t.raw.slice(1,-1).replace(/''/g,"'")});
        }
      }while(accept("AND"));
    }
    if(accept("GROUP")){
      require("BY");const groupBy=[col()];while(accept(","))groupBy.push(col());
      if(JSON.stringify(groupBy)!==JSON.stringify(groups))return null;
    }else if(groups.length)return null;
    let sort:"asc"|"desc"="desc",ordered=false;
    if(accept("ORDER")){
      require("BY");
      if(isAggregate()){if(JSON.stringify(agg())!==JSON.stringify(metric))return null;}
      else if(tokens[i]?.kind==="number"){if(Number(tokens[i++].raw)!==metricPosition)return null;}
      else if(!alias||col()!==alias)return null;
      sort=accept("DESC")?"desc":(accept("ASC"),"asc");ordered=true;
      if(accept("NULLS"))require("LAST");
      // Accept only the canonical group tie-breakers, if present.
      let j=0;while(accept(",")){if(col()!==groups[j++])return null;accept("ASC");if(accept("NULLS"))require("LAST");}
    }
    let limit=5000;
    if(accept("LIMIT")){
      if(tokens[i]?.kind!=="number")return null;
      limit=Number(tokens[i++].raw);if(groups.length&&!ordered)return null;
    }
    accept(";");if(i!==tokens.length)return null;
    return parsePlan({version:1,...metric,groupBy:groups,filters,sort,limit});
  }catch{return null;}
}
