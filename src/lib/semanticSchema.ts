import type { ParsedCsv, ParsedColumn } from "./csv";

/** Lexical meaning is evidence, not a declaration of business semantics. No data leaves the browser. */
const tokens=(name:string)=>name.normalize("NFKC").replace(/([a-z0-9])([A-Z])/g,"$1 $2").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean);
const normalized=(name:string)=>name.normalize("NFC").replace(/([a-z0-9])([A-Z])/g,"$1 $2").toLowerCase().trim().replace(/[\s_]+/g," ");
const synonymSets=[["revenue","turnover","sales revenue"],["quantity","qty","units sold","units"],["customer id","client id"],["region","territory"],["date","transaction date"]];
export type ColumnResolution={kind:"resolved";column:ParsedColumn;method:"exact"|"normalized"}|{kind:"clarify";term:string;candidates:string[];reason:"ambiguous"|"possible_alias"}|{kind:"unknown";term:string};
export function resolveColumn(raw:string,data:ParsedCsv):ColumnResolution{
  const term=raw.trim().replace(/^`(.*)`$/,"$1");
  const exact=data.columns.filter(c=>c.name.toLowerCase()===term.toLowerCase());
  if(exact.length===1)return {kind:"resolved",column:exact[0],method:"exact"};
  if(exact.length>1)return {kind:"clarify",term,candidates:exact.map(c=>c.name),reason:"ambiguous"};
  const norm=normalized(term);
  if(!norm)return {kind:"unknown",term};
  const equivalent=data.columns.filter(c=>normalized(c.name)===norm);
  if(equivalent.length===1)return {kind:"resolved",column:equivalent[0],method:"normalized"};
  if(equivalent.length>1)return {kind:"clarify",term,candidates:equivalent.map(c=>c.name),reason:"ambiguous"};
  // A partial match may hide units or definitions (gross/net, USD/EUR). Never auto-select it.
  const words=tokens(term);
  const aliases=synonymSets.filter(group=>group.includes(norm)).flat();
  const contained=(hay:string[],needle:string[])=>needle.length<=hay.length&&hay.some((_,i)=>needle.every((t,j)=>hay[i+j]===t));
  const candidates=data.columns.filter(c=>contained(tokens(c.name),words)||aliases.some(alias=>contained(tokens(c.name),tokens(alias))));
  return candidates.length?{kind:"clarify",term,candidates:candidates.slice(0,12).map(c=>c.name),reason:candidates.length>1?"ambiguous":"possible_alias"}:{kind:"unknown",term};
}
export function clarificationText(r:Extract<ColumnResolution,{kind:"clarify"}>){
  return `I need to confirm what “${r.term}” means in this dataset. ${r.reason==="ambiguous"?"Several columns match":"A possible match is"}: ${r.candidates.map(c=>"`"+c+"`").join(", ")}. Please repeat your question using the exact column name. I haven't run a calculation or inferred units.`;
}
