// This function is injected on demand in the isolated world of the active tab.
// It has no external dependencies, network calls, or automated submission.
export function portalAction(mode, approved=[], expectedUrl='',approvedCustomHost='',resume=null){
 const url=location.href;
 const u=new URL(url),path=u.pathname;
 const practice=path==='/practice-guided'&&document.documentElement?.dataset?.jobpilotGuidedPractice==='true';
 if((location.protocol!=='https:'&&!(practice&&['localhost','127.0.0.1'].includes(u.hostname)))||expectedUrl&&url!==expectedUrl)return {error:'Application page changed; scan again.'};
 const host=location.hostname.toLowerCase();
 const ats=['greenhouse.io','greenhouse.com','lever.co','ashbyhq.com','myworkdayjobs.com','myworkdaysite.com','workable.com','smartrecruiters.com','icims.com','jobvite.com','bamboohr.com'];
 const blocked=['linkedin.com','naukri.com','indeed.com','foundit.in','monster.com'];if(blocked.some(s=>host===s||host.endsWith('.'+s)))return {error:'Authenticated job-board automation is not supported.'};
 const oracle=host.endsWith('.oraclecloud.com')&&/\/CandidateExperience\//i.test(path);
 const workday=practice||host.endsWith('.myworkdayjobs.com')||host.endsWith('.myworkdaysite.com');
 const multi=oracle||workday;
 const shown=e=>!!e&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'&&!e.closest?.('[hidden],[aria-hidden=true]');
 const workdayFlow=workday&&!!document.querySelector?.('[data-automation-id="applyFlowPage"]');
 if(multi&&!practice&&(!/\/(?:apply|application)(?:\/|$)/i.test(path)&&!workdayFlow))return {error:'Open the actual employer application (after Apply Now). Job descriptions, account home and login are not application steps.'};
 if(multi&&/\/(?:login|sign-in|signin|candidateHome|account|auth)(?:\/|$)/i.test(path))return {error:'Complete sign-in or identity verification on the employer page yourself, then inspect the application step.'};
 if([...u.searchParams.keys()].some(k=>/token|session|password|otp|secret|signature/i.test(k)))return {error:'This is a private verification or session link. Complete that step yourself.'};
 const controls=[...document.querySelectorAll('input,textarea,select')];
 if(controls.some(e=>shown(e)&&(e.type==='password'||e.getAttribute('autocomplete')==='one-time-code'||/\b(?:otp|verification code|passcode|captcha)\b/i.test((e.name||'')+' '+(e.id||'')+' '+(e.getAttribute('aria-label')||'')))))return {error:'Sign-in or verification fields are visible. Complete them on the employer page; JobPilot never fills credentials or codes.'};
 if(document.querySelectorAll&&[...document.querySelectorAll('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],iframe[src*="turnstile"],[data-sitekey]')].some(e=>e.tagName==='IFRAME'&&shown(e)))return {error:'Complete the visible verification on the employer website first.'};
 const recognized=practice||oracle||ats.some(s=>host===s||host.endsWith('.'+s));
 if(!recognized&&(approvedCustomHost!==host||!/career|jobs?|apply|application|gh_jid/i.test(location.pathname+' '+location.search)))return {error:'For a custom employer career page, verify the domain and enable the custom-page checkbox, then inspect again.'};
 const norm=s=>String(s||'').replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const forbidden=/\b(?:password|passcode|otp|captcha|security code|social security|national id|aadhaar|passport|date of birth|birthday|gender|race|ethnicity|religion|caste|disability|veteran|criminal|citizenship|sponsorship|work authorization|authorized|consent|agree|signature|attest|salary history|bank|credit card|reference|referral)\b/;
 function classify(label,identifier,type,auto){
  let l=norm(String(label).replace(/\(s\)/gi,'')),id=norm(identifier),a=norm(auto);
  if(forbidden.test(l+' '+id)||/local (?:given|family|first|last) name|phone extension|country code|dial code|confirm|re enter|verify|previous|former|emergency|supervisor/.test(l+' '+id))return '';
  const one=(r)=>r.test(l)||(!l&&r.test(id))||r.test(id.replace(/^(?:job application|application|candidate|applicant|personal information|user|field) /,''));
  if(a==='given name'||one(/^(?:legal )?(?:first|given) names?$/)||/^name legal name first name$/.test(id))return 'firstName';
  if(a==='family name'||one(/^(?:legal )?(?:last|family|sur) names?$/)||one(/^surname$/)||/^name legal name last name$/.test(id))return 'lastName';
  if(a==='name'||one(/^(?:full|legal|candidate|applicant) name$|^name$/))return 'name';
  if(type==='email'||a==='email'||one(/^(?:personal |contact |your )?e mail(?: address)?$|^(?:personal |contact |your )?email(?: address)?$/))return 'email';
  if(type==='tel'||a==='tel'||one(/^(?:your |mobile |contact |personal )?(?:phone|telephone|mobile)(?: number)?$/))return 'phone';
  if(one(/^linkedin(?: profile| url| link| profile url)?$/))return 'linkedin';
  if(one(/^github(?: profile| url| link| profile url)?$/))return 'github';
  if(one(/^(?:personal )?(?:portfolio|website)(?: url| link)?$/))return 'portfolio';
  if(one(/^(?:current |present )(?:job )?(?:title|position|role)$/))return 'currentTitle';
  if(one(/^(?:current|present) (?:company|employer|organization)$/))return 'currentEmployer';
  if(one(/^(?:current |home |your )?(?:city|location|city and country)$/))return 'currentLocation';
  if(one(/^(?:address line 1|street address|street address line 1)$/))return 'addressLine1';
  if(one(/^(?:postal code|zip code|postcode)$/))return 'postalCode';
  if(one(/^(?:total |professional |overall |relevant )?(?:years of (?:professional |work )?experience|experience in years|total experience)$/))return 'experience';
  if(one(/^(?:expected|desired|target) (?:salary|ctc|compensation)(?: expectation)?$/))return 'target';
  if(one(/^(?:current )?notice period$/))return 'notice';
  if(one(/^(?:professional |career )?summary$/))return 'summary';
  if(one(/^(?:technical |key |core )?skills$/))return 'skills';
  return '';
 }
 const scope=workdayFlow?document.querySelector('[data-automation-id="applyFlowPage"]'):document;
 const all=[...scope.querySelectorAll('input,textarea,select')].slice(0,200);
 const records=[];
 for(let i=0;i<all.length;i++){
  const e=all[i],tag=e.tagName.toLowerCase(),type=(e.type||'').toLowerCase();
  if(e.disabled||e.readOnly||e.getAttribute('aria-disabled')==='true'||!shown(e))continue;
  if(e.getAttribute('data-uxi-widget-type')==='selectinput'||e.getAttribute('role')==='combobox'||type==='search')continue;
  const wdLabel=e.closest?.('[data-automation-id^="formField-"]')?.querySelector('label')?.textContent;
  const labelParts=[...Array.from(e.labels||[]).map(n=>n.textContent),wdLabel,e.getAttribute('aria-label'),...(e.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.textContent),e.getAttribute('placeholder')].filter(Boolean);
  const label=labelParts[0]?.replace(/\s+/g,' ').trim().slice(0,180)||'';
  const identifier=e.name||e.id||'',auto=e.getAttribute('autocomplete')||'';
  if(tag==='input'&&!['text','email','tel','url','number','search','file'].includes(type))continue;
  const fieldType=tag==='textarea'?'textarea':type;
  const key=(tag==='input'&&type==='file'||tag==='select')?'':classify(label,identifier,fieldType,auto);
  const required=!!(e.required||e.getAttribute('aria-required')==='true'||label.endsWith('*'));
  const resumeField=type==='file'&&/\b(?:resume|résumé|cv|curriculum vitae)\b/i.test(label+' '+identifier);
  const accept=e.getAttribute('accept')||'',blank=type==='file'?!(e.files?.length):!String(e.value||'').trim();
  const fingerprint=JSON.stringify([i,e.id||'',e.name||'',label,fieldType,required,key,resumeField,accept,blank]);
  records.push({i,label:label||identifier||fieldType,key,required,blank,fingerprint,type:fieldType,resume:resumeField,accept,maxLength:e.maxLength>0?e.maxLength:null});
 }
 const step=workdayFlow?(scope.querySelector('[data-automation-id="progressBarActiveStep"] label')?.textContent||scope.querySelector('h3')?.textContent||'Current application step').trim().slice(0,100):multi?'Current application step':'Application form';
 if(mode==='scan')return {url,host,step,multi,records};
 if(mode==='attach'){
  const r=records.find(x=>x.i===resume?.i&&x.fingerprint===resume?.fingerprint&&x.resume&&x.blank);
  if(!r||records.filter(x=>x.resume&&x.blank).length!==1)return {error:'No unique visible blank résumé field on this step. Use the employer’s upload control instead.'};
  if(typeof resume.name!=='string'||!/^.{1,180}\.(pdf|docx)$/i.test(resume.name)||typeof resume.base64!=='string'||resume.base64.length>7_000_000)return {error:'Choose a PDF or DOCX of 5 MB or less.'};
  const ext=resume.name.toLowerCase().endsWith('.pdf')?'.pdf':'.docx',mime=ext==='.pdf'?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  if(resume.type!==mime||r.accept&&!r.accept.toLowerCase().split(',').map(x=>x.trim()).some(x=>[ext,mime,'application/*','*/*'].includes(x)))return {error:'This employer upload does not accept the selected file type.'};
  try{const bytes=Uint8Array.from(atob(resume.base64),c=>c.charCodeAt(0));if(!bytes.length||bytes.length>5*1024*1024)throw Error('invalid size');
   const dt=new DataTransfer();dt.items.add(new File([bytes],resume.name,{type:mime}));const e=all[r.i];e.files=dt.files;e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
   return e.files?.length===1&&e.files[0].name===resume.name?{attached:true,filename:resume.name}:{error:'Employer upload did not accept the file. Upload directly on the page.'};
  }catch{return {error:'Cannot attach to this employer’s upload control. Use its Choose File button.'}}
 }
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
