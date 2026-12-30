// One selected, explicitly authorized, visible employer application only.
// No background tabs, network calls, CAPTCHA bypass, guessing answers, or automatic retries.
export async function autoApplyAction(mode,payload={}){
 const url=location.href,host=location.hostname.toLowerCase(),origin=location.origin;
 const isPractice=location.pathname==='/practice-apply'&&document.documentElement?.dataset?.jobpilotPractice==='true';
 const exactATS=['jobs.lever.co','jobs.eu.lever.co','jobs.ashbyhq.com','boards.greenhouse.io','job-boards.greenhouse.io','job-boards.eu.greenhouse.io'];
 const blocked=['linkedin.com','naukri.com','indeed.com','foundit.in','monster.com','glassdoor.com','facebook.com','myworkdayjobs.com','myworkdaysite.com'];
 const denied=blocked.some(s=>host===s||host.endsWith('.'+s));
 const validCustom=payload.approvedHost===host&&(mode==='verify'&&payload.origin===origin||/career|job|position|vacanc|apply|recruit|employment|opportunit/i.test(location.pathname+' '+location.search));
 const privatePath=/\/(?:login|signin|sign-in|account|dashboard|profile|candidatehome|candidate-home|auth|inbox|messages|settings)(?:\/|$)/i.test(location.pathname);
 const secretQuery=[...new URL(url).searchParams.keys()].some(k=>/token|session|auth|password|email|code|secret|signature|key/i.test(k));
 const secure=location.protocol==='https:'||(isPractice&&['localhost','127.0.0.1'].includes(host));
 if(!secure||denied||privatePath||secretQuery||(!isPractice&&!exactATS.includes(host)&&!validCustom))return {status:'blocked',error:'Open an eligible public employer application on HTTPS. Job portals, multi-step Workday, private accounts and unapproved custom domains are excluded.'};
 if(!isPractice&&payload.permitted!==true)return {status:'blocked',error:'Confirm that this employer permits automated assistance before proceeding.'};
 const shown=e=>!!e&&!e.hidden&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none'&&!e.closest('[hidden],[aria-hidden=true]');
 const visible=e=>shown(e)&&!e.disabled;
 const clean=x=>String(x??'').replace(/\s+/g,' ').trim();
 const normalize=x=>clean(x).replace(/([a-z])([A-Z])/g,'$1 $2').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
 const challenge=()=>[...document.querySelectorAll('iframe[src*="recaptcha"],iframe[src*="hcaptcha"],iframe[src*="turnstile"],.g-recaptcha,.h-captcha,.cf-turnstile,[data-sitekey]')].some(shown)||[...document.querySelectorAll('h1,h2,[role=alert]')].filter(visible).some(e=>/verify (?:you are|that you are) human|prove you are human|security challenge|solve (?:the )?captcha|robot verification|automated access (?:is )?(?:blocked|prohibited)/i.test(clean(e.innerText||e.textContent)));

 const confirmation=()=>{
  if(challenge())return '';
  const heads=[...document.querySelectorAll('h1,h2,h3,[role=status],[role=alert],.application-success,.confirmation-message')].filter(visible).map(e=>clean(e.innerText||e.textContent)).filter(Boolean);
  const success=heads.find(s=>/^(?:thank(?:s| you) for (?:your application|applying)|application (?:successfully )?(?:submitted|received|complete|sent)|your application (?:has been |was )?(?:submitted|received|sent)|we(?:'ve| have) received your application|practice application submitted)(?:[.!\s]|$)/i.test(s));
  return success?success.slice(0,200):'';
 };
 const title=clean(document.querySelector('h1')?.innerText||document.title||'Employer application').slice(0,200);
 if(mode==='verify'){
  if(payload.origin!==origin)return {status:'unknown',error:'The page is not on the recorded employer origin. Check the actual receipt manually.'};
  const confirmed=confirmation();return {status:confirmed?'confirmed':'unknown',title,url,evidence:confirmed||'No explicit application success message is visible. Never assume submission succeeded.'};
 }
 if(payload.expectedUrl&&url!==payload.expectedUrl)return {status:'blocked',error:'The application page changed. Inspect it again.'};
 if(challenge())return {status:'blocked',error:'CAPTCHA or anti-bot protection is present. Use the normal employer application flow; JobPilot will not bypass it.'};
 if(confirmation())return {status:'confirmed',url,title,evidence:confirmation()};
 const forms=[...document.querySelectorAll('form')].filter(visible).filter(f=>[...f.elements].some(e=>e.type==='email'||/email/i.test(e.name||'')||/email/i.test(e.getAttribute('autocomplete')||'')));
 if(forms.length!==1)return {status:'blocked',error:'No unique visible single-step application form found. Open the actual application form, not the job description. Use manual autofill for unsupported forms.'};
 const form=forms[0];
 const submits=[...form.elements].filter(e=>shown(e)&&((e.tagName==='BUTTON'&&e.type==='submit')||e.type==='submit')).filter(e=>/^(?:submit(?: (?:my |your )?application)?|apply(?: now| for this job)?|send application|complete application)$/i.test(clean(e.innerText||e.value||e.textContent)));
 if(submits.length!==1)return {status:'blocked',error:'No unique final Submit application button. Multi-step/custom forms require manual review.'};
 const submitter=submits[0];
 const destination=new URL(submitter.getAttribute('formaction')||form.getAttribute('action')||url,url);
 const method=(submitter.getAttribute('formmethod')||form.getAttribute('method')||'get').toLowerCase();
 if(destination.origin!==origin||method!=='post'||form.noValidate||submitter.formNoValidate)return {status:'blocked',error:'The form does not have a same-origin POST with normal browser validation. Manual application required.'};
 const labels=e=>{
  const associated=[...(Array.from(e.labels||[]).map(x=>x.innerText||x.textContent)),e.getAttribute('aria-label'),...(e.getAttribute('aria-labelledby')||'').split(/\s+/).filter(Boolean).map(id=>document.getElementById(id)?.innerText),e.getAttribute('placeholder')].filter(Boolean)[0];
  // Lever custom questions often have no associated HTML label. Read only the
  // visible question container, never a hidden value or private account data.
  const container=e.closest('.application-question.custom-question'),question=clean(container?.innerText?.split('\n')[0]||'');
  let label=question&&(e.type==='radio'||e.type==='checkbox')?question+' — '+(associated||e.value||'Option'):associated||question||e.name||e.id||e.type||'Field';
  return clean(label).slice(0,240);
 };
 const keyFor=(label,e)=>{
  const l=normalize(label),id=normalize(e.name||e.id||''),aut=normalize(e.getAttribute('autocomplete')||''),v=l+' '+id;
  if(/\b(?:password|passcode|otp|captcha|security code|national id|aadhaar|passport|social security|date of birth|birthday|gender|race|ethnicity|religion|caste|disability|veteran|criminal|citizenship|sponsorship|work authorization|authorised|authorized|consent|agree|signature|attest|salary history|bank|credit card|reference|referral)\b/i.test(v)||/country code|dial code|confirm|re enter|verify|previous|former|emergency|supervisor/i.test(v))return '';
  const m=r=>r.test(l)||r.test(id.replace(/^(?:application|candidate|applicant|personal information|user|field) /,''));
  if(aut==='given name'||m(/^(?:legal )?(?:first|given) name$/))return 'firstName';
  if(aut==='family name'||m(/^(?:legal )?(?:last|family|sur) name$|^surname$/))return 'lastName';
  if(aut==='name'||m(/^(?:full|legal|candidate|applicant) name$|^name$/))return 'name';
  if(e.type==='email'||aut==='email'||m(/^(?:personal |contact |your )?(?:email|e mail)(?: address)?$/))return 'email';
  if(e.type==='tel'||aut==='tel'||m(/^(?:your |mobile |contact |personal )?(?:phone|telephone|mobile)(?: number)?$/))return 'phone';
  if(m(/^linkedin(?: profile| url| link| profile url)?$/))return 'linkedin';
  if(m(/^github(?: profile| url| link| profile url)?$/))return 'github';
  if(m(/^(?:personal )?(?:portfolio|website)(?: url| link)?$/))return 'portfolio';
  if(m(/^(?:current |present )(?:job )?(?:title|position|role)$/))return 'currentTitle';
  if(m(/^(?:current |present) (?:company|employer|organization)$/))return 'currentEmployer';
  if(m(/^(?:current |home |your )?(?:city|location|city and country)$/))return 'currentLocation';
  if(m(/^(?:total |professional |overall |relevant )?(?:years of (?:professional |work )?experience|experience in years|total experience)$/))return 'experience';
  if(m(/^(?:expected|desired|target) (?:salary|ctc|compensation)(?: expectation)?$/))return 'target';
  if(m(/^(?:current )?notice period$/))return 'notice';
  if(m(/^(?:professional |career )?summary$/))return 'summary';
  return '';
 };
 const nodes=[...form.elements].filter(e=>visible(e)&&['INPUT','TEXTAREA','SELECT'].includes(e.tagName)&&!['button','submit','reset','image','hidden'].includes(e.type)).slice(0,200);
 if(nodes.some(e=>e.type==='password'||/\b(?:password|passcode|otp|security code|payment card|bank account)\b/i.test(normalize(labels(e)))))return {status:'blocked',error:'Sensitive credentials or payment controls were found. Do not auto-submit this page.'};
 if(nodes.length>=200)return {status:'blocked',error:'Complex form requires manual review.'};
 // Adaptive mode is limited to blank, visible, editable text fields. The page
 // itself rechecks eligibility when executing a reviewed action; no model can
 // authorize a control or infer a sensitive answer.
 const adaptableFor=(label,e,type)=>{
  const context=normalize(label+' '+e.name+' '+e.id+' '+(e.getAttribute('autocomplete')||''));
  return ['text','email','tel','url','number','textarea','select-one'].includes(type)&&!e.readOnly&&label.length>1&&
   !/\b(?:password|passcode|pin|otp|captcha|security|secret|token|national|aadhaar|passport|ssn|social security|birth|birthday|age|gender|sex|race|ethnicity|religion|caste|disability|veteran|criminal|citizenship|visa|sponsorship|immigration|right to work|eligible to work|work authorization|authorisation|authorization|authorised|authorized|consent|agree|agreement|signature|attest|certify|declaration|salary history|current salary|current ctc|bank|credit card|reference|referral|home address|street address|postal address|mailing address|residential address|postal|zip|emergency|medical|health|marital|dependents|tax|insurance|clearance|background check|previous|former|supervisor|confirm|verify|re enter|country code|dial code)\b/.test(context);
 };
 const recordFor=(e,i)=>{
  const label=labels(e),type=e.tagName==='TEXTAREA'?'textarea':e.type||'text';
  const required=!!(e.required||e.getAttribute('aria-required')==='true'||/[*✱]$/.test(label)||type==='file'&&/\b(?:resume|résumé|cv|curriculum vitae)\b/i.test(label+' '+e.name));
  const radioGroup=type==='radio'?[...form.elements].filter(n=>n.type==='radio'&&n.name===e.name):[];
  const existing=type==='file'?[...(e.files||[])].map(f=>f.name+' ('+f.size+' bytes)').join(', '):type==='checkbox'||type==='radio'?e.checked?String(e.value||'Checked'):'':String(e.value||'');
  const blank=type==='radio'?radioGroup.length?!radioGroup.some(x=>x.checked):!e.checked:type==='checkbox'?!e.checked:type==='file'?!(e.files?.length):!clean(existing);
  const resume=type==='file'&&/\b(?:resume|résumé|cv|curriculum vitae)\b/i.test(label+' '+e.name);
  const adaptable=adaptableFor(label,e,type);
  const key=adaptable&&['text','email','tel','url','number','textarea'].includes(type)?keyFor(label,e):'';
  const options=type==='select-one'?[...(e.options||[])].filter(o=>!o.disabled&&!o.hidden&&!o.parentElement?.disabled&&o.value).slice(0,100).map(o=>({value:String(o.value).slice(0,3000),label:clean(o.textContent).slice(0,240)})):[];
  const fingerprint=JSON.stringify([i,e.name,e.id,label,type,required,e.getAttribute('accept')||'',e.maxLength||'',existing,blank,key,adaptable,options]);
  return {i,label,type,required,existing,blank,resume,key,adaptable,options,fingerprint,maxLength:e.maxLength>0?e.maxLength:null,accept:e.getAttribute('accept')||''};
 };
 const records=nodes.map(recordFor);
 const visibleEmail=records.some(r=>r.type==='email'||r.key==='email'||/email/i.test(r.label));
 const visibleName=records.some(r=>['name','firstName','lastName'].includes(r.key)||/name/i.test(r.label));
 if(!visibleName||!visibleEmail)return {status:'blocked',error:'The visible form does not resemble a candidate application.'};
 const hiddenRequired=[...form.elements].filter(e=>e.required&&!e.disabled&&!shown(e)&&e.type!=='hidden');if(hiddenRequired.length)return {status:'blocked',error:'Required controls are not visible. Complete the form manually.'};
 const customRequired=[...form.querySelectorAll('[aria-required=true]')].filter(e=>visible(e)&&!nodes.includes(e)&&!e.querySelector('input,textarea,select'));
 if(customRequired.length)return {status:'blocked',error:'Custom required widgets must be completed manually; automatic submission is disabled for this form.'};
 const signature=JSON.stringify([url,title,destination.href,method,clean(submitter.innerText||submitter.value||submitter.textContent),records.map(r=>r.fingerprint)]);
 if(mode==='inspect')return {status:'ready',url,origin,title,host,signature,records,isPractice,submitLabel:clean(submitter.innerText||submitter.value||submitter.textContent)};
 if(mode!=='submit'||payload.confirmed!==true||payload.signature!==signature)return {status:'blocked',error:'Form or existing answers changed since review. Inspect again before auto-apply.'};
 const choices=Array.isArray(payload.choices)?payload.choices:[],files=payload.resume?[payload.resume]:[];
 const proposed=new Map();
 for(const c of choices){
  const r=records.find(x=>x.i===c.i&&x.fingerprint===c.fingerprint);
  if(!r||!r.blank||!(r.key||r.adaptable)||!['text','email','tel','url','number','textarea','select-one'].includes(r.type)||proposed.has(r.i))return {status:'blocked',error:'A reviewed field changed, is unsupported, or is duplicated.'};
  const value=String(c.value??'').trim();if(!value||value.length>3000||r.maxLength&&value.length>r.maxLength||r.type==='number'&&!/^\d+(?:\.\d+)?$/.test(value)||r.type==='select-one'&&!r.options.some(o=>o.value===value))return {status:'blocked',error:'Invalid reviewed value for '+r.label};
  proposed.set(r.i,value);
 }
 const resumeFields=records.filter(r=>r.resume&&r.blank);
 const resume=files[0];
 let resumeTarget=null;
 if(resume){
  if(resumeFields.length!==1)return {status:'blocked',error:'A unique blank visible résumé upload is required for automatic attachment.'};
  if(typeof resume.name!=='string'||!/^.{1,180}\.(?:pdf|docx)$/i.test(resume.name)||typeof resume.base64!=='string'||resume.base64.length>7_000_000||!['application/pdf','application/vnd.openxmlformats-officedocument.wordprocessingml.document'].includes(resume.type))return {status:'blocked',error:'Use a PDF or DOCX résumé up to 5 MB.'};
  const r=resumeFields[0],accept=r.accept.toLowerCase(),ext=resume.name.toLowerCase().endsWith('.pdf')?'.pdf':'.docx';
  if(accept&&!accept.split(',').map(x=>x.trim()).some(x=>x===ext||x===resume.type||x==='application/*'||x==='*/*'))return {status:'blocked',error:'The employer does not accept the selected résumé file type.'};
  if(ext==='.pdf'&&resume.type!=='application/pdf'||ext==='.docx'&&resume.type!=='application/vnd.openxmlformats-officedocument.wordprocessingml.document')return {status:'blocked',error:'Résumé filename and declared file type do not match.'};
  resumeTarget=r.i;
 }
 const missing=records.filter(r=>r.required&&r.blank&&!proposed.has(r.i)&&r.i!==resumeTarget);
 if(missing.length)return {status:'blocked',error:'Unanswered required fields: '+missing.map(x=>x.label).join(', ')+'. Answer them on the employer page and inspect again.'};
 // The exact approved text fields and selected file are the only values populated.
 try{
 for(const [i,value] of proposed){
  const e=nodes[i];const setter=Object.getOwnPropertyDescriptor(e.tagName==='TEXTAREA'?HTMLTextAreaElement.prototype:e.tagName==='SELECT'?HTMLSelectElement.prototype:HTMLInputElement.prototype,'value')?.set;
  if(!setter)return {status:'blocked',error:'A field uses unsupported input controls.'};
  setter.call(e,value);e.dispatchEvent(new Event('input',{bubbles:true}));e.dispatchEvent(new Event('change',{bubbles:true}));
  if(e.value!==value)return {status:'blocked',error:'An employer field rejected the entered value; review the page.'};
 }
 if(resume){
  const bytes=Uint8Array.from(atob(resume.base64),c=>c.charCodeAt(0));if(!bytes.length||bytes.length>5*1024*1024)return {status:'blocked',error:'Résumé size is invalid.'};
  const dt=new DataTransfer();dt.items.add(new File([bytes],resume.name,{type:resume.type}));nodes[resumeTarget].files=dt.files;nodes[resumeTarget].dispatchEvent(new Event('input',{bubbles:true}));nodes[resumeTarget].dispatchEvent(new Event('change',{bubbles:true}));
  if(nodes[resumeTarget].files?.length!==1||nodes[resumeTarget].files[0].size!==bytes.length)return {status:'blocked',error:'Résumé upload was not accepted; attach it manually.'};
 }
 // Re-read current form after input handlers (some frameworks add required questions).
 await new Promise(r=>setTimeout(r,250));
 const resumeBusy=()=>[...form.querySelectorAll('[role=status],[aria-live],.upload-progress,.resume-upload-progress')].filter(shown).some(e=>/uploading|analyzing resume|processing resume|parsing resume/i.test(clean(e.innerText||e.textContent)));
 if(resume){for(let i=0;i<8&&resumeBusy()&&!challenge();i++)await new Promise(r=>setTimeout(r,400));if(resumeBusy())return {status:'blocked',error:'The employer is still processing the résumé. Wait and re-inspect; no submission triggered.'};}
 if(location.href!==url||challenge()||!form.isConnected||!visible(submitter)||submitter.disabled)return {status:'blocked',error:'The page changed, the submit button is unavailable, or an anti-bot check appeared. No submission was triggered.'};
 const afterNodes=[...form.elements].filter(e=>visible(e)&&['INPUT','TEXTAREA','SELECT'].includes(e.tagName)&&!['button','submit','reset','image','hidden'].includes(e.type));
 if(afterNodes.length!==nodes.length||afterNodes.some((e,i)=>e!==nodes[i]))return {status:'blocked',error:'Application fields changed after filling. Review and inspect again; no submission triggered.'};
 for(let i=0;i<nodes.length;i++){
  const before=records[i],after=recordFor(nodes[i],i);
  if(before.label!==after.label||before.type!==after.type||before.required!==after.required||before.key!==after.key||before.adaptable!==after.adaptable||JSON.stringify(before.options)!==JSON.stringify(after.options))return {status:'blocked',error:'Question meaning or available choices changed after filling. Re-inspect before submitting.'};
  if(proposed.has(i)){if(after.existing!==proposed.get(i))return {status:'blocked',error:'An entered value changed unexpectedly. No submission triggered.'};}
  else if(i===resumeTarget){if(after.blank)return {status:'blocked',error:'Résumé did not remain attached. No submission triggered.'};}
  else if(before.existing!==after.existing||before.blank!==after.blank)return {status:'blocked',error:'An application answer changed after uploading/filling. Review again; no submission triggered.'};
 }
 if(!form.checkValidity())return {status:'blocked',error:'The employer form reports invalid or missing information. Review highlighted fields; no submission triggered.'};
 // Check the destination again, including submit-button overrides.
 if(new URL(submitter.getAttribute('formaction')||form.getAttribute('action')||location.href,location.href).href!==destination.href||(submitter.getAttribute('formmethod')||form.getAttribute('method')||'get').toLowerCase()!=='post'||form.noValidate||submitter.formNoValidate)return {status:'blocked',error:'The destination changed. No submission triggered.'};
 }catch(e){return {status:'blocked',error:'Could not fill the application safely. Review the employer form; no submission triggered.'}}
 // Never retry this action. The browser's normal native validation/submission is used.
 try{submitter.click()}catch{return {status:'unknown',error:'Submit action could not be verified. Check the employer page before trying again.'}}
 return {status:'initiated',title,url,origin,evidence:'Employer submit button activated exactly once. Await an explicit employer confirmation.'};
}
