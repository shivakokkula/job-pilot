import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../worker/index.js';

async function client(){
 const html=await (await worker.fetch(new Request('https://jobpilot.test/'),{})).text();
 const script=html.match(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);setInterval\([^\n]+\);/,'');
 const nodes=new Map();
 function node(id){if(!nodes.has(id)){const classes=new Set();nodes.set(id,{textContent:'',innerHTML:'',value:'',hidden:false,disabled:false,style:{},classList:{add:k=>classes.add(k),remove:k=>classes.delete(k),toggle:(k,v)=>v?classes.add(k):classes.delete(k),contains:k=>classes.has(k)},setAttribute(k,v){this[k]=v},removeAttribute(k){delete this[k]},insertAdjacentHTML(){},querySelector(){return node('button')},remove(){}})}return nodes.get(id)}
 const context=vm.createContext({document:{getElementById:node,querySelector:()=>null,querySelectorAll:()=>[],addEventListener(){}},window:{addEventListener(){}},setTimeout:()=>0,clearTimeout:()=>{},setInterval:()=>0,console,AbortController,Date,confirm:()=>true});
 vm.runInContext(script,context);return {html,context,run:code=>vm.runInContext(code,context),node};
}
test('initial workspace, loading skeletons and busy button markup remain visible while awaiting jobs',async()=>{
 const {html,run}=await client();
 assert.match(html,/boot-loading.*Opening JobPilot/s);assert.match(html,/prefers-reduced-motion/);
 let state=run("user={id:'test',name:'Test'};running=true;totalSources=23;completed=0;discover()");
 assert.match(state,/aria-busy="true"/);assert.match(state,/Searching company boards/);assert.match(state,/role="progressbar"/);assert.match(state,/matching roles so far/);assert.doesNotMatch(state,/No jobs loaded yet/);
 state=run("sourcesPage()");assert.match(state,/Checking 0 of 23 company feeds/);assert.match(state,/<progress/);
 state=run("config.firecrawl=true;webBusy=true;webPage()");assert.match(state,/Finding job leads with Firecrawl/);
 state=run("running=false;webBusy=false;discover()");assert.match(state,/No jobs loaded yet/);assert.doesNotMatch(state,/Searching company boards/);
});
test('task feedback shows accurate progress, overlapping action priority and clears on success',async()=>{
 const {run,node}=await client();
 run("globalThis.scanId=taskStart('scan','Finding live jobs','0 of 23 checked',0)");
 assert.equal(node('activityLabel').textContent,'Finding live jobs');assert.equal(node('activityProgress').value,0);assert(!node('activityDock').classList.contains('hidden'));
 run("taskUpdate('scan',scanId,'Finding live jobs','7 of 23',30)");
 assert.equal(node('activityProgress').value,30);
 run("globalThis.saveId=taskStart('save','Saving changes','Syncing workspace')");
 assert.equal(node('activityLabel').textContent,'Saving changes');assert.equal(node('activityProgress').hidden,true);assert.match(node('activityDetail').textContent,/1 other task/);
 run("taskEnd('save',saveId)");assert.equal(node('activityLabel').textContent,'Finding live jobs');
 run("taskEnd('scan',scanId)");assert(node('activityDock').classList.contains('hidden'));
});
test('slow and failed board requests show a loader, count completed feeds and always clear',async()=>{
 const {run,node}=await client();
 let resolveA,rejectB;
 const a=new Promise(r=>resolveA=r),b=new Promise((_,r)=>rejectB=r);
 run("user={id:'test'};active='profile';sources=[['greenhouse','one','One'],['lever','two','Two']];render=()=>{};toast=()=>{}");
 // Deferred mock transport, not actual employer calls.
 const ctx=run("globalThis");
 ctx.mockA=a;ctx.mockB=b;
 run("request=path=>path.includes('token=one')?mockA:mockB");
 const scan=run("scan()");
 assert.equal(node('activityLabel').textContent,'Finding live jobs');assert.equal(node('activityProgress').value,0);
 resolveA({jobs:[{id:'x',title:'Engineer',description:'',location:'India',url:'https://example.com'}],total:1});
 await new Promise(r=>setImmediate(r));
 assert.equal(node('activityProgress').value,50);assert.match(node('activityDetail').textContent,/1 of 2/);
 rejectB(Error('Network timeout'));await scan;
 assert(node('activityDock').classList.contains('hidden'));assert.equal(run("running"),false);assert.equal(run("feed.length"),1);assert.equal(run("scanInfo['lever:two'].ok"),false);
});
