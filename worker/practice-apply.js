import {autoApplyAction} from './auto-apply.js';
import {localSuggestions} from './adaptive.js';
const $=id=>document.getElementById(id);
const synthetic={'name':'Example Candidate','email':'candidate@example.invalid','phone':'+1 555 010 0010','currentLocation':'Example City','currentTitle':'Software Engineer'};
// Every practice form submission is intercepted. No network request is made.
$('practiceForm').addEventListener('submit',event=>{
 event.preventDefault();
 if(!$('candidateResume').files.length)return;
 const area=$('practiceFormArea');area.replaceChildren();
 const h=document.createElement('h2');h.textContent='Practice application submitted';
 const p=document.createElement('p');p.textContent='Dummy answers and résumé attachment passed native form validation. Nothing was transmitted.';p.className='result';area.append(h,p);
});
$('practiceRun').addEventListener('click',async()=>{
 const button=$('practiceRun'),progress=$('practiceProgress'),status=$('practiceState');button.disabled=true;progress.hidden=false;progress.value=10;
 try{
  status.textContent='Inspecting practice form…';
  const plan=await autoApplyAction('inspect',{permitted:true});if(plan.status!=='ready')throw Error(plan.error||'Unable to inspect practice form.');
  progress.value=35;status.textContent='Preparing reviewed synthetic candidate data and résumé…';
  const mappings=localSuggestions(plan.records,synthetic);
  const choices=plan.records.filter(r=>r.blank&&(synthetic[r.key]||mappings[r.i]||r.type==='select-one'&&r.options.some(o=>o.value==='career_page'))).map(r=>({i:r.i,fingerprint:r.fingerprint,value:r.type==='select-one'?'career_page':synthetic[r.key||mappings[r.i]?.key]}));
  status.textContent=Object.keys(mappings).length+' unfamiliar questions mapped to verified synthetic facts; dropdown selected for practice.';
  const resume={name:'synthetic-practice-resume.pdf',type:'application/pdf',base64:btoa('%PDF-1.4 synthetic practice fixture; no personal data')};
  progress.value=60;status.textContent='Filling and submitting practice application…';
  const outcome=await autoApplyAction('submit',{expectedUrl:plan.url,signature:plan.signature,permitted:true,confirmed:true,choices,resume});
  if(outcome.status!=='initiated')throw Error(outcome.error||'Practice submission not initiated.');
  progress.value=90;const verified=await autoApplyAction('verify',{origin:location.origin,permitted:true});
  if(verified.status!=='confirmed')throw Error('No practice confirmation was visible.');
  progress.value=100;status.textContent='Confirmed: adaptive practice application completed end to end, including '+Object.keys(mappings).length+' unfamiliar question mappings and a dropdown. No external application was sent.';
 }catch(e){status.textContent='Stopped: '+e.message;progress.hidden=true;button.disabled=false}
});
