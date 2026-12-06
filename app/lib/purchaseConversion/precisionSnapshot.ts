import {AnalysisInputSnapshotSchema,buildAnalysisInputSnapshot,type AnalysisInputSnapshot} from "../analysisInputSnapshot";
import type {ProfileDto,ProfileInput} from "../profiles/types";
import {readConversionProfileBirthProvenance,type ConversionProfileBirthProvenance} from "./profileBirthStorage";

/** Candidate immutable v2. The legacy v1 reader must reject this version.
 * The storage projection is not an approved calculation instant. */
export type ConversionPrecisionSnapshot={version:2;birthData:AnalysisInputSnapshot["birthData"];provenance:ConversionProfileBirthProvenance};
export function buildConversionPrecisionSnapshot(profile:ProfileDto,raw:unknown,now=new Date()):ConversionPrecisionSnapshot|null{
 const provenance=readConversionProfileBirthProvenance(profile,raw,now);
 return provenance?{version:2,birthData:buildAnalysisInputSnapshot(profile).birthData,provenance}:null;
}
export function parseConversionPrecisionSnapshot(raw:unknown,now=new Date()):ConversionPrecisionSnapshot|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const v=raw as Record<string,unknown>;
 if(v.version!==2||Object.keys(v).length!==3||!v.birthData||typeof v.birthData!=="object"||Array.isArray(v.birthData))return null;
 const parsed=AnalysisInputSnapshotSchema.safeParse({version:1,birthData:v.birthData});
 if(!parsed.success||Object.keys(v.birthData).length!==Object.keys(parsed.data.birthData).length)return null;
 const birthData=parsed.data.birthData;
 const profile:ProfileInput={label:"snapshot",relationshipType:"self",...birthData};
 const provenance=readConversionProfileBirthProvenance(profile,v.provenance,now);
 return provenance?{version:2,birthData,provenance}:null;
}
export function conversionPrecisionSnapshotMatches(raw:unknown,profile:ProfileDto,provenance:unknown,now=new Date()):boolean{
 const saved=parseConversionPrecisionSnapshot(raw,now),current=buildConversionPrecisionSnapshot(profile,provenance,now);
 return Boolean(saved&&current&&JSON.stringify(saved)===JSON.stringify(current));
}
