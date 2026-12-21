export type ProviderAttempt = {provider:string;ms:number;status:number;inputTokens:number|null;outputTokens:number|null};
export type RequestMetric = {requested:string;ms:number;status:number;category:string;attempts:ProviderAttempt[]};
export type Usage = {inputTokens:number|null;outputTokens:number|null};
export function parseUsage(input:unknown,output:unknown):Usage {
  const count=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=0?v:null;
  return {inputTokens:count(input),outputTokens:count(output)};
}
export function category(status:number,reason?:string){
  if(reason==="invalid_model_response")return "structured_output";
  if(status===0)return "network";
  if(status===429)return "rate_limit";
  if(status===504)return "timeout";
  if(status>=500)return "provider_or_server";
  if(status>=400)return "request";
  return reason??"success";
}
