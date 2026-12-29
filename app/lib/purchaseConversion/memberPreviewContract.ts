import { isProfileId,type ProfileDto } from "../profiles/types";
import { isConversionPilotProduct } from "./memberPilot";
import { planMemberProfileSelection } from "./accountContinuity";
import { buildConversionChart,type ConversionChart } from "./chartPreview";
export type MemberPreviewResult={ok:true;chart:ConversionChart}|{ok:false;reason:"UNAVAILABLE"|"PROFILE_CHANGED"|"INVALID_PROFILE"};
export type MemberPreviewRequest={productId:string;profileId:string;updatedAt:string};
export type MemberPreviewAction=(input:MemberPreviewRequest)=>Promise<MemberPreviewResult>;
/** The caller must authenticate and authorize the test account before loading its owned profiles. */
export async function confirmOwnedMemberPreview(input:unknown,loadOwned: (id:string)=>Promise<ProfileDto|null>,now:Date=new Date(),allowProduct:(id:string)=>boolean=isConversionPilotProduct):Promise<MemberPreviewResult>{
 if(!input||typeof input!=="object")return {ok:false,reason:"UNAVAILABLE"};
 const {productId,profileId,updatedAt}=input as Partial<MemberPreviewRequest>;
 if(typeof productId!=="string"||!allowProduct(productId)||!isProfileId(profileId)||typeof updatedAt!=="string"||!updatedAt||updatedAt.length>100)return {ok:false,reason:"UNAVAILABLE"};
 const profile=await loadOwned(profileId);
 if(!profile||profile.id!==profileId)return {ok:false,reason:"UNAVAILABLE"};
 if(profile.updatedAt!==updatedAt)return {ok:false,reason:"PROFILE_CHANGED"};
 if(planMemberProfileSelection([profile],profile.id,productId).kind!=="selected")return {ok:false,reason:"INVALID_PROFILE"};
 const chart=buildConversionChart(profile,productId,now);
 if(!chart)return {ok:false,reason:"INVALID_PROFILE"};
 const latest=await loadOwned(profileId);
 if(!latest||JSON.stringify(latest)!==JSON.stringify(profile))return {ok:false,reason:"PROFILE_CHANGED"};
 return {ok:true,chart};
}
