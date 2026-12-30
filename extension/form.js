// This function is injected on demand in the isolated world of the active tab.
// It has no external dependencies, network calls, or automated submission.
export function portalAction(mode, approved=[], expectedUrl='',approvedCustomHost=''){
 const url=location.href;
 if(location.protocol!=='https:'||expectedUrl&&url!==expectedUrl)return {error:'Application page changed; scan again.'};
 const host=location.hostname.toLowerCase();
 const ats=['greenhouse.io','greenhouse.com','lever.co','ashbyhq.com','myworkdayjobs.com','myworkdaysite.com','workable.com','smartrecruiters.com','icims.com','jobvite.com','bamboohr.com'];
 const blocked=['linkedin.com','naukri.com','indeed.com','foundit.in','monster.com'];if(blocked.some(s=>host===s||host.endsWith('.'+s)))return {error:'Authenticated job-board automation is not supported.'};
 const recognized=ats.some(s=>host===s||host.endsWith('.'+s));
 if(!recognized&&(approvedCustomHost!==host||!/career|jobs?|apply|application|gh_jid/i.test(location.pathname+' '+location.search)))return {error:'For a custom employer career page, verify the domain and enable the custom-page checkbox, then inspect again.'};
 const norm=s=>String(s||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const forbidden=/\b(?:password|passcode|otp|captcha|security code|social security|national id|aadhaar|passport|date of birth|birthday|gender|race|ethnicity|religion|caste|disability|veteran|criminal|citizenship|sponsorship|work authorization|authorized|consent|agree|signature|attest|salary history|bank|credit card|reference|referral)\b/;
 function classify(label,identifier,type,auto){
  let l=norm(label),id=norm(identifier),a=norm(auto);
  if(forbidden.test(l+' '+id)||/country code|dial code|confirm|re enter|verify|previous|former|emergency|supervisor/.test(l+' '+id))return '';
  const one=(r)=>r.test(l)||(!l&&r.test(id))||r.test(id.replace(/^(?:job application|application|candidate|applicant|personal information|user|field) /,''));
  if(a==='given name'||one(/^(?:legal )?(?:first|given) name$/))return 'firstName';
  if(a==='family name'||one(/^(?:legal )?(?:last|family|sur) name$/)||one(/^surname$/))return 'lastName';
  if(a==='name'||one(/^(?:full|legal|candidate|applicant) name$|^name$/))return 'name';
  if(type==='email'||a==='email'||one(/^(?:personal |contact |your )?e mail(?: address)?$|^(?:personal |contact |your )?email(?: address)?$/))return 'email';
  if(type==='tel'||a==='tel'||one(/^(?:your |mobile |contact |personal )?(?:phone|telephone|mobile)(?: number)?$/))return 'phone';
  if(one(/^linkedin(?: profile| url| link| profile url)?$/))return 'linkedin';
  if(one(/^github(?: profile| url| link| profile url)?$/))return 'github';
  if(one(/^(?:personal )?(?:portfolio|website)(?: url| link)?$/))return 'portfolio';
  if(one(/^(?:current |present )(?:job )?(?:title|position|role)$/))return 'currentTitle';
  if(one(/^(?:current|present) (?:company|employer|organization)$/))return 'currentEmployer';
  if(one(/^(?:current |home |your )?(?:city|location|city and country)$/))return 'currentLocation';
  if(one(/^(?:total |professional |overall |relevant )?(?:years of (?:professional |work )?experience|experience in years|total experience)$/))return 'experience';
  if(one(/^(?:expected|desired|target) (?:salary|ctc|compensation)(?: expectation)?$/))return 'target';
  if(one(/^(?:current )?notice period$/))return 'notice';
  if(one(/^(?:professional |career )?summary$/))return 'summary';
  if(one(/^(?:technical |key |core )?skills$/))return 'skills';
  return '';
 }
 const all=[...document.querySelectorAll('input,textarea,select')].slice(0,200);
 const records=[];
 for(let i=0;i<all.length;i++){
  const e=all[i],tag=e.tagName.toLowerCase(),type=(e.type||'').toLowerCase();
  if(e.disabled||e.readOnly||e.hidden||e.getAttribute('aria-hidden')==='true'||e.getClientRects().length===0||getComputedStyle(e).visibility==='hidden')continue;
  const labelParts=[...Array.from(e.labels||[]).map(n=>n.textContent),e.getAttribute('aria-label'),...(e.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.textContent),e.getAttribute('placeholder')].filter(Boolean);
  const label=labelParts[0]?.replace(/\s+/g,' ').trim().slice(0,180)||'';
  const identifier=e.name||e.id||'',auto=e.getAttribute('autocomplete')||'';
  if(tag==='input'&&!['text','email','tel','url','number','search','file'].includes(type))continue;
  const fieldType=tag==='textarea'?'textarea':type;
  const key=(tag==='input'&&type==='file'||tag==='select')?'':classify(label,identifier,fieldType,auto);
  const required=e.required||e.getAttribute('aria-required')==='true';
  const fingerprint=[i,e.id||'',e.name||'',label,fieldType].join('|');
  records.push({i,label:label||identifier||fieldType,key,required,blank:!String(e.value||'').trim(),fingerprint,type:fieldType,maxLength:e.maxLength>0?e.maxLength:null});
 }
 if(mode==='scan')return {url,host,records:records.map(({i,label,key,required,blank,fingerprint,type,maxLength})=>({i,label,key,required,blank,fingerprint,type,maxLength}))};
 if(mode!=='fill')return {error:'Unknown action'};
 const results=[];
 for(const choice of approved.slice(0,80)){
  const r=records.find(x=>x.i===choice.i&&x.fingerprint===choice.fingerprint&&x.key===choice.key);
  const e=r?all[r.i]:null;const value=typeof choice.value==='string'?choice.value.trim():'';
  if(!r||!e||!r.blank||!r.key||!value||value.length>3000||(r.maxLength&&value.length>r.maxLength)||r.type==='number'&&!/^\d+(?:\.\d+)?$/.test(value)){results.push({label:r?.label||'Changed field',status:'Skipped'});continue;}
  const setter=Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:HTMLInputElement.prototype,'value')?.set;
  if(!setter){results.push({label:r.label,status:'Skipped'});continue;}
  setter.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
  results.push({label:r.label,status:e.value===value?'Filled':'Check manually'});
 }
 return {url,host,results};
}
