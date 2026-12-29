"use client";
import { useEffect,useRef,useState } from "react";
import { birthCalendarCells,birthCalendarDate,isSelectableBirthDate } from "@/app/lib/guestFreeAnalyses/calendarPicker";
type Props={id:string;value:string;min:string;max:string;onChange:(value:string)=>void;compact?:boolean;inlineRow?:boolean};
export default function GuestBirthDatePicker({id,value,min,max,onChange,compact=false,inlineRow=false}:Props){
  const [open,setOpen]=useState(false);
  const [year,setYear]=useState(Number((value||max).slice(0,4)));
  const [month,setMonth]=useState(Number((value||max).slice(5,7)));
  const root=useRef<HTMLDivElement>(null),trigger=useRef<HTMLButtonElement>(null),yearRef=useRef<HTMLSelectElement>(null);
  const minYear=Number(min.slice(0,4)),maxYear=Number(max.slice(0,4));
  const minMonth=year===minYear?Number(min.slice(5,7)):1;
  const maxMonth=year===maxYear?Number(max.slice(5,7)):12;
  function close(){setOpen(false);trigger.current?.focus();}
  function show(){
    if(open){close();return;}
    const [y,m]=(value||max).split("-").map(Number);
    setYear(y);setMonth(m);setOpen(true);
  }
  useEffect(()=>{
    if(!open)return;
    yearRef.current?.focus();
    function outside(event:PointerEvent){if(event.target instanceof Node&&!root.current?.contains(event.target))setOpen(false);}
    function key(event:KeyboardEvent){if(event.key==="Escape"){event.preventDefault();setOpen(false);trigger.current?.focus();}}
    document.addEventListener("pointerdown",outside);
    document.addEventListener("keydown",key);
    return ()=>{document.removeEventListener("pointerdown",outside);document.removeEventListener("keydown",key);};
  },[open]);
  function changeYear(y:number){
    setYear(y);
    setMonth(m=>Math.min(y===maxYear?Number(max.slice(5,7)):12,Math.max(y===minYear?Number(min.slice(5,7)):1,m)));
  }
  function step(delta:number){
    const next=new Date(Date.UTC(year,month-1+delta,1));
    const y=next.getUTCFullYear(),m=next.getUTCMonth()+1;
    const first=birthCalendarDate(y,m,1);
    if(first.slice(0,7)<min.slice(0,7)||first.slice(0,7)>max.slice(0,7))return;
    setYear(y);setMonth(m);
  }
  return <div ref={root} className={(inlineRow?"static":"relative")+" min-w-0 w-full"}>
    <button ref={trigger} id={id} type="button" aria-haspopup="dialog" aria-expanded={open} aria-controls={open?id+"-calendar":undefined} onClick={show} className={"flex box-border h-11 w-full min-w-0 items-center rounded-xl border border-[#d8ddea] bg-[#fbfcff] text-left text-base outline-none transition focus:border-[#7a67e8] focus:ring-4 focus:ring-[#7a67e8]/10 sm:text-sm "+(inlineRow?"gap-1 px-2":"gap-2 px-3")}>
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" className="h-4 w-4 shrink-0 text-[#8452d2]"><rect x="3" y="5" width="18" height="16" rx="3"/><path d="M7 3v4m10-4v4M3 10h18m-14 5h2m3 0h2m3 0h2"/></svg>
      <span className={value?"flex-1 truncate text-[#11162d]":"flex-1 truncate text-[#7b8299]"}>{value?value.replaceAll("-",inlineRow?".":". "):inlineRow?"날짜 선택":"생년월일 선택"}</span>
      <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" className="h-3.5 w-3.5 shrink-0 text-[#7768c7]"><path d="m4 6 4 4 4-4" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"/></svg>
    </button>
    {open?<div id={id+"-calendar"} role="dialog" aria-label="생년월일 선택" className={"absolute left-0 top-full z-30 mt-2 w-full min-w-0 rounded-2xl border border-[#e3d4f5] bg-white p-3 shadow-[0_12px_35px_rgba(93,58,150,.19)] "+(compact?"max-w-[340px]":"")}>
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className={compact?"text-sm font-bold text-[#7768c7]":"text-xs font-bold text-[#7768c7]"}>생년월일 선택</p>
        <button type="button" onClick={close} aria-label="달력 닫기" className="rounded-lg px-2 py-1 text-sm font-bold text-[#7768c7] hover:bg-[#f5f0fc]">✕</button>
      </div>
      <div className="mb-3 flex items-center gap-1">
        <button type="button" aria-label="이전 달" disabled={birthCalendarDate(year,month,1).slice(0,7)<=min.slice(0,7)} onClick={()=>step(-1)} className="h-9 w-7 shrink-0 rounded-lg text-[#7750c6] hover:bg-[#f5f0fc] disabled:opacity-25">‹</button>
        <select ref={yearRef} aria-label="출생 연도" value={year} onChange={e=>changeYear(Number(e.target.value))} className={"h-9 min-w-0 flex-1 rounded-lg border border-[#e3d4f5] bg-[#faf7ff] px-1 font-bold text-[#281744] "+(compact?"text-base":"text-xs")}>{Array.from({length:maxYear-minYear+1},(_,i)=>maxYear-i).map(y=><option key={y} value={y}>{y}년</option>)}</select>
        <select aria-label="출생 월" value={month} onChange={e=>setMonth(Number(e.target.value))} className={"h-9 min-w-0 flex-1 rounded-lg border border-[#e3d4f5] bg-[#faf7ff] px-1 font-bold text-[#281744] "+(compact?"text-base":"text-xs")}>{Array.from({length:maxMonth-minMonth+1},(_,i)=>minMonth+i).map(m=><option key={m} value={m}>{m}월</option>)}</select>
        <button type="button" aria-label="다음 달" disabled={birthCalendarDate(year,month,1).slice(0,7)>=max.slice(0,7)} onClick={()=>step(1)} className="h-9 w-7 shrink-0 rounded-lg text-[#7750c6] hover:bg-[#f5f0fc] disabled:opacity-25">›</button>
      </div>
      <div className="grid grid-cols-7 gap-0.5 text-center">
        {["일","월","화","수","목","금","토"].map((day,i)=><span key={day} className={"py-1 font-medium "+(compact?"text-sm ":"text-xs ")+(i===0?"text-rose-500":i===6?"text-indigo-500":"text-[#7b8299]")}>{day}</span>)}
        {birthCalendarCells(year,month).map((date,i)=>date?<button key={date} type="button" aria-label={date} aria-pressed={date===value} disabled={!isSelectableBirthDate(date,min,max)} onClick={()=>{onChange(date);close();}} className={(compact?"h-10 text-base ":"aspect-square text-xs ")+"min-w-0 rounded-lg font-semibold transition focus-visible:outline-2 focus-visible:outline-[#8452d2] disabled:cursor-not-allowed disabled:opacity-25 "+(date===value?"bg-[#8452d2] text-white":"text-[#281744] hover:bg-[#eee5fc]")}>{Number(date.slice(-2))}</button>:<span key={"empty-"+i}/>)}
      </div>
      <p className="mt-2 text-center text-[11px] text-[#7b8299]">연도와 월을 선택한 뒤 날짜를 눌러주세요.</p>
    </div>:null}
  </div>;
}
