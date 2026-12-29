import {isConversionMemberPilotAccount,isConversionPilotProduct,isConversionMemberPilotEnvironment,isConversionProductionTestEnvironment,conversionPilotHref} from "./memberPilot";
import {isProfileId,type ProfileDto} from "../profiles/types";
import {buildEntryReturnPath} from "../customerEntry/returnTo";
import type {MemberPreviewRequest} from "./memberPreviewContract";
import {planMemberProfileSelection} from "./accountContinuity";
import {buildConversionChart} from "./chartPreview";
import {isConversionCatalogCheckoutReady,isPublicConversionMemberReady} from "./entryReadiness";
export type CheckoutHandoffResult={ok:true;href:string}|{ok:false;reason:"UNAVAILABLE"|"PROFILE_CHANGED"|"ACTIVE_PROFILE_REQUIRED"}|{ok:false;reason:"ALREADY_OWNED";reportHref:string};
export type CheckoutHandoffAction=(input:MemberPreviewRequest)=>Promise<CheckoutHandoffResult>;
export function isConversionCheckoutPilotEnabled(env:Record<string,string|undefined>):boolean{
 return isConversionProductionTestEnvironment(env)||(isConversionMemberPilotEnvironment(env)&&env.PURCHASE_CONVERSION_CHECKOUT_PILOT_ENABLED==="true"&&env.DIRECT_PRODUCT_ENTRY_ENABLED==="true"&&Boolean(env.DIRECT_PRODUCT_CONFIRMATION_SECRET&&env.DIRECT_PRODUCT_CONFIRMATION_SECRET.length>=32));
}
/** Read-only handoff. Checkout independently verifies every order and account requirement. */
type MemberHandoffDependencies={
 loadOwned:(id:string)=>Promise<ProfileDto|null>;
 loadActive:()=>Promise<ProfileDto|null>;
 checkSale:(profile:ProfileDto,productId:string)=>Promise<"ready"|"blocked"|{ownedEdition:string}>;
};
const blocked={ok:false,reason:"UNAVAILABLE"} as const;
export async function prepareMemberCheckoutHandoff(input:unknown,env:Record<string,string|undefined>,userId:string,deps:MemberHandoffDependencies):Promise<CheckoutHandoffResult>{
 if(!isConversionCheckoutPilotEnabled(env)||!isConversionMemberPilotAccount(env,userId))return blocked;
 return prepareVerifiedMemberHandoff(input,id=>isConversionPilotProduct(id)||isConversionCatalogCheckoutReady(env,userId,id),true,deps);
}
/** Server caller must independently authenticate, check account state and LIVE
 * checkout eligibility before using this public-member presentation handoff. */
export async function preparePublicMemberCheckoutHandoff(input:unknown,env:Record<string,string|undefined>,userId:string,deps:MemberHandoffDependencies):Promise<CheckoutHandoffResult>{
 return prepareVerifiedMemberHandoff(input,id=>isPublicConversionMemberReady(env,userId,id),false,deps);
}
async function prepareVerifiedMemberHandoff(input:unknown,allowProduct:(id:string)=>boolean,pilot:boolean,deps:MemberHandoffDependencies):Promise<CheckoutHandoffResult>{
 if(!input||typeof input!=="object")return blocked;
 const {productId,profileId,updatedAt}=input as Partial<MemberPreviewRequest>;
 if(typeof productId!=="string"||!allowProduct(productId)||!isProfileId(profileId)||typeof updatedAt!=="string"||updatedAt.length>100)return blocked;
 const profile=await deps.loadOwned(profileId);
 if(!profile||profile.id!==profileId)return blocked;
 if(profile.updatedAt!==updatedAt||planMemberProfileSelection([profile],profile.id,productId).kind!=="selected"||!buildConversionChart(profile,productId))return {ok:false,reason:"PROFILE_CHANGED"};
 if((await deps.loadActive())?.id!==profileId)return {ok:false,reason:"ACTIVE_PROFILE_REQUIRED"};
 const sale=await deps.checkSale(profile,productId);
 if(sale==="blocked")return blocked;
 const fresh=await deps.loadOwned(profileId);
 if(!fresh||JSON.stringify(fresh)!==JSON.stringify(profile))return {ok:false,reason:"PROFILE_CHANGED"};
 if((await deps.loadActive())?.id!==profileId)return {ok:false,reason:"ACTIVE_PROFILE_REQUIRED"};
 if(typeof sale==="object"){
  if(!sale.ownedEdition)return blocked;
  return {ok:false,reason:"ALREADY_OWNED",reportHref:`/paid-analysis/${encodeURIComponent(productId)}/report?profileId=${encodeURIComponent(profileId)}&edition=${encodeURIComponent(sale.ownedEdition)}`};
 }
 return {ok:true,href:buildEntryReturnPath({kind:"product",productId},profileId)+(pilot&&isConversionPilotProduct(productId)?"&source=conversion":"")};
}

/** Fixed internal return route; never accept a caller-supplied redirect URL. */
export function conversionCheckoutBackHref(source:unknown,productId:unknown,env:Record<string,string|undefined>,userId:unknown):string|null{
 return source==="conversion"&&isConversionCheckoutPilotEnabled(env)&&isConversionMemberPilotAccount(env,userId)?conversionPilotHref(productId,"preview"):null;
}
