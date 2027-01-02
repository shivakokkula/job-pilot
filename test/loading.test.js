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

test('workspace loads saved countries and never scans on sign-in even when older autoRefresh is enabled',async()=>{
 const {run}=await client();
 run("user={id:'test',name:'Test'};render=()=>{};flushSave=async()=>{};globalThis.requests=[];request=async(path)=>{requests.push(path);if(path==='/api/state')return {revision:1,state:{config:{sourceVersion:3,autoRefresh:true,searchCountries:['AE','IE'],searchQuery:'Python backend, Node.js',searchVisa:'not-denied'},profile:{}}};if(path==='/api/sources')return [['greenhouse','test','Test']];return {}}");
 await run('loadWorkspace()');
 assert.equal(run("JSON.stringify(filter.countries)"),'["AE","IE"]');assert.equal(run('filter.query'),'Python backend, Node.js');assert.equal(run('filter.visaFilter'),'not-denied');
 assert.equal(run("requests.filter(x=>x.startsWith('/api/board')).length"),0);
 assert.match(run('discover()'),/id="startScan"[^>]*>Search jobs/);
 assert.match(run('discover()'),/data-country="AE" checked/);
 assert.match(run('discover()'),/data-country="IE" checked/);
});
test('country, visa, city, experience and alternative keywords constrain live results; Poland remote does not masquerade as worldwide',async()=>{
 const {run}=await client();
 run(`filter.countries=['AE','IE'];filter.query='Python backend, Node.js';filter.visaFilter='not-denied';filter.expLimit='5';const now=new Date().toISOString();feed=[
 {id:'dubai',title:'Python Backend Engineer',description:'4 years experience',location:'Dubai, United Arab Emirates',date:now,dateType:'Posted'},
 {id:'dublin',title:'Node.js Engineer',description:'Visa sponsorship available. 5 years experience',location:'Dublin, Ireland',date:now,dateType:'Posted'},
 {id:'poland',title:'Python Backend Engineer',description:'We have a globally remote team. This role is remote within Poland only.',location:'Remote, Poland',remote:true,date:now,dateType:'Posted'},
 {id:'london',title:'Python Backend Engineer',description:'4 years experience',location:'London, UK',date:now,dateType:'Posted'},
 {id:'no-visa',title:'Python Backend Engineer',description:'No visa sponsorship',location:'Cork, Ireland',date:now,dateType:'Posted'},
 {id:'senior',title:'Python Backend Engineer',description:'8 years experience',location:'Dubai',date:now,dateType:'Posted'},
 {id:'accountant',title:'Accountant',description:'Bookkeeping',location:'Dubai',date:now,dateType:'Posted'},
 {id:'global',title:'Python Backend Engineer',description:'This role can be done remotely globally',location:'Remote',remote:true,date:now,dateType:'Posted'},
 {id:'belfast',title:'Python Backend Engineer',description:'4 years experience',location:'Belfast, Northern Ireland',date:now,dateType:'Posted'}
 ];`);
 assert.equal(run("JSON.stringify(filtered().map(j=>j.id).sort())"),'["dubai","dublin"]');
 assert.equal(run("classify(feed.find(j=>j.id==='poland')).remoteGlobal"),false);
 run('filter.globalRemote=true');assert.equal(run("JSON.stringify(filtered().map(j=>j.id).sort())"),'["dubai","dublin","global"]');
 run("filter.globalRemote=false;filter.city='Dublin'");assert.equal(run("JSON.stringify(filtered().map(j=>j.id))"),'["dublin"]');
});
