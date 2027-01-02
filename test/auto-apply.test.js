import test from 'node:test';
import assert from 'node:assert/strict';
import {autoApplyAction} from '../extension/auto-apply.js';
import {applicationKey} from '../extension/application-key.js';
import worker from '../worker/index.js';
import {unzipSync,strFromU8} from 'fflate';
class E{
 constructor(props={}){Object.assign(this,{name:'',id:'',type:'text',tagName:'INPUT',required:false,disabled:false,hidden:false,checked:false,readOnly:false,_value:'',maxLength:200,labels:[],attrs:{},files:[],...props})}
 get value(){return this._value}set value(v){this._value=v}
 getAttribute(k){return this.attrs[k]??null}getClientRects(){return this.hidden?[]:[1]}closest(){return null}dispatchEvent(){return true}
}
class DT{constructor(){this.files=[];this.items={add:f=>this.files.push(f)}}}
function fixture({captcha=false,unknown=false,adaptive=false,formChange=false,method='post',host='jobs.lever.co',origin='https://jobs.lever.co'}={}){
 const name=new E({id:'name',name:'name',required:true,labels:[{innerText:'Full name'}]});
 const email=new E({id:'email',name:'email',type:'email',required:true,labels:[{innerText:'Email address'}]});
 const phone=new E({id:'phone',name:'phone',type:'tel',required:true,labels:[{innerText:'Phone number'}]});
 const resume=new E({id:'resume',name:'resume',type:'file',required:true,attrs:{accept:'.pdf,application/pdf'},labels:[{innerText:'Resume'}]});
 const screening=new E({id:'visa',name:'Visa sponsorship',required:true,labels:[{innerText:'Will you require visa sponsorship?'}]});
 const unfamiliar=new E({id:'q001',name:'q001',required:true,labels:[{innerText:'Where are you currently based?'}]});
 const dropdown=new E({id:'q002',name:'q002',required:true,type:'select-one',tagName:'SELECT',labels:[{innerText:'Where did you hear about this opening?'}],options:[{value:'',textContent:'Choose'},{value:'career',textContent:'Career page'}]});
 let submitted=0,success=false;
 const final=new E({id:'send',type:'submit',tagName:'BUTTON',innerText:'Submit application',click(){submitted++;success=true}});
 const form=new E({tagName:'FORM',isConnected:true,attrs:{method,action:'/company/abc/apply'},elements:[name,email,phone,resume,...(unknown?[screening]:[]),...(adaptive?[unfamiliar,dropdown]:[]),final],querySelectorAll:()=>[],checkValidity(){return this.elements.every(e=>!e.required||(e.type==='file'?e.files?.length:!!e.value))}});
 if(formChange)name.dispatchEvent=()=>{if(!form.elements.includes(screening))form.elements.splice(-1,0,screening)};
 const heading=new E({tagName:'H1',innerText:'Example Backend Engineer'});
 const successHeading=new E({tagName:'H2',innerText:'Application submitted'});
 const challenge=new E({tagName:'IFRAME'});
 globalThis.document={documentElement:{dataset:{}},title:'Employer application',getElementById:()=>null,querySelector:s=>s==='h1'?heading:null,querySelectorAll:s=>s==='form'?(success?[]:[form]):s.includes('iframe[src')?(captcha?[challenge]:[]):s.includes('h1')?(success?[successHeading]:[heading]):[]};
 globalThis.location={href:origin+'/company/abc/apply',hostname:host,origin,protocol:'https:',pathname:'/company/abc/apply',search:''};
 globalThis.getComputedStyle=()=>({visibility:'visible',display:'block'});globalThis.HTMLInputElement=E;globalThis.HTMLTextAreaElement=E;globalThis.HTMLSelectElement=E;globalThis.DataTransfer=DT;
 return {name,email,phone,resume,screening,unfamiliar,dropdown,form,count:()=>submitted,cleanup(){for(const k of ['document','location','getComputedStyle','HTMLInputElement','HTMLTextAreaElement','HTMLSelectElement','DataTransfer'])delete globalThis[k]}};
}
const file={name:'practice.pdf',type:'application/pdf',base64:btoa('%PDF-1.4 synthetic')};
const fields={name:'Example Person',email:'candidate@example.invalid',phone:'1234567890'};
const approved=p=>({permitted:true,confirmed:true,expectedUrl:p.url,signature:p.signature,choices:p.records.filter(r=>r.key&&fields[r.key]).map(r=>({i:r.i,fingerprint:r.fingerprint,value:fields[r.key]})),resume:file});
test('auto-apply fills reviewed fields, attaches the selected résumé, activates native submit once and verifies confirmation',async()=>{
 const f=fixture();try{
 const p=await autoApplyAction('inspect',{permitted:true});assert.equal(p.status,'ready');assert.equal(f.count(),0);
 const result=await autoApplyAction('submit',approved(p));assert.equal(result.status,'initiated',result.error);assert.equal(f.count(),1);assert.equal(f.email.value,fields.email);assert.equal(f.resume.files[0].name,file.name);
 const verified=await autoApplyAction('verify',{permitted:true,origin:p.origin});assert.equal(verified.status,'confirmed');
 const repeat=await autoApplyAction('submit',approved(p));assert.equal(repeat.status,'confirmed');assert.equal(f.count(),1);
 }finally{f.cleanup()}
});
test('unknown screening answers, changed form, missing consent, cross origin and CAPTCHA stop before submission',async()=>{
 for(const cfg of [{unknown:true},{formChange:true},{captcha:true},{method:'get'},{host:'www.linkedin.com',origin:'https://www.linkedin.com'}]){
  const f=fixture(cfg);
  try{const p=await autoApplyAction('inspect',{permitted:true});const r=p.status==='ready'?await autoApplyAction('submit',approved(p)):p;assert.equal(r.status,'blocked');assert.equal(f.count(),0)}finally{f.cleanup()}
 }
 let f=fixture();try{assert.equal((await autoApplyAction('inspect',{})).status,'blocked');const p=await autoApplyAction('inspect',{permitted:true});assert.equal((await autoApplyAction('submit',{...approved(p),confirmed:false})).status,'blocked');f.phone.value='changed';assert.equal((await autoApplyAction('submit',approved(p))).status,'blocked');assert.equal(f.count(),0)}finally{f.cleanup()}
});
test('manual sensitive answers are never inferred; required CV and mismatched MIME stop',async()=>{
 let f=fixture({unknown:true});try{const p=await autoApplyAction('inspect',{permitted:true});assert.equal(p.records.find(r=>r.label.includes('visa')).key,'');f.screening.value='No';const p2=await autoApplyAction('inspect',{permitted:true});assert(p2.records.some(r=>r.existing==='No'&&!r.key));const r=await autoApplyAction('submit',{...approved(p2),resume:null});assert.equal(r.status,'blocked');assert.equal(f.count(),0);const x=await autoApplyAction('submit',{...approved(p2),resume:{...file,type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}});assert.equal(x.status,'blocked');assert.equal(f.count(),0)}finally{f.cleanup()}
});
test('application keys deduplicate same posting URL variants without merging different jobs',()=>{
 assert.equal(applicationKey('https://jobs.lever.co/company/abc/apply?utm_source=x'),applicationKey('https://jobs.lever.co/company/abc'));
 assert.notEqual(applicationKey('https://jobs.lever.co/company/abc'),applicationKey('https://jobs.lever.co/company/def'));
 assert.equal(applicationKey('https://jobs.ashbyhq.com/example/abc/application'),applicationKey('https://jobs.ashbyhq.com/example/abc'));
 assert.equal(applicationKey('https://boards.greenhouse.io/example/jobs/123'),applicationKey('https://example.com/careers?gh_jid=123'));
 assert.notEqual(applicationKey('https://example.com/careers?gh_jid=123'),applicationKey('https://example.com/careers?gh_jid=456'));
});
test('practice application route is explicitly local simulation with no network submission; extension ships submit engine with no extra permissions',async()=>{
 const page=await worker.fetch(new Request('https://jobpilot.test/practice-apply'),{});assert.equal(page.status,200);assert.match(await page.text(),/PRACTICE ONLY/);assert.match(page.headers.get('content-security-policy'),/form-action 'none'/);
 assert.equal((await worker.fetch(new Request('https://jobpilot.test/practice-apply/complete',{method:'POST'}),{})).status,404);
 const file=await worker.fetch(new Request('https://jobpilot.test/assets/jobpilot-autofill.zip'),{});const zip=unzipSync(new Uint8Array(await file.arrayBuffer())),manifest=JSON.parse(strFromU8(zip['manifest.json']));
 assert.equal(manifest.version,'0.5.0');assert.deepEqual(manifest.permissions,['activeTab','scripting','storage']);assert(zip['auto-apply.js']);assert.match(strFromU8(zip['popup.html']),/Auto-apply to this job/);assert.match(strFromU8(zip['auto-apply.js']),/submitter.click\(\)/);
});

test('adaptive text and explicitly reviewed native dropdown submit, but forged sensitive answers and stale dropdown options do not',async()=>{
 const f=fixture({adaptive:true});try{
  const p=await autoApplyAction('inspect',{permitted:true});
  const location=p.records.find(r=>r.label==='Where are you currently based?'),source=p.records.find(r=>r.type==='select-one');
  assert.equal(location.key,'');assert.equal(location.adaptable,true);assert.equal(source.adaptable,true);
  const auth=approved(p);auth.choices.push({i:location.i,fingerprint:location.fingerprint,value:'Mumbai'},{i:source.i,fingerprint:source.fingerprint,value:'career'});
  const invalid={...auth,choices:auth.choices.map(c=>c.i===source.i?{...c,value:'forged'}:c)};
  assert.equal((await autoApplyAction('submit',invalid)).status,'blocked');assert.equal(f.count(),0);
  const outcome=await autoApplyAction('submit',auth);assert.equal(outcome.status,'initiated',outcome.error);assert.equal(f.count(),1);assert.equal(f.unfamiliar.value,'Mumbai');assert.equal(f.dropdown.value,'career');
 }finally{f.cleanup()}
 const blocked=fixture({unknown:true});try{
  const p=await autoApplyAction('inspect',{permitted:true});const r=p.records.find(r=>/visa/.test(r.label));
  assert.equal(r.adaptable,false);const auth=approved(p);auth.choices.push({i:r.i,fingerprint:r.fingerprint,value:'No'});
  assert.equal((await autoApplyAction('submit',auth)).status,'blocked');assert.equal(blocked.count(),0);
 }finally{blocked.cleanup()}
});
