import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {unzipSync,strFromU8} from 'fflate';
import {extractContacts,blocksAndLinks} from '../worker/contact-parser.js';
import {lookupJobContacts,scrapeJobContacts,publicJobPage} from '../worker/job-contacts.js';
import {collectVisibleContacts} from '../extension/visible-contacts.js';
import worker from '../worker/index.js';
import {openDatabase} from '../server.js';
const source='https://careers.example.invalid/jobs/123';
test('finds explicitly published hiring emails, phone, WhatsApp, relevant professional and official social links only',()=>{
 const html='<p>Recruitment team: email <a href="mailto:talent@example.invalid">our talent team</a> or call +91 98765 43210.</p><p>Contact our recruiter <a href="https://www.linkedin.com/in/example-recruiter">recruiter</a> for application questions.</p><p>Recruitment WhatsApp: <a href="https://wa.me/919876543210">chat with hiring team</a></p><p>Company page <a href="https://www.linkedin.com/company/example/?trk=abc">LinkedIn</a> <a href="https://www.instagram.com/example/">Instagram</a></p><p>For disability accommodations only, email accommodation@example.invalid or call +91 99999 88888.</p><p>Read privacy policy: privacy@example.invalid.</p><p>For personal matters, private.person@example.invalid.</p><p>Scam warning: do not contact recruiter@fake.invalid.</p><p>Team member <a href="https://linkedin.com/in/other-person">personal profile</a>.</p><form><input value="candidate@example.invalid">Hiring contact candidate@example.invalid</form>';
 const results=extractContacts({...blocksAndLinks(html),sourceUrl:source});
 assert(results.some(x=>x.type==='email'&&x.value==='talent@example.invalid'&&x.eligible));
 assert(results.some(x=>x.type==='phone'&&x.value==='+919876543210'&&x.eligible));
 assert(results.some(x=>x.type==='whatsapp'&&x.value==='https://wa.me/919876543210'&&x.eligible));
 assert(results.some(x=>x.type==='linkedin'&&x.value.includes('/in/example-recruiter')&&x.eligible));
 assert(results.some(x=>x.type==='linkedin'&&x.value.includes('/company/example')&&!x.eligible));
 assert(results.some(x=>x.type==='social'&&!x.eligible));
 assert(!results.some(x=>/accommodation|privacy|private\.person|fake\.invalid|candidate|other-person|99999/.test(x.value)));
 assert(results.every(x=>x.sourceUrl===source));
 assert.equal(new Set(results.map(x=>x.type+x.value)).size,results.length);
});
test('no guessing when the vacancy only has an application link; generic company contact explicitly marked not referral',()=>{
 const r=extractContacts({blocks:['We are hiring a Backend Engineer. Apply here. Salary 1234567890 INR.','Company information: info@example.invalid'],links:[{href:'https://example.invalid/jobs/123',text:'Apply'},{href:'https://facebook.com/sharer/sharer.php',text:'Share'}],sourceUrl:source});
 assert.equal(r.length,1);assert.equal(r[0].value,'info@example.invalid');assert.equal(r[0].eligible,false);
 assert.deepEqual(extractContacts({blocks:['Apply via the public career form'],sourceUrl:source}),[]);
});
test('selected ATS posting lookup is fixed-endpoint, no arbitrary URL requests, only selected job',async()=>{
 const response=await lookupJobContacts('greenhouse','example','123',async(url)=>{assert.equal(url,'https://boards-api.greenhouse.io/v1/boards/example/jobs/123');return Response.json({id:123,title:'Engineer',absolute_url:source,content:'&lt;p&gt;Hiring team: careers@example.invalid&lt;/p&gt;'})});
 assert.equal(response.contacts[0].value,'careers@example.invalid');assert.equal(response.sourceUrl,source);
 await assert.rejects(lookupJobContacts('greenhouse','../evil','123',async()=>{throw Error('must not run')}),/Invalid/);
 await assert.rejects(lookupJobContacts('lever','example','https://evil.invalid',async()=>{throw Error('must not run')}),/Invalid/);
 const a=await lookupJobContacts('ashby','example','https://jobs.ashbyhq.com/example/selected/application',async(url)=>{assert.match(url,/^https:\/\/api.ashbyhq.com\//);return Response.json({jobs:[{title:'Other',applyUrl:'https://jobs.ashbyhq.com/example/other/application',descriptionPlain:'Hiring team: other@example.invalid'},{title:'Selected',applyUrl:'https://jobs.ashbyhq.com/example/selected/application',descriptionPlain:'Hiring team: jobs@example.invalid'}]})});
 assert.equal(a.contacts.length,1);assert.equal(a.contacts[0].value,'jobs@example.invalid');
});
test('optional Firecrawl public page scan uses fixed API and refuses private/social URLs',async()=>{
 for(const url of ['http://localhost/jobs/1','https://127.0.0.1/jobs/1','https://www.linkedin.com/jobs/view/1','https://careers.example.com/account/jobs/1','https://careers.example.com/job/1?token=secret','https://user:password@careers.example.com/job/1'])assert.equal(publicJobPage(url),'');
 const r=await scrapeJobContacts({url:source,key:'fc-mocked-key-123'},async(url,opt)=>{assert.equal(url,'https://api.firecrawl.dev/v2/scrape');assert.equal(opt.headers.authorization,'Bearer fc-mocked-key-123');assert.equal(JSON.parse(opt.body).url,source);return Response.json({success:true,data:{metadata:{sourceURL:source,statusCode:200},html:'<p>Recruitment team: hiring@example.invalid</p>'}})});
 assert.equal(r.contacts[0].value,'hiring@example.invalid');
 await assert.rejects(scrapeJobContacts({url:source,key:'fc-mocked-key-123'},async()=>Response.json({success:true,data:{metadata:{sourceURL:'https://evil.example.com/jobs/99'},markdown:'hiring@example.invalid'}})),/redirected/);
});
test('extension shared parser and on-demand contact collector exclude forms, hidden content, account and portal pages',()=>{
 assert.equal(readFileSync('extension/contact-parser.js','utf8'),readFileSync('worker/contact-parser.js','utf8'));
 class E{constructor(text,props={}){Object.assign(this,{innerText:text,...props})}closest(sel){if(this.excluded)return {};return sel.includes('p,li,dd')?this:null}getClientRects(){return this.hidden?[]:[1]}querySelector(){return null}matches(){return false}getAttribute(k){return this[k]||''}}
 let publicText=new E('Recruitment team: careers@example.invalid'),secret=new E('Recruitment team: candidate@example.invalid',{excluded:true}),hidden=new E('Recruitment team: hidden@example.invalid',{hidden:true}),a=new E('Recruitment team LinkedIn',{href:'https://linkedin.com/company/example'});
 const root={querySelectorAll:s=>s==='a[href]'?[a]:[publicText,secret,hidden]};globalThis.document={querySelector:()=>root,querySelectorAll:()=>[],body:root};globalThis.getComputedStyle=()=>({visibility:'visible',display:'block'});
 globalThis.location={href:'https://jobs.lever.co/example/123',hostname:'jobs.lever.co',protocol:'https:',pathname:'/example/123',search:''};
 try{const x=collectVisibleContacts();assert.equal(x.blocks.length,1);assert.equal(x.links.length,1);assert(!JSON.stringify(x).includes('candidate@'));assert(!JSON.stringify(x).includes('hidden@'));globalThis.location={...location,href:'https://www.linkedin.com/jobs/123',hostname:'www.linkedin.com'};assert.match(collectVisibleContacts().error,/public employer/)}finally{delete globalThis.document;delete globalThis.location;delete globalThis.getComputedStyle}
});
test('authenticated selected-job API and updated extension ZIP; Firecrawl stays off by default',async()=>{
 const db=openDatabase(),origin='https://jobpilot.test';
 const call=(path,method='GET',body,cookie='')=>worker.fetch(new Request(origin+path,{method,headers:{origin,'content-type':'application/json',cookie,'cf-connecting-ip':'192.0.2.44'},...(body===undefined?{}:{body:JSON.stringify(body)})}),{DB:db});
 try{
 assert.equal((await call('/api/job-contacts','POST',{provider:'greenhouse',token:'example',posting:'123'})).status,401);
 const reg=await call('/api/auth/register','POST',{name:'QA',email:'qa-contacts@example.invalid',password:'synthetic-password-only'});const cookie=reg.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/api/page-contacts','POST',{url:source,key:'fc-mocked-key-123',reviewed:true},cookie)).status,403);
 const r=await call('/assets/jobpilot-autofill.zip');const zip=unzipSync(new Uint8Array(await r.arrayBuffer()));
 assert.equal(JSON.parse(strFromU8(zip['manifest.json'])).version,'0.4.0');assert(zip['contact-parser.js']);assert(zip['visible-contacts.js']);assert.match(strFromU8(zip['popup.html']),/Find hiring contacts/);
 const html=await (await call('/')).text();assert.match(html,/Find contacts/);assert.match(html,/Use in referral draft/);
 }finally{db.close()}
});
