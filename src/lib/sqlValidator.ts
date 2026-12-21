import type { ParsedCsv } from "./csv";
import { MAIN_TABLE_NAME } from "./schema.ts";

export interface ValidationResult {
  valid: boolean;
  /** The SQL that should actually be executed (may have a LIMIT appended). */
  sql: string;
  reason?: string;
}

// Row cap protects two things at once: DuckDB-WASM's in-browser memory, and
// our current unvirtualized HTML table (Phase 10 can raise this once the
// table is virtualized). Smaller explicit limits are preserved; larger limits are clamped.
const MAX_ROWS = 5000;

const FORBIDDEN_KEYWORDS = [
  "INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE", "TRUNCATE",
  "ATTACH", "DETACH", "COPY", "EXPORT", "IMPORT", "PRAGMA", "INSTALL",
  "LOAD", "CALL", "GRANT", "REVOKE", "VACUUM", "REPLACE", "MERGE", "SET",
];

// Deliberately not exhaustive. This validator's job is to catch the two
// realistic failure modes: destructive statements, and hallucinated column
// names. It is NOT a full SQL parser — anything syntactically wrong that
// isn't a hallucinated column (e.g. a malformed function call) will still
// reach DuckDB and surface as an execution error, which Phase 6's
// self-correction loop is what actually handles systematically.
const KNOWN_KEYWORDS_AND_FUNCTIONS = new Set([
  "SELECT", "FROM", "WHERE", "GROUP", "BY", "ORDER", "LIMIT", "AS", "AND",
  "OR", "NOT", "NULL", "IS", "IN", "LIKE", "ILIKE", "BETWEEN", "DESC", "ASC",
  "DISTINCT", "HAVING", "CASE", "WHEN", "THEN", "ELSE", "END", "INTERVAL",
  "WITH", "ALL", "ANY", "EXISTS", "TRUE", "FALSE", "OVER", "PARTITION",
  "UNION", "INTERSECT", "EXCEPT", "JOIN", "ON", "INNER", "LEFT", "RIGHT",
  "FULL", "OUTER", "CROSS", "USING",
  "COUNT", "SUM", "AVG", "MIN", "MAX", "ROUND", "CAST", "COALESCE", "NULLIF",
  "DATE_TRUNC", "STRFTIME", "EXTRACT", "DATE_PART", "YEAR", "MONTH", "DAY",
  "NOW", "TODAY", "CURRENT_DATE", "LOWER", "UPPER", "TRIM", "LENGTH",
  "SUBSTR", "CONCAT", "REPLACE_STR", "ABS", "FLOOR", "CEIL", "POWER", "SQRT",
  "STDDEV", "VARIANCE", "MEDIAN", "QUANTILE", "LIST", "ARRAY_AGG",
  "STRING_AGG", "REGEXP_MATCHES", "INT", "VARCHAR", "DOUBLE", "BOOLEAN",
  "DATE", "TIMESTAMP",
]);

type Token = { text:string; kind:"word"|"quoted"|"string"|"number"|"symbol"; start:number; end:number };
const EXTRA_WORDS = "ROW_NUMBER RANK DENSE_RANK NTILE LAG LEAD FIRST_VALUE LAST_VALUE CUME_DIST PERCENT_RANK ROWS RANGE UNBOUNDED PRECEDING FOLLOWING CURRENT ROW NULLS FIRST LAST OFFSET FILTER QUALIFY USING TRY_CAST BIGINT INTEGER SMALLINT TINYINT HUGEINT DECIMAL FLOAT REAL TIMESTAMPTZ DATE_DIFF DATE_ADD DATE_SUB WEEK QUARTER EPOCH EXTRACT DISTINCT ON COUNT_IF STDDEV_SAMP STDDEV_POP VAR_SAMP VAR_POP CORR COVAR_SAMP COVAR_POP QUANTILE_CONT QUANTILE_DISC APPROX_QUANTILE GREATEST LEAST REGEXP_REPLACE REPLACE SPLIT_PART POSITION SUBSTRING LEFT RIGHT LPAD RPAD TRUNC SIGN LOG LN EXP MOD ROUND EVEN FORMAT PRINTF ARRAY_LENGTH LIST_COUNT BOOL_AND BOOL_OR FIRST LAST ARG_MAX ARG_MIN MODE GROUPING ROLLUP CUBE GROUPING_SETS UNKNOWN ASC DESC CASE WHEN THEN ELSE END ANY ALL SOME".split(" ");
EXTRA_WORDS.forEach(word=>KNOWN_KEYWORDS_AND_FUNCTIONS.add(word));

/** Tokenize comments and literal boundaries before validating identifiers. */
function tokenize(sql:string):Token[] {
  const tokens:Token[]=[];
  const re=/\s+|--[^\r\n]*|\/\*[\s\S]*?\*\/|'(?:[^']|'')*'|"(?:[^"]|"")*"|(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?|[a-zA-Z_][a-zA-Z0-9_]*|[(),.;*+\-/%=<>!|:&^~?[\]]/gy;
  let pos=0;
  while(pos<sql.length) {
    re.lastIndex=pos;
    const match=re.exec(sql);
    if(!match || (sql.startsWith("/*",pos)&&!match[0].startsWith("/*"))) throw new Error("Unsupported or incomplete SQL token.");
    const text=match[0],end=re.lastIndex;
    if(text.startsWith("/*") && text.slice(2).includes("/*")) throw new Error("Nested SQL comments are unavailable.");
    if(!/^\s|^--|^\/\*/.test(text)) {
      const kind=text.startsWith("'")?"string":text.startsWith('"')?"quoted":/^[a-zA-Z_]/.test(text)?"word":/^\d|^\.\d/.test(text)?"number":"symbol";
      tokens.push({text,kind,start:pos,end});
    }
    pos=end;
  }
  return tokens;
}
function identifier(token:Token|undefined) {
  return token?.kind==="quoted" ? token.text.slice(1,-1).replace(/""/g,'"') : token?.text??"";
}

export function validateSql(rawSql: string, csv: ParsedCsv): ValidationResult {
  const trimmed=rawSql.trim();
  if(!trimmed) return fail(rawSql,"The model returned an empty query.");
  if(trimmed.length>20000) return fail(rawSql,"Query exceeds the 20,000 character limit.");
  let tokens:Token[];
  try {tokens=tokenize(trimmed);}catch(error){return fail(rawSql,(error as Error).message);}
  const word=(i:number)=>tokens[i]?.kind==="word"?tokens[i].text.toUpperCase():"";
  if(word(0)!=="SELECT") return fail(rawSql,"Only plain SELECT queries are allowed.");
  if(tokens.some(t=>t.kind==="symbol"&&t.text===";")) return fail(rawSql,"Multiple statements in one query aren't allowed.");
  const aliases=new Set<string>();
  tokens.forEach((_,i)=>{if(word(i)==="AS"&&["word","quoted"].includes(tokens[i+1]?.kind))aliases.add(identifier(tokens[i+1]).toLowerCase());});
  const columns=new Set(csv.columns.map(c=>c.name.toLowerCase()));
  let depth=0,limit:Token|undefined;
  const selects=new Set<number>(),from=new Set<number>();
  for(let i=0;i<tokens.length;i++) {
    const t=tokens[i], w=word(i), next=tokens[i+1];
    if(t.kind==="symbol"){
      if(t.text==="(")depth++;
      else if(t.text===")"){selects.delete(depth);from.delete(depth);depth--;if(depth<0)return fail(rawSql,"Unbalanced SQL parentheses.");}
      else if(t.text===","&&from.has(depth))return fail(rawSql,"Use explicit JOIN syntax instead of comma-separated tables.");
      continue;
    }
    if(w==="SELECT"){selects.add(depth);from.delete(depth);}
    if(["WHERE","GROUP","ORDER","HAVING","QUALIFY","LIMIT","OFFSET","UNION","INTERSECT","EXCEPT","WINDOW"].includes(w)&&selects.has(depth))from.delete(depth);
    if((w==="FROM"||w==="JOIN")&&selects.has(depth)){
      from.add(depth);
      if(next?.text==="("&&word(i+2)==="SELECT")continue;
      if(!next||!["word","quoted"].includes(next.kind)||identifier(next).toLowerCase()!==MAIN_TABLE_NAME.toLowerCase()||[".","("].includes(tokens[i+2]?.text)){
        return fail(rawSql,`Query references an unknown table "${identifier(next)}". Use only the uploaded data table.`);
      }
    }
    if(w==="LIMIT"&&depth===0){
      if(limit||!next||next.kind!=="number"||!/^\d+$/.test(next.text)|| (tokens[i+2]&&word(i+2)!=="OFFSET"))return fail(rawSql,"Use a literal integer LIMIT.");
      limit=next;
    }
    if(t.kind!=="word"&&t.kind!=="quoted")continue;
    const ident=identifier(t),lower=ident.toLowerCase();
    if(w&&FORBIDDEN_KEYWORDS.includes(w)&&!(w==="REPLACE"&&next?.text==="("))return fail(rawSql,`Query contains a disallowed keyword: ${w}.`);
    if(next?.text==="("){
      if(t.kind!=="word"||!KNOWN_KEYWORDS_AND_FUNCTIONS.has(w))return fail(rawSql,`Unsupported SQL function: ${ident}.`);
      continue;
    }
    if(t.kind==="word"&&KNOWN_KEYWORDS_AND_FUNCTIONS.has(w))continue;
    if(lower===MAIN_TABLE_NAME.toLowerCase()||columns.has(lower)||aliases.has(lower))continue;
    return fail(rawSql,`Query references column(s) that don't exist in this dataset: ${ident}.`);
  }
  if(depth!==0)return fail(rawSql,"Unbalanced SQL parentheses.");
  // A nested LIMIT cannot cap the outer result. Preserve a smaller literal limit.
  const sql=limit ? (Number(limit.text)>MAX_ROWS ? trimmed.slice(0,limit.start)+MAX_ROWS+trimmed.slice(limit.end) : trimmed) : trimmed+"\nLIMIT "+MAX_ROWS;
  return {valid:true,sql};
}

function fail(sql:string,reason:string):ValidationResult {
  return {valid:false,sql,reason};
}
