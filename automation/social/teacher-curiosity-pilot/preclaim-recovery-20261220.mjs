// Exact exception for the 2026-12-20 pre-claim dependency failure. No generic recovery,
// retry, reservation write, claim reset or upload path is introduced.
export const RECOVERY_LABEL='recover-recurring-preclaim-20261220-once';
export const RECOVERY_DATE='2026-12-20';
export const RECOVERY_DIGEST='414fb1eef3fa387d431ab840e840dbe59b13cf3bbf5cb746fd7189b853f4ca1e';
export const RECOVERY_RESERVATIONS=Object.freeze([
 ['00:00','ad1f17ce129c8f71cb77c4d74569eb6d37fce948660b3ebe6b54913c12da34b5','teacher-v2-13'],
 ['08:00','078e49769dd8631fe4bc8c69a761eae0d4a3ce1fde7d7a69a8960857215dbb41','teacher-future-20261215-relationship-date-planning'],
 ['12:00','7548f9d7b0544a44451df17219c433d02e07c0bc3c52f3b51eb1ded0fc3a5051','teacher-future-20261215-career-meeting-thoughts'],
 ['20:00','3759aa09bd5bcff0c5ffcdeec41c0b8f26aa2903e929ad9c92b89096f6a1fb1a','teacher-v2-24']
].map(Object.freeze));
export function assertRecoveryReservation(v,key){
 const row=RECOVERY_RESERVATIONS.find(([,k])=>k===key);
 if(!row||v?.digest!==RECOVERY_DIGEST||v?.claim!==null||
  v.entry?.jobKey!==key||v.entry?.candidateId!==row[2]||
  v.objectKey!==`teacher-recurring/${RECOVERY_DATE}/${key}.mp4`)
  throw Error('RECOVERY_RESERVATION_NOT_EXACT_AND_UNCLAIMED');
 return v;
}
// Fixed historic attempt evidence (read-only). A successful installer is not a render.
export function assertRecoveryRunEvidence(failed,verified){
 const old=failed?.jobs, install=verified?.jobs;
 const j=Array.isArray(old)&&old.find(x=>x.name==='first-reserved-render');
 const k=Array.isArray(install)&&install.find(x=>x.name==='verify-face-install-only');
 const stage=(job,name,result)=>Array.isArray(job?.steps)&&job.steps.filter(s=>s.name===name).length===1&&job.steps.find(s=>s.name===name).conclusion===result;
 if(!j||j.status!=='completed'||j.conclusion!=='failure'||
 !stage(j,'Install pinned Apache-2.0 experimental avatar candidate','failure')||
 !stage(j,'Install the previously used pinned CPU Korean voice stack','skipped')||
 !['00:00','08:00','12:00','20:00'].every(s=>stage(j,`Render reserved ${s} KST (one claim, no automatic retry)`,'skipped'))||
 !k||k.status!=='completed'||k.conclusion!=='success'||
 !stage(k,'Check exact shared installer; no model weights or media','success')||
 !install.some(x=>x.name==='first-reserved-render'&&x.status==='completed'&&x.conclusion==='skipped'))
  throw Error('RECOVERY_PRECLAIM_RUN_EVIDENCE_INVALID');
}

// A removed/re-added recovery label or uncertain history cannot start a second job.
export function assertFirstRecoveryRun(list,current){
 const runs=list?.workflow_runs;
 if(!Number.isSafeInteger(current)||!Array.isArray(runs)||list.total_count!==runs.length)
  throw Error('RECOVERY_RUN_LIST_INCOMPLETE');
 const matches=runs.filter(x=>x.display_title===`Recurring private render — ${RECOVERY_LABEL}`);
 if(matches.length!==1||matches[0].id!==current||matches[0].run_attempt!==1)
  throw Error('RECOVERY_NOT_FIRST_RUN');
}
