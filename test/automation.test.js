import test from 'node:test';
import assert from 'node:assert/strict';
import {unzipSync,strFromU8} from 'fflate';
import worker,{normalized} from '../worker/index.js';
import {dispatchMcp} from '../worker/mcp.js';
import {portalAction} from '../extension/form.js';
import {sanitizeState} from '../worker/api.js';
import {spawnSync} from 'node:child_process';

test('read-only MCP discovery, query, dates, location and failures',async()=>{
 const base={company:'Example',location:'India',description:'Python backend platform',remote:false,salary:'',url:'https://example.com/1'};
 const date=new Date().toISOString();
 const services={sources:[['greenhouse','good','Example'],['lever','bad','Unavailable']],scanBoard:async(p,t)=>{if(t==='bad')throw Error('failed');return {checkedAt:date,jobs:[{...base,title:'Backend Engineer',date,dateType:'Updated'},{...base,url:'https://example.com/2',title:'Backend Developer',date,dateType:'Posted'},{...base,url:'https://example.com/3',title:'Designer',description:'Design',date,dateType:'Posted'}]}}};
 let d=await dispatchMcp({jsonrpc:'2.0',id:1,method:'server/discover'});assert(d.result.supportedVersions.includes('2026-07-28'));
 let list=await dispatchMcp({jsonrpc:'2.0',id:2,method:'tools/list'});assert.equal(list.result.tools.length,2);assert(list.result.tools.every(t=>t.annotations.readOnlyHint));
 const call=async args=>JSON.parse((await dispatchMcp({jsonrpc:'2.0',id:3,method:'tools/call',params:{name:'search_live_jobs',arguments:{query:'backend',location:'India',source_ids:['greenhouse:good','lever:bad'],posted_within_days:7,...args}}},services)).result.content[0].text);
 const found=await call({});assert.equal(found.jobs.length,1);assert.equal(found.jobs[0].date_kind,'Posted');assert.equal(found.failed_sources.length,1);
 const both=await call({include_updated:true});assert.equal(both.jobs.length,2);
});
test('MCP stdio client handshake and tool listing',()=>{const lines=[{jsonrpc:'2.0',id:1,method:'initialize',params:{protocolVersion:'2025-11-25'}},{jsonrpc:'2.0',method:'notifications/initialized'},{jsonrpc:'2.0',id:2,method:'tools/list'}].map(JSON.stringify).join('\n')+'\n';const r=spawnSync(process.execPath,['mcp/server.mjs'],{input:lines,encoding:'utf8',timeout:5000});assert.equal(r.status,0,r.stderr);const msgs=r.stdout.trim().split('\n').map(JSON.parse);assert.equal(msgs.length,2);assert.equal(msgs[0].result.protocolVersion,'2025-11-25');assert.equal(msgs[1].result.tools.length,2);});
test('ZIP preserves least-privilege and manual autofill never submits',async()=>{const r=await worker.fetch(new Request('https://jobpilot.test/assets/jobpilot-autofill.zip'),{});assert.equal(r.status,200);assert.equal(r.headers.get('content-type'),'application/zip');const files=unzipSync(new Uint8Array(await r.arrayBuffer()));const manifest=JSON.parse(strFromU8(files['manifest.json']));assert.deepEqual(manifest.permissions,['activeTab','scripting','storage']);assert.equal(manifest.host_permissions,undefined);assert.ok(files['popup.js']);const src=strFromU8(files['form.js']);assert(!/\.submit\(|\.requestSubmit\(|\.click\(|fetch\(/.test(src));});
test('form inspector only fills explicitly approved visible blank fields and leaves sensitive answers alone',()=>{
 class FakeInput{constructor(id,label,type='text',value='',extra={}){Object.assign(this,{id,name:id,tagName:'INPUT',type,labels:[{textContent:label}],_value:value,maxLength:200,required:true,...extra});}get value(){return this._value}set value(v){this._value=v}getAttribute(){return null}getClientRects(){return this.hidden?[]:[1]}dispatchEvent(){return true}}
 class FakeTextArea extends FakeInput{}
 const first=new FakeInput('firstName','First name'),email=new FakeInput('email','Email','email'),phone=new FakeInput('phone','Phone','tel','Already present'),visa=new FakeInput('visa','Will you require visa sponsorship?'),dob=new FakeInput('dob','Date of birth'),hidden=new FakeInput('hidden','Full name','text','',{hidden:true}),file=new FakeInput('file','Resume','file');
 const fields=[first,email,phone,visa,dob,hidden,file];Object.assign(globalThis,{document:{querySelectorAll:()=>fields,getElementById:()=>null},location:{href:'https://boards.greenhouse.io/example/jobs/1',hostname:'boards.greenhouse.io',protocol:'https:'},getComputedStyle:()=>({visibility:'visible'}),HTMLInputElement:FakeInput,HTMLTextAreaElement:FakeTextArea});
 try{const scan=portalAction('scan');assert.equal(scan.records.find(x=>x.i===0).key,'firstName');assert.equal(scan.records.find(x=>x.i===1).key,'email');assert.equal(scan.records.find(x=>x.i===2).blank,false);assert.equal(scan.records.find(x=>x.i===3).key,'');assert.equal(scan.records.find(x=>x.i===4).key,'');assert.equal(scan.records.find(x=>x.i===5),undefined);
 const chosen=[0,1,2,3].map(i=>{let x=scan.records.find(r=>r.i===i);return {i,key:x.key,fingerprint:x.fingerprint,value:i===0?'Alex':i===1?'alex@example.test':'no'}});const result=portalAction('fill',chosen,scan.url);assert.equal(result.results.filter(x=>x.status==='Filled').length,2);assert.equal(first.value,'Alex');assert.equal(email.value,'alex@example.test');assert.equal(phone.value,'Already present');assert.equal(visa.value,'');assert.equal(portalAction('fill',chosen,'https://different.test').error,'Application page changed; scan again.');
 }finally{for(const k of ['document','location','getComputedStyle','HTMLInputElement','HTMLTextAreaElement'])delete globalThis[k]}
});
test('Ashby public feed labels posted dates; all professions and auto-queue config supported',()=>{
 let j=normalized({title:'Financial Accountant',id:'abc',descriptionPlain:'Financial statements',location:'Mumbai',applyUrl:'https://jobs.ashbyhq.com/demo/apply',publishedAt:'2026-12-29T00:00:00Z'},'ashby','demo','Demo');assert.equal(j.title,'Financial Accountant');assert.equal(j.dateType,'Published');
 const state=sanitizeState({profile:{desiredRoles:'Financial Accountant'},config:{autoQueue:true,lastAutoQueue:'2026-12-30'},sources:[['ashby','demo','Demo']]});assert.equal(state.profile.desiredRoles,'Financial Accountant');assert(state.config.autoQueue);assert.equal(state.config.lastAutoQueue,'2026-12-30');assert.equal(state.sources[0][0],'ashby');
});
