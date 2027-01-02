import {readResume,parseResume} from './resume-client.js';
import {profileKeys,compatible,memoryKey,localSuggestions,suggestWithAI} from './adaptive.js';
import {autoApplyAction} from './auto-apply.js';
import {applicationKey} from './application-key.js';
import {collectVisibleContacts} from './visible-contacts.js';
import {extractContacts} from './contact-parser.js';
import {portalAction} from './form.js';
const $=id=>document.getElementById(id);
const keys=['name','email','phone','experience','target','notice','currentLocation','summary','skills','linkedin','github','portfolio','currentTitle','currentEmployer','firstName','lastName','addressLine1','postalCode'];
let profile=null,scan=null,tabId=null,customHost='',pendingProfile=false;
const status=s=>$('status').textContent=s;
function sanitized(raw){
 if(!raw||typeof raw!=='object')throw Error('Invalid profile export.');
 let p={};for(const k of keys)if(typeof raw[k]==='string'&&raw[k].trim())p[k]=raw[k].trim().slice(0,3000);
 if(!p.name&&!p.email)throw Error('Profile needs a saved name or email.');
 return p;
}
const fieldLabels={name:'Full name',firstName:'Legal given name(s)',lastName:'Legal family name',email:'Email',phone:'Phone number',experience:'Total years of experience',target:'Expected compensation',notice:'Notice period',currentLocation:'Current city / location',addressLine1:'Street address (optional)',postalCode:'Postal code (optional)',currentTitle:'Current title',currentEmployer:'Current employer',skills:'Skills',summary:'Summary',linkedin:'LinkedIn URL',github:'GitHub URL',portfolio:'Portfolio URL'};
function resetScan(){scan=null;tabId=null;customHost='';$('review').replaceChildren();$('domain').textContent='';$('manual').textContent='';$('fill').disabled=true;$('guidedAttach').disabled=true;}
function showProfileEditor(data={}){
 $('names').hidden=false;$('profileFields').replaceChildren();
 for(const k of keys){const label=document.createElement('label');label.textContent=(fieldLabels[k]||k);const input=document.createElement('input');input.type='text';input.dataset.profileKey=k;input.value=data[k]||'';input.maxLength=3000;label.append(input);$('profileFields').append(label)}
}
function renderProfile(){
 $('profileState').textContent=profile?'Profile saved: '+(profile.name||profile.email):'No profile saved. Import a résumé or fill details manually.';
 $('names').hidden=true;$('scan').disabled=false;resetScan();clearAutoPlan();pendingProfile=false;
}
async function save(){await chrome.storage.local.set({jobpilotProfile:profile});renderProfile();}
$('manualProfile').onclick=()=>{showProfileEditor(profile||{});pendingProfile=true;$('profileState').textContent='Review and save your profile before filling.';resetScan();clearAutoPlan()};
$('file').addEventListener('change',async()=>{
 const f=$('file').files[0];if(!f)return;
 try{
  $('profileState').textContent='Reading file locally…';$('file').disabled=true;$('scan').disabled=true;const name=f.name.toLowerCase();let raw;
  if(name.endsWith('.json')){if(f.size>200000)throw Error('Choose a JobPilot profile JSON under 200 KB.');const data=JSON.parse(await f.text());if(data.format!=='jobpilot-autofill-v1')throw Error('This is not a JobPilot autofill profile export.');raw=data.profile}
  else{if(/\.(pdf|docx)$/i.test(f.name)&&f.size<=5*1024*1024&&f.size){autoFile=f;updateResumeState()}raw=parseResume(await readResume(f))}
  const draft={...profile,...raw};if(raw.name&&raw.name!==profile?.name&&!raw.firstName&&!raw.lastName){draft.firstName='';draft.lastName=''}showProfileEditor(draft);pendingProfile=true;resetScan();clearAutoPlan();$('profileState').textContent='Parsed locally. Confirm the legal given/family names and extracted facts, then Save reviewed profile.';
 }catch(e){showProfileEditor(profile||{});pendingProfile=true;resetScan();clearAutoPlan();$('profileState').textContent='Unable to extract profile: '+e.message+' You can enter your profile manually.'}
 finally{$('file').disabled=false;$('scan').disabled=false;$('file').value='';}
});
$('saveNames').onclick=async()=>{try{
 const raw=Object.fromEntries([...$('profileFields').querySelectorAll('input[data-profile-key]')].map(x=>[x.dataset.profileKey,x.value]));profile=sanitized(raw);await save();$('profileState').textContent='Reviewed profile saved. Open an employer application and inspect the current step.';
 }catch(e){$('profileState').textContent=e.message}};
$('clear').onclick=async()=>{await chrome.storage.local.remove(['jobpilotProfile','jobpilotMappings']);mappingMemory={};profile=null;autoFile=null;updateResumeState();renderProfile();$('profileState').textContent='Local profile and mappings deleted.'};
async function activeTab(){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!tab.url?.startsWith('https://'))throw Error('Open a supported HTTPS employer application tab first.');return tab;}
$('scan').onclick=async()=>{resetScan();status('Inspecting active application…');if(pendingProfile)return status('Save your reviewed profile first.');if(!$('guidedPermitted').checked)return status('Confirm the employer allows application assistance first.');$('scan').disabled=true;try{
 const tab=await activeTab();customHost=$('custom').checked?new URL(tab.url).hostname.toLowerCase():'';if(customHost&&!confirm('Inspect this employer domain? '+customHost))throw Error('Cancelled.');const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:portalAction,args:['scan',[],'',customHost]});if(!result||result.error)throw Error(result?.error||'No eligible application step found.');scan=result;tabId=tab.id;
 $('domain').textContent=result.host+' · '+result.step;
 const available=result.records.filter(r=>r.blank&&r.key&&profile?.[r.key]&&(!r.maxLength||profile?.[r.key].length<=r.maxLength)&&!(r.type==='number'&&!/^\d+(?:\.\d+)?$/.test(profile?.[r.key])));
 for(const r of available){const div=document.createElement('div');div.className='field';const label=document.createElement('label');const check=document.createElement('input');check.type='checkbox';check.checked=true;check.dataset.index=String(r.i);label.append(check,document.createTextNode(r.label));const input=document.createElement('input');input.type='text';input.value=profile?.[r.key];input.dataset.index=String(r.i);div.append(label,input);$('review').append(div);}
 const manual=result.records.filter(r=>r.required&&r.blank&&!available.some(a=>a.i===r.i)).length;
 $('manual').textContent=manual+' other visible required field(s) need manual review. Review custom dropdowns, radio buttons, and any additional later steps yourself.';
 $('fill').disabled=!available.length;updateResumeState();status(available.length?available.length+' fields are ready to review.':!profile?'Import and save your profile to fill fields.':'No matching blank fields. Complete any unsupported controls directly on this step.');
 }catch(e){status(e.message||'Cannot read this tab.')}finally{$('scan').disabled=false;}};
$('fill').onclick=async()=>{if(!scan||!$('guidedPermitted').checked)return;try{
 const tab=await activeTab();if(tab.id!==tabId||tab.url!==scan.url)throw Error('Page changed; inspect again.');
 const approved=[...$('review').querySelectorAll('input[type=checkbox]:checked')].map(c=>{let r=scan.records.find(x=>x.i===Number(c.dataset.index));let v=$('review').querySelector('input[type=text][data-index="'+c.dataset.index+'"]').value;return {i:r.i,key:r.key,fingerprint:r.fingerprint,value:v};});
 if(!approved.length)throw Error('Select at least one field.');$('fill').disabled=true;const [{result}]=await chrome.scripting.executeScript({target:{tabId},func:portalAction,args:['fill',approved,scan.url,customHost]});
 if(result.error)throw Error(result.error);const done=result.results.filter(r=>r.status==='Filled').length;
 resetScan();updateResumeState();status(done+' field(s) filled; '+(result.results.length-done)+' skipped. Check all answers, click Next / Save and Continue on the employer page yourself, and inspect the next step.');
 }catch(e){status(e.message);$('fill').disabled=false;}};


$('contactScan').onclick=async()=>{
 const button=$('contactScan'),results=$('contactResults'),label=$('contactState');
 button.disabled=true;button.textContent='Scanning active job…';label.textContent='Reading visible employer-published contacts only…';results.replaceChildren();
 try{
 const tab=await activeTab(),host=new URL(tab.url).hostname.toLowerCase(),custom=$('contactCustom').checked?host:'';
 if(custom&&!confirm('Read public contact information on '+host+'?'))throw Error('Cancelled.');
 const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:collectVisibleContacts,args:[custom]});
 if(!result||result.error)throw Error(result?.error||'No public posting content available.');
 const items=extractContacts(result);
 label.textContent=items.length?items.length+' published contact or social link(s). Check their purpose before contacting.':'No hiring contacts or professional links were published in the visible page. No details were guessed.';
 for(const item of items){
  const row=document.createElement('div');row.className='contact-row';
  const title=document.createElement('b');title.textContent=item.label;
  const value=document.createElement(item.type==='linkedin'||item.type==='social'||item.type==='whatsapp'?'a':'span');value.textContent=item.value;
  if(value.tagName==='A'){value.href=item.value;value.target='_blank';value.rel='noopener noreferrer'}
  const source=document.createElement('small');source.textContent='Source: '+result.host+' · '+(item.eligible?'Hiring contact stated on page':'General channel; do not assume referral access');
  const copy=document.createElement('button');copy.textContent='Copy';copy.onclick=async()=>{try{await navigator.clipboard.writeText(item.value);label.textContent='Copied '+item.type+'.'}catch{label.textContent='Select and copy the displayed value manually.'}};
  row.append(title,value,source,copy);results.append(row);
 }
 }catch(e){label.textContent=e.message||'Unable to inspect this public posting.'}finally{button.disabled=false;button.textContent='Find hiring contacts'}
};

let autoPlan=null,autoTabId=null,autoFile=null,autoBusy=false,autoAttemptKey='',mappingMemory={},aiBusy=false;
const autoStatus=s=>$('autoStatus').textContent=s;
async function eligibleTab(){
 const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!tab.url)throw Error('Open an actual public employer application.');
 const u=new URL(tab.url);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['localhost','127.0.0.1'].includes(u.hostname)&&u.pathname==='/practice-apply'))throw Error('Use an HTTPS public employer form.');return tab;
}
function clearAutoPlan(){$('smartAI').disabled=true;autoPlan=null;autoTabId=null;$('autoReviewFields').replaceChildren();$('autoApproval').checked=false;$('autoApprovalBox').hidden=true;$('autoJob').textContent='';$('autoMissing').textContent='';$('autoSubmit').disabled=true}
function selection(){
 if(!autoPlan)return {choices:[],missing:[]};
 const choices=[...$('autoReviewFields').querySelectorAll('[data-i]')].filter(x=>x.value.trim()).map(x=>{const r=autoPlan.records.find(r=>r.i===Number(x.dataset.i));return {i:r.i,fingerprint:r.fingerprint,value:x.value.trim()}});
 let missing=autoPlan.records.filter(r=>r.required&&r.blank&&!choices.some(c=>c.i===r.i)&&!(r.resume&&autoFile&&autoPlan.records.filter(x=>x.resume&&x.blank).length===1));
 return {choices,missing};
}
function refreshAuto(){
 const {missing}=selection();$('autoMissing').textContent=missing.length?'Required answers need your attention: '+missing.map(r=>r.label).join(', ')+'. Complete unsupported questions on the employer page and inspect again.':autoPlan?'All detected required fields can be satisfied. Review existing values and any optional fields first.':'';
 $('autoSubmit').disabled=autoBusy||aiBusy||!autoPlan||missing.length>0||!$('autoApproval').checked||(!$('autoPermitted').checked&&!autoPlan.isPractice);
}
function updateResumeState(){
 const label=autoFile?'Selected locally: '+autoFile.name+' · '+Math.ceil(autoFile.size/1024)+' KB (not uploaded yet)':'No attachment selected. Choose a PDF/DOCX of 5 MB or less.';
 $('autoResumeState').textContent=label;$('guidedResumeState').textContent=label+(scan&&autoFile&&scan.records.filter(x=>x.resume&&x.blank).length!==1?' · No unique blank visible résumé field on this step.':'');
 $('guidedAttach').disabled=!autoFile||!scan||!$('guidedPermitted').checked||scan.records.filter(x=>x.resume&&x.blank).length!==1;
}
function chooseAttachment(event){
 const f=event.target.files[0];autoFile=null;
 if(f){if(!/\.(pdf|docx)$/i.test(f.name)||!f.size||f.size>5*1024*1024){event.target.value='';status('Select a PDF or DOCX no larger than 5 MB.')}else autoFile=f}
 updateResumeState();$('autoApproval').checked=false;refreshAuto();
}
$('autoResume').onchange=chooseAttachment;$('guidedResume').onchange=chooseAttachment;
$('guidedPermitted').onchange=()=>{resetScan();updateResumeState()};
$('guidedAttach').onclick=async()=>{
 if(!scan||!autoFile||!$('guidedPermitted').checked)return;
 const r=scan.records.find(x=>x.resume&&x.blank);
 if(!r||!confirm('Attach '+autoFile.name+' to '+scan.host+'? This may upload it immediately to that employer.'))return;
 try{
 const tab=await activeTab();if(tab.id!==tabId||tab.url!==scan.url)throw Error('Application changed. Inspect again.');
 const bytes=new Uint8Array(await autoFile.arrayBuffer()),resume={i:r.i,fingerprint:r.fingerprint,name:autoFile.name,type:autoFile.name.toLowerCase().endsWith('.pdf')?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',base64:toBase64(bytes)};
 $('guidedAttach').disabled=true;status('Attaching reviewed file…');
 const [{result}]=await chrome.scripting.executeScript({target:{tabId},func:portalAction,args:['attach',[],scan.url,customHost,resume]});
 if(!result?.attached)throw Error(result?.error||'Upload was not accepted.');
 resetScan();status('File attached to employer control: '+result.filename+'. Check the employer’s upload status and continue yourself. No application submitted.');
 }catch(e){status(e.message);updateResumeState()}
};
$('autoApproval').onchange=refreshAuto;
$('autoPermitted').onchange=()=>{clearAutoPlan();refreshAuto()};
$('autoCustom').onchange=()=>{clearAutoPlan();refreshAuto()};
async function getLedger(){const data=await chrome.storage.local.get('jobpilotAttempts');return data.jobpilotAttempts&&typeof data.jobpilotAttempts==='object'?data.jobpilotAttempts:{}}
async function updateAttempt(key,record){const ledger=await getLedger();ledger[key]=record;const entries=Object.entries(ledger).sort((a,b)=>String(b[1].at).localeCompare(String(a[1].at))).slice(0,200);await chrome.storage.local.set({jobpilotAttempts:Object.fromEntries(entries)})}
function renderAttempt(record){
 if(!record)return;
 autoStatus(record.status==='confirmed'?'Application confirmed: '+record.evidence:record.status==='blocked'?'No submission triggered: '+record.evidence:'Submission status unknown. Check the employer’s confirmation page or email before retrying.');
 $('autoReset').hidden=record.status!=='unknown';
}
function reviewedChange(){$('autoApproval').checked=false;refreshAuto()}
function setSmartMapping(r,input,selector,source,key,reason){
 if(!compatible(r,key,profile))return;
 selector.value=key;input.value=profile[key];source.textContent=reason+' · '+key;reviewedChange();
}
function renderAutoRows(plan,suggestions){
 for(const r of plan.records){
  const row=document.createElement('div');row.className='auto-field';const heading=document.createElement('b');heading.textContent=r.label+(r.required?' (required)':' (optional)');row.append(heading);
  if(r.blank&&(r.key||r.adaptable)){
   const input=document.createElement(r.type==='select-one'?'select':'input');input.dataset.i=String(r.i);
   if(r.type==='select-one'){
    const placeholder=document.createElement('option');placeholder.value='';placeholder.textContent='Choose an employer option';input.append(placeholder);
    for(const option of r.options||[]){const el=document.createElement('option');el.value=option.value;el.textContent=option.label||option.value;input.append(el)}
   }else{input.type='text';input.value=profile?.[r.key]||'';input.maxLength=Math.min(r.maxLength||3000,3000)}
   input.addEventListener('input',reviewedChange);input.addEventListener('change',reviewedChange);row.append(input);
   if(!r.key&&r.type!=='select-one'&&profile){
    const selector=document.createElement('select');selector.dataset.mapping=String(r.i);
    const first=document.createElement('option');first.textContent='Choose a fact from your profile (optional)';first.value='';selector.append(first);
    for(const key of profileKeys.filter(k=>compatible(r,k,profile))){const opt=document.createElement('option');opt.value=key;opt.textContent=key.replace(/([A-Z])/g,' $1');selector.append(opt)}
    const source=document.createElement('small');source.dataset.source=String(r.i);source.textContent='No inferred answer. Type or choose a verified fact.';
    const learn=document.createElement('button');learn.textContent='Remember mapping';learn.type='button';learn.onclick=async()=>{
     const key=selector.value;if(!compatible(r,key,profile)||input.value.trim()!==profile[key].trim())return autoStatus('Choose a profile fact without editing its value to remember this exact question.');
     const id=memoryKey(r);if(!id)return;
     mappingMemory[id]=key;mappingMemory=Object.fromEntries(Object.entries(mappingMemory).slice(-200));await chrome.storage.local.set({jobpilotMappings:mappingMemory});source.textContent='Saved this exact question → '+key+' on this device.';reviewedChange();
    };
    selector.onchange=()=>{if(selector.value)setSmartMapping(r,input,selector,source,selector.value,'Manually selected fact');else{input.value='';source.textContent='No selected profile fact.';reviewedChange()}};
    row.append(selector,source,learn);
    if(suggestions[r.i])setSmartMapping(r,input,selector,source,suggestions[r.i].key,suggestions[r.i].source);
   }else if(r.key){const note=document.createElement('small');note.textContent='Profile field: '+r.key;row.append(note)}
  }else{const note=document.createElement('small');note.textContent=r.existing?'Already on page: '+r.existing:r.resume?'Attach the selected résumé above':r.required&&r.blank?'Answer this field manually on the employer page.':'Left as-is (not inferred).';row.append(note)}
  $('autoReviewFields').append(row);
 }
}
$('smartAI').onclick=async()=>{
 if(!autoPlan||!profile||aiBusy)return;
 const plan=autoPlan;aiBusy=true;$('smartAI').disabled=true;$('smartAI').textContent='Analyzing fields…';$('smartState').textContent='Checking on-device AI availability. First use may download a model.';reviewedChange();
 try{
  const pending=plan.records.filter(r=>!$('autoReviewFields').querySelector('[data-i="'+r.i+'"]')?.value.trim());
  const response=await suggestWithAI(pending,profile);
  if(autoPlan!==plan)return;
  let count=0;
  for(const [i,m] of Object.entries(response.suggestions)){
   const input=$('autoReviewFields').querySelector('[data-i="'+i+'"]'),selector=$('autoReviewFields').querySelector('[data-mapping="'+i+'"]'),source=$('autoReviewFields').querySelector('[data-source="'+i+'"]'),r=plan.records.find(x=>x.i===Number(i));
   if(!input||input.value.trim()||!selector||!source)continue;
   setSmartMapping(r,input,selector,source,m.key,m.source);count++;
  }
  $('smartState').textContent=response.message+(count?' '+count+' blank field(s) updated.':'');
 }catch{$('smartState').textContent='AI unavailable. Continue with local matching or manual values.'}
 finally{aiBusy=false;$('smartAI').textContent='Suggest with on-device AI';$('smartAI').disabled=!autoPlan||!profile;refreshAuto()}
};
$('clearMappings').onclick=async()=>{
 if(!confirm('Forget all locally learned field-to-profile mappings?'))return;
 await chrome.storage.local.remove('jobpilotMappings');mappingMemory={};clearAutoPlan();$('smartState').textContent='Learned mappings removed. Inspect again.';
};
async function inspectAuto(){
 clearAutoPlan();autoBusy=true;$('autoInspect').disabled=true;autoStatus('Inspecting selected employer application…');
 if(pendingProfile){autoBusy=false;$('autoInspect').disabled=false;return autoStatus('Save the reviewed profile first.')}
 try{
 const tab=await eligibleTab(),u=new URL(tab.url);if(/\.(?:myworkdayjobs|myworkdaysite)\.com$|\.oraclecloud\.com$/i.test(u.hostname))throw Error('This is a multi-step application. Use Guided apply above, then review and continue each step yourself.');const custom=$('autoCustom').checked?u.hostname.toLowerCase():'',key=applicationKey(tab.url);
 if(!key)throw Error('The job URL is invalid.');
 const existing=(await getLedger())[key];autoAttemptKey=key;
 if(existing&&existing.status!=='blocked'){renderAttempt(existing);return}
 const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:autoApplyAction,args:['inspect',{approvedHost:custom,permitted:$('autoPermitted').checked}]});
 if(!result||result.status!=='ready'){if(result?.status==='confirmed'){autoStatus('This page already displays a submission confirmation. Do not submit again.');return}throw Error(result?.error||'Unsupported form.')}
 autoPlan=result;autoTabId=tab.id;autoPlan.approvedHost=custom;autoPlan.key=key;
 $('autoJob').textContent=(result.isPractice?'Practice only · ':result.host+' · ')+result.title;
 const suggestions=localSuggestions(result.records,profile,mappingMemory);
 renderAutoRows(result,suggestions);
 $('smartAI').disabled=!profile||!result.records.some(r=>r.blank&&r.adaptable&&!r.key&&r.type!=='select-one');
 $('smartState').textContent=Object.keys(suggestions).length+' local question mapping(s) found. Optional Chrome AI can suggest mappings for unfamiliar text fields; no profile values are sent.';
 $('autoApprovalBox').hidden=false;autoStatus('Review complete. No application has been submitted yet.');
 }catch(e){autoStatus(e.message||'Could not inspect the form.')}finally{autoBusy=false;$('autoInspect').disabled=false;refreshAuto()}
}
$('autoInspect').onclick=inspectAuto;
function toBase64(bytes){let result='';for(let i=0;i<bytes.length;i+=32768)result+=String.fromCharCode(...bytes.subarray(i,i+32768));return btoa(result)}
async function verifyAttempt(){
 const key=autoAttemptKey;if(!key)return autoStatus('No application attempt to verify in this popup.');
 const record=(await getLedger())[key];if(!record||record.status!=='unknown')return renderAttempt(record);
 try{const tab=await eligibleTab();if(tab.id!==record.tabId)throw Error('Return to the exact employer tab used for this application.');const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:autoApplyAction,args:['verify',{origin:record.origin,approvedHost:record.approvedHost,permitted:true}]});
 if(result?.status==='confirmed'){record.status='confirmed';record.evidence=result.evidence;record.confirmedAt=new Date().toISOString();await updateAttempt(key,record)}renderAttempt(record)
 }catch(e){autoStatus('Not confirmed: '+e.message+'. Check manually; no retry performed.')}
}
$('autoVerify').onclick=async()=>{if(!autoAttemptKey){try{const tab=await eligibleTab();const records=Object.entries(await getLedger()).filter(([k,v])=>v.tabId===tab.id&&v.status==='unknown');if(records.length===1)autoAttemptKey=records[0][0];else autoAttemptKey=applicationKey(tab.url)}catch{}}await verifyAttempt()};
$('autoSubmit').onclick=async()=>{
 if(autoBusy||!autoPlan||!$('autoApproval').checked)return;
 const plan=autoPlan,{choices,missing}=selection();if(missing.length)return refreshAuto();
 if(!confirm('Submit one real application to '+plan.title+' at '+plan.host+' with the reviewed answers'+(autoFile?' and '+autoFile.name:'')+'? '+(plan.isPractice?'Practice page only; no employer receives anything.':'This action may send your personal information to this employer.')))return;
 autoBusy=true;refreshAuto();$('autoInspect').disabled=true;autoStatus('Preparing reviewed application…');
 let claimed=false;
 try{
 const tab=await eligibleTab();if(tab.id!==autoTabId||tab.url!==plan.url)throw Error('The job tab changed. Inspect again.');
 if(!navigator.locks?.request)throw Error('This browser cannot safely lock the job against duplicate applications. Use manual autofill.');
 await navigator.locks.request('jobpilot-apply:'+plan.key,async()=>{
  const existing=(await getLedger())[plan.key];if(existing&&existing.status!=='blocked'){renderAttempt(existing);return}
  const record={key:plan.key,url:plan.url,title:plan.title,origin:plan.origin,approvedHost:plan.approvedHost,tabId:tab.id,at:new Date().toISOString(),status:'unknown',practice:plan.isPractice,evidence:'Attempt reserved; no confirmation yet.'};
  let resume=null;if(autoFile){const bytes=new Uint8Array(await autoFile.arrayBuffer());resume={name:autoFile.name,type:autoFile.name.toLowerCase().endsWith('.pdf')?'application/pdf':'application/vnd.openxmlformats-officedocument.wordprocessingml.document',base64:toBase64(bytes)}}
  await updateAttempt(plan.key,record);claimed=true;autoAttemptKey=plan.key;
  autoStatus('Filling and submitting the reviewed application…');
  try{
   const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:autoApplyAction,args:['submit',{expectedUrl:plan.url,signature:plan.signature,approvedHost:plan.approvedHost,permitted:true,confirmed:true,choices,resume}]});
   if(result?.status==='blocked'){record.status='blocked';record.evidence=result.error;await updateAttempt(plan.key,record);clearAutoPlan();renderAttempt(record);return}
   if(result?.status==='confirmed'){record.status='confirmed';record.evidence=result.evidence;record.confirmedAt=new Date().toISOString();await updateAttempt(plan.key,record);clearAutoPlan();renderAttempt(record);return}
   record.evidence=result?.evidence||result?.error||'Submission initiated; result not yet visible.';await updateAttempt(plan.key,record);clearAutoPlan();autoStatus('Submit triggered once. Checking for an employer confirmation…');
  }catch(e){record.evidence='Browser changed or response lost during submit; delivery uncertain.';await updateAttempt(plan.key,record);clearAutoPlan();renderAttempt(record)}
 });
 if(claimed){await new Promise(r=>setTimeout(r,1200));await verifyAttempt()}
 }catch(e){autoStatus(claimed?'Delivery uncertain; check confirmation before retrying.':e.message||'No application initiated.')}
 finally{autoBusy=false;$('autoInspect').disabled=false;refreshAuto();}
};
$('autoReset').onclick=async()=>{
 if(!autoAttemptKey)return;const record=(await getLedger())[autoAttemptKey];if(record?.status!=='unknown')return;
 if(!confirm('I checked the employer page and my email and confirmed no application was submitted. Clear this unresolved attempt?'))return;
 record.status='blocked';record.evidence='User explicitly confirmed no application was sent.';await updateAttempt(autoAttemptKey,record);$('autoReset').hidden=true;clearAutoPlan();autoStatus('Record cleared for a fresh inspection; no retry was made.');
};
$('autoExport').onclick=async()=>{
 const records=Object.values(await getLedger()).filter(x=>x.status==='confirmed'&&!x.practice).map(x=>({url:x.url,title:x.title,confirmedAt:x.confirmedAt,evidence:x.evidence}));
 if(!records.length)return autoStatus('No confirmed real application receipts to export.');
 const url=URL.createObjectURL(new Blob([JSON.stringify({format:'jobpilot-application-receipts-v1',receipts:records},null,2)],{type:'application/json'}));const a=document.createElement('a');a.href=url;a.download='jobpilot-application-receipts.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),2000);autoStatus(records.length+' confirmed receipts exported. Import them into JobPilot Apply assistant.');
};

(async()=>{try{const saved=await chrome.storage.local.get(['jobpilotProfile','jobpilotMappings']);if(saved.jobpilotMappings&&typeof saved.jobpilotMappings==='object')mappingMemory=saved.jobpilotMappings;if(saved.jobpilotProfile)profile=sanitized(saved.jobpilotProfile);}catch(e){status(e.message)}renderProfile();})();
