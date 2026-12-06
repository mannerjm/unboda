/** Legacy consumers understand exact/unknown/unconfirmed time only. A future
 * range row must never be silently converted into one of these states.
 * Null/absent candidate columns are normal on untouched legacy rows. */
export function hasUnsupportedBirthPrecision(value:unknown):boolean{
 if(!value||typeof value!=="object")return false;
 return Object.entries(value).some(([key,field])=>field!=null&&(
  key==="birth_time_precision"||key==="birthTimePrecision"||
  key==="birthRange"||key==="birthRangeId"||
  key.startsWith("birth_range_")||key.startsWith("birthRange")
 ));
}
export function assertLegacyBirthPrecision(value:unknown):void{
 if(hasUnsupportedBirthPrecision(value))throw new Error("RANGE_BIRTH_INPUT_NOT_SUPPORTED_BY_LEGACY_ENGINE");
}
