"use client";
import React,{useRef} from "react";

/** Shared civil-clock entry for guest free analysis and product previews. */
export function formatBirthClock(parts:readonly string[]):string{
 if(parts.length!==2||!parts.every(part=>/^\d{1,2}$/.test(part))||Number(parts[0])>23||Number(parts[1])>59)return "";
 return parts.map(part=>part.padStart(2,"0")).join(":");
}
export function BirthClockInput({prefix,clockParts,known,onChange,appearance="product"}:{prefix:string;clockParts:readonly string[];known:boolean;onChange:(next:string[])=>void;appearance?:"product"|"free"}){
 const minuteRef=useRef<HTMLInputElement>(null);
 const invalidHour=known&&clockParts[0]!==""&&Number(clockParts[0])>23;
 const invalidMinute=known&&clockParts[1]!==""&&Number(clockParts[1])>59;
 function changeClock(index:number,value:string){
   const next=clockParts.map((part,i)=>i===index?value.replace(/[^0-9]/g,"").slice(0,2):part);
   onChange(next);
   // Move focus only after a valid two-digit hour; keep invalid hours editable.
   if(index===0&&next[0].length===2&&Number(next[0])<=23){minuteRef.current?.focus();minuteRef.current?.select();}
 }
 const free=appearance==="free";
 const surface=free?"border-[#d8ddea] bg-[#fbfcff] transition focus-within:border-[#7a67e8] focus-within:ring-4 focus-within:ring-[#7a67e8]/10":"border-[#dccdea] bg-white focus-within:border-[#8452d2] focus-within:ring-1 focus-within:ring-[#8452d2]";
 const textTone=free?"text-[#281744] placeholder:text-[#9299af]":"text-[#382052] placeholder:text-[#9c90ae] focus-visible:bg-[#f5effd]";
 return <div data-conversion-birth-clock="true" role="group" aria-label="시 · 분 직접 입력 (24시간제)" className={"flex h-11 w-full min-w-0 items-center justify-center gap-1 rounded-xl border px-2 "+surface+(!known?" opacity-60":"")}>
     <input id={prefix+"hour"} aria-label="태어난 시" aria-invalid={invalidHour} aria-describedby={invalidHour?prefix+"clock-error":undefined} type="text" inputMode="numeric" autoComplete="off" maxLength={2} value={clockParts[0]} disabled={!known} onChange={e=>changeClock(0,e.target.value)} className={"h-full w-8 min-w-0 rounded-md border-0 bg-transparent px-1 text-center text-base tabular-nums focus:outline-none aria-invalid:text-red-700 disabled:cursor-not-allowed "+textTone} placeholder="__"/>
     <span aria-hidden="true" className={"select-none text-base font-semibold "+(free?"text-[#69708a]":"text-[#685a7b]")}>:</span>
     <input ref={minuteRef} id={prefix+"minute"} aria-label="태어난 분" aria-invalid={invalidMinute} aria-describedby={invalidMinute?prefix+"clock-error":undefined} type="text" inputMode="numeric" autoComplete="off" maxLength={2} value={clockParts[1]} disabled={!known} onChange={e=>changeClock(1,e.target.value)} className={"h-full w-8 min-w-0 rounded-md border-0 bg-transparent px-1 text-center text-base tabular-nums focus:outline-none aria-invalid:text-red-700 disabled:cursor-not-allowed "+textTone} placeholder="__"/>
   </div>;
}
