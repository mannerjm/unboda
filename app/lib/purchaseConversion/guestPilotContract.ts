import type { ConversionBirthDraft } from "./birthDraft";
import type { ProfileInput } from "../profiles/types";
export type GuestSaveAction=(input:{productId:string;draft:ConversionBirthDraft;confirmedSolarDate?:string;consent:boolean})=>Promise<{ok:true;loginHref:string}|{ok:false}>;
export type GuestResumeResult={ok:true;birth:Pick<ProfileInput,"label"|"birthDate"|"birthTime"|"birthTimeKnown"|"calendarType"|"isLeapMonth">;decision:"choose-existing"|"new-profile-review"|"blocked";matches:{id:string;label:string}[]}|{ok:false};
export type GuestResumeAction=(productId:string)=>Promise<GuestResumeResult>;

export type GuestLinkAction=(input:{productId:string;profileId:string|null})=>Promise<{ok:true;href:string}|{ok:false}>;
