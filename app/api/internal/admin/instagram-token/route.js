import {requireOperator} from "@/app/lib/operators/server";
import {isFinancialMfaVerified} from "@/app/lib/operators/financialMfa";
import {inspectToken} from "../../../../../automation/social/instagram-dm-pilot/operator-token-probe.mjs";
export const runtime="nodejs";
export const dynamic="force-dynamic";
const json=(status,body)=>Response.json(body,{status,headers:{"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow"}});
export async function GET(request){
  // Only a verified operator session with existing AAL2; no request-provided identity.
  if(request.headers.get("sec-fetch-site")==="cross-site")return json(403,{status:"forbidden"});
  try{await requireOperator();if(!await isFinancialMfaVerified())return json(403,{status:"mfa_required"});}catch{return json(403,{status:"forbidden"});}
  const result=await inspectToken(process.env);
  // Only sanitized status flags. No tokens, IDs, user data or response bodies.
  console.info("IG_OPERATOR_TOKEN_PROBE",result);
  return json(200,result);
}
