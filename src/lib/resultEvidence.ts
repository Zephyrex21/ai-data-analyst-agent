import type { ParsedCsv } from "./csv";
import type { ConversationTurn } from "../hooks/useAskQuestion";
import { fingerprint } from "./advancedAnalysis";
const hashes=new WeakMap<ParsedCsv,Promise<string>>();
export function datasetHash(data:ParsedCsv){
  let hash=hashes.get(data);
  if(!hash){hash=fingerprint(data);hashes.set(data,hash);void hash.catch(()=>hashes.delete(data));}
  return hash;
}
export async function buildResultEvidence(data:ParsedCsv,turn:ConversationTurn){
  if(turn.stage!=="done" || !turn.result)throw Error("Only completed calculation results can be exported.");
  return {version:1,dataset:{name:data.fileName,parsedRows:data.rows.length,columns:data.columns,sha256:await datasetHash(data)},turnId:turn.id,question:turn.question,
    reuse:turn.reuse??null,sourceTurnId:turn.sourceTurnId??null,memory:turn.memory??null,
    engine:turn.engine,provider:turn.planSource==="local"?null:turn.provider,planSource:turn.planSource??null,plan:turn.plan??null,code:turn.sql,verification:turn.verification??{status:"not_checked"},attempts:turn.attemptsUsed,
    result:{columns:turn.result.columns,returnedRows:turn.result.rows.length,truncated:!!turn.result.truncated,preview:turn.result.rows.slice(0,20)},
    steps:turn.workflow?.evidence.map(step=>({id:step.id,question:step.question,dependencies:step.dependencies,sql:step.sql,verification:step.verification,returnedRows:step.result.rows.length,preview:step.result.rows.slice(0,20)}))??[],
    trace:turn.trace??[],note:"Fingerprint identifies ordered parsed records, not the original file bytes. Result previews are limited to 20 returned rows; verification does not establish interpretation correctness."};
}
export function evidenceJson(evidence:Awaited<ReturnType<typeof buildResultEvidence>>){return JSON.stringify(evidence,(_,value)=>typeof value==="bigint"?value.toString():value,2);}
