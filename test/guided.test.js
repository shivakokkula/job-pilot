import test from 'node:test';
import assert from 'node:assert/strict';
import {portalAction} from '../extension/form.js';
import worker from '../worker/index.js';
import {unzipSync,strFromU8} from 'fflate';
class Input{
 constructor(id,label,attrs={},type='text'){Object.assign(this,{id,name:id,tagName:'INPUT',type,labels:[{textContent:label}],_value:'',required:false,disabled:false,readOnly:false,hidden:false,maxLength:200,attrs,files:[]})}
 get value(){return this._value}set value(v){this._value=v}
 getAttribute(k){return this.attrs[k]??null}getClientRects(){return this.hidden?[]:[1]}closest(){return null}dispatchEvent(){return true}
}
const publicUrl='https://example.wd1.myworkdayjobs.com/en-US/Example/job/India/Engineer_R123/apply';
function fixture(url=publicUrl,{auth=false}={}){
 const given=new Input('name--legalName--firstName','Given Name(s) *',{'aria-required':'true'});
 const family=new Input('name--legalName--lastName','Family Name *',{'aria-required':'true'});
 const alternate=new Input('name--legalName--firstNameLocal','Local Given Name(s)');
 const address=new Input('address--addressLine1','Address Line 1 *');
 const city=new Input('address--city','City *');
 const postal=new Input('address--postalCode','Postal Code *');
 const phone=new Input('phoneNumber--phoneNumber','Phone Number *');
 const extension=new Input('phoneNumber--extension','Phone Extension');
 const source=new Input('source--source','How Did You Hear About Us? *',{'data-uxi-widget-type':'selectinput'});
 const visa=new Input('visa','Visa sponsorship? *');
 const file=new Input('resume','Resume',{'accept':'.pdf'},'file');
 const fields=[given,family,alternate,address,city,postal,phone,extension,source,visa,file,...(auth?[new Input('password','Password',{},'password')]:[])];
 const scope={querySelectorAll:()=>fields,querySelector:s=>s.includes('progressBarActiveStep')?{textContent:'current step 2 of 7'}:null};
 const u=new URL(url),workday=u.hostname.endsWith('myworkdayjobs.com')&&u.pathname.includes('/apply');
 globalThis.document={querySelector:s=>s.includes('applyFlowPage')&&workday?scope:null,querySelectorAll:s=>s==='input,textarea,select'?fields:[],getElementById:()=>null};
 globalThis.location={href:url,hostname:u.hostname,pathname:u.pathname,search:u.search,protocol:u.protocol};
 globalThis.getComputedStyle=()=>({visibility:'visible',display:'block'});
 globalThis.HTMLInputElement=Input;globalThis.HTMLTextAreaElement=Input;globalThis.DataTransfer=class{constructor(){this.files=[];this.items={add:f=>this.files.push(f)}}};
 return {given,family,alternate,address,city,postal,phone,extension,source,visa,file,cleanup(){for(const k of ['document','location','getComputedStyle','HTMLInputElement','HTMLTextAreaElement','DataTransfer'])delete globalThis[k]}}
}
const facts={firstName:'Test',lastName:'Candidate',addressLine1:'100 Example Road',currentLocation:'Example City',postalCode:'123456',phone:'5550100100'};
test('Workday user-supplied field shapes: six safe values, stage display, custom widgets, alternate name and extension left untouched',()=>{
 let f=fixture();try{const p=portalAction('scan');assert.equal(p.step,'current step 2 of 7');assert.equal(p.multi,true);
 const chosen=p.records.filter(r=>r.key&&facts[r.key]).map(r=>({i:r.i,key:r.key,fingerprint:r.fingerprint,value:facts[r.key]}));
 assert.equal(chosen.length,6);assert.equal(portalAction('fill',chosen,p.url).results.filter(x=>x.status==='Filled').length,6);assert.equal(f.given.value,'Test');assert.equal(f.family.value,'Candidate');assert.equal(f.alternate.value,'');assert.equal(f.source.value,'');assert.equal(f.visa.value,'');assert.equal(f.extension.value,'');
 const next=portalAction('scan'),r=next.records.find(r=>r.resume);const file={i:r.i,fingerprint:r.fingerprint,name:'sample.pdf',type:'application/pdf',base64:btoa('%PDF-1.4 dummy')};
 assert.equal(portalAction('attach',[],next.url,'',file).attached,true);assert.equal(f.file.files[0].name,'sample.pdf');assert(portalAction('attach',[],next.url,'',file).error);
 }finally{f.cleanup()}
});
test('Oracle recognized only on application flow; verification, sign-in, other domains and stale steps stop',()=>{
 for(const [url,auth,ok] of [
 ['https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/123/apply',false,true],
 ['https://jpmc.fa.oraclecloud.com/hcmUI/CandidateExperience/en/sites/CX_1001/job/123',false,false],
 [publicUrl,true,false],
 [publicUrl+'?sessionToken=example',false,false],
 ['https://example.wd1.myworkdayjobs.com/en-US/Example/login',false,false]
 ]){const f=fixture(url,{auth});try{const p=portalAction('scan');assert.equal(!p.error,ok,p.error);if(ok)assert.equal(portalAction('fill',[],url+'/changed').error,'Application page changed; scan again.')}finally{f.cleanup()}}
});
test('v0.5 package includes local resume parsing dependencies and guide; practice route cannot send forms',async()=>{
 const r=await worker.fetch(new Request('https://jobpilot.test/assets/jobpilot-autofill.zip'),{});const f=unzipSync(new Uint8Array(await r.arrayBuffer()));
 for(const file of ['resume-client.js','resume-parser.js','pdf.mjs','pdf.worker.mjs','fflate.js','pdfjs-license.txt','fflate-license.txt'])assert(f[file],file);
 assert.match(strFromU8(f['resume-client.js']),/import\('\.\/pdf\.mjs'\)/);assert.match(strFromU8(f['popup.html']),/Guided apply/);
 const page=await worker.fetch(new Request('https://jobpilot.test/practice-guided'),{});assert.equal(page.status,200);assert.match(page.headers.get('content-security-policy'),/form-action 'none'/);assert.match(await page.text(),/Given Name\(s\)/);
});
