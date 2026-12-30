import {portalAction} from './form.js';
const $=id=>document.getElementById(id);
const keys=['name','email','phone','experience','target','notice','currentLocation','summary','skills','linkedin','github','portfolio','currentTitle','currentEmployer','firstName','lastName'];
let profile=null,scan=null,tabId=null,customHost='';
const status=s=>$('status').textContent=s;
function sanitized(raw){
 if(!raw||typeof raw!=='object')throw Error('Invalid profile export.');
 let p={};for(const k of keys)if(typeof raw[k]==='string'&&raw[k].trim())p[k]=raw[k].trim().slice(0,3000);
 if(!p.name&&!p.email)throw Error('Profile needs a saved name or email.');
 return p;
}
function resetScan(){scan=null;tabId=null;customHost='';$('review').replaceChildren();$('domain').textContent='';$('manual').textContent='';$('fill').disabled=true;}
function renderProfile(){$('profileState').textContent=profile?'Loaded: '+(profile.name||profile.email):'Import your profile from JobPilot → Apply assistant.';$('names').hidden=!profile;$('scan').disabled=!profile;$('first').value=profile?.firstName||'';$('last').value=profile?.lastName||'';resetScan();}
async function save(){await chrome.storage.local.set({jobpilotProfile:profile});renderProfile();}
$('file').addEventListener('change',async()=>{try{const f=$('file').files[0];if(!f||f.size>200000)throw Error('Select a JobPilot autofill profile JSON (under 200 KB).');let data=JSON.parse(await f.text());if(data.format!=='jobpilot-autofill-v1')throw Error('Export the profile from JobPilot Apply assistant, not the full account backup.');profile=sanitized(data.profile);await save();status('Imported. Confirm given and family names before filling.');}catch(e){status(e.message)}finally{$('file').value='';}});
$('saveNames').onclick=async()=>{if(!profile)return;profile.firstName=$('first').value.trim();profile.lastName=$('last').value.trim();await save();status('Names saved.')};
$('clear').onclick=async()=>{await chrome.storage.local.remove('jobpilotProfile');profile=null;renderProfile();status('Local profile deleted.')};
async function activeTab(){const [tab]=await chrome.tabs.query({active:true,currentWindow:true});if(!tab?.id||!tab.url?.startsWith('https://'))throw Error('Open a supported HTTPS employer application tab first.');return tab;}
$('scan').onclick=async()=>{resetScan();status('Inspecting active application…');$('scan').disabled=true;try{
 const tab=await activeTab();customHost=$('custom').checked?new URL(tab.url).hostname.toLowerCase():'';if(customHost&&!confirm('Inspect this employer domain? '+customHost))throw Error('Cancelled.');const [{result}]=await chrome.scripting.executeScript({target:{tabId:tab.id},func:portalAction,args:['scan',[],'',customHost]});if(result.error)throw Error(result.error);scan=result;tabId=tab.id;
 $('domain').textContent='Employer portal: '+result.host;
 const available=result.records.filter(r=>r.blank&&r.key&&profile[r.key]&&(!r.maxLength||profile[r.key].length<=r.maxLength)&&!(r.type==='number'&&!/^\d+(?:\.\d+)?$/.test(profile[r.key])));
 for(const r of available){const div=document.createElement('div');div.className='field';const label=document.createElement('label');const check=document.createElement('input');check.type='checkbox';check.checked=true;check.dataset.index=String(r.i);label.append(check,document.createTextNode(r.label));const input=document.createElement('input');input.type='text';input.value=profile[r.key];input.dataset.index=String(r.i);div.append(label,input);$('review').append(div);}
 const manual=result.records.filter(r=>r.required&&r.blank&&!available.some(a=>a.i===r.i)).length;
 $('manual').textContent=manual+' other visible required field(s) need manual review, plus any file uploads, radio buttons, or later steps.';
 $('fill').disabled=!available.length;status(available.length?available.length+' fields are ready to review.':'No suitable blank fields detected. Check that the application form is open.'); 
 }catch(e){status(e.message||'Cannot read this tab.')}finally{$('scan').disabled=!profile;}};
$('fill').onclick=async()=>{if(!scan)return;try{
 const tab=await activeTab();if(tab.id!==tabId||tab.url!==scan.url)throw Error('Page changed; inspect again.');
 const approved=[...$('review').querySelectorAll('input[type=checkbox]:checked')].map(c=>{let r=scan.records.find(x=>x.i===Number(c.dataset.index));let v=$('review').querySelector('input[type=text][data-index="'+c.dataset.index+'"]').value;return {i:r.i,key:r.key,fingerprint:r.fingerprint,value:v};});
 if(!approved.length)throw Error('Select at least one field.');$('fill').disabled=true;const [{result}]=await chrome.scripting.executeScript({target:{tabId},func:portalAction,args:['fill',approved,scan.url,customHost]});
 if(result.error)throw Error(result.error);const done=result.results.filter(r=>r.status==='Filled').length;
 resetScan();status(done+' field(s) filled; '+(result.results.length-done)+' skipped. Check all answers, attach your résumé and submit yourself. Inspect next steps again.');
 }catch(e){status(e.message);$('fill').disabled=false;}};
(async()=>{try{const saved=await chrome.storage.local.get('jobpilotProfile');if(saved.jobpilotProfile)profile=sanitized(saved.jobpilotProfile);}catch(e){status(e.message)}renderProfile();})();
