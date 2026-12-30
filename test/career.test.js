import test from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeCareer,starterRoadmap,guidedAnswer,careerContext,callGemini} from '../worker/career.js';
import worker from '../worker/index.js';
import {openDatabase} from '../server.js';
test('starter roadmap produces practical weekly steps within the weekly budget for multiple careers',()=>{
 for(const goal of ['AI Backend Engineer','Accountant','Product designer','Teacher'])for(const weeks of [4,8,12])for(const hours of [1,5,40]){
  const p=starterRoadmap({skills:'Python'}, {goal,weeks,hours});
  assert.equal(new Set(p.tasks.map(t=>t.week)).size,weeks);
  assert(p.tasks.every(t=>t.title&&t.action&&t.deliverable&&!t.done));
  for(let w=1;w<=weeks;w++)assert(p.tasks.filter(t=>t.week===w).reduce((a,t)=>a+t.minutes,0)<=hours*60);
 }
 assert.match(guidedAnswer('Salary negotiation',{},{}),/Compensation guide/);
 assert.match(guidedAnswer('something unrelated',{},{}),/beyond the built-in guide/);
});
test('career state handles malformed or excessive input; context excludes private fields and API keys',()=>{
 const c=sanitizeCareer({goal:'AI Engineer',key:'secret',hours:999,messages:[{role:'admin',text:'bad'},{role:'user',text:'hello'}],plan:{title:'Plan',tasks:[{id:'one',title:'Task',done:true},{id:'one',title:'Duplicate'}]}});
 assert.equal(c.hours,40);assert.equal(c.messages.length,1);assert.equal(c.plan.tasks.length,1);assert(c.plan.tasks[0].done);assert(!('key' in c));
 const ctx=careerContext({name:'private name',email:'private email',phone:'private phone',workHistory:'raw history',skills:'Python'},c);
 assert.equal(ctx.skills,'Python');assert(!JSON.stringify(ctx).includes('private'));assert(!JSON.stringify(ctx).includes('raw history'));
});
test('Gemini adapter uses fixed provider endpoint, opt-in data only, and validates AI plans',async()=>{
 const fakeKey='test-key-1234567890', model='gemini-3.8-flash';
 const context=careerContext({skills:'Python'},sanitizeCareer({goal:'Backend engineer',weeks:4,hours:2}));
 const f=async(url,opt)=>{assert.equal(url,'https://generativelanguage.googleapis.com/v1beta/models/'+model+':generateContent');assert.equal(opt.headers['x-goog-api-key'],fakeKey);assert.equal(opt.redirect,'error');assert(!opt.body.includes(fakeKey));return Response.json({candidates:[{content:{parts:[{text:'Practice building APIs.'}]}}]})};
 assert.equal((await callGemini({key:fakeKey,model,mode:'chat',question:'What should I learn?',context,messages:[]},f)).answer,'Practice building APIs.');
 const tasks=Array.from({length:8},(_,i)=>({week:Math.floor(i/2)+1,title:'Task '+i,action:'Practice and document',deliverable:'Evidence',minutes:60}));
 const r=await callGemini({key:fakeKey,model,mode:'roadmap',context,messages:[]},async()=>Response.json({candidates:[{content:{parts:[{text:JSON.stringify({title:'Career plan',summary:'Plan for you',tasks})}]}}]}));
 assert.equal(r.plan.tasks.length,8);assert.equal(r.plan.source,'ai');
 await assert.rejects(callGemini({key:fakeKey,model:'https://evil.example',mode:'chat'},f),/model ID/);
 await assert.rejects(callGemini({key:fakeKey,model,mode:'chat',context,messages:[]},async()=>new Response('',{status:429})),/limit reached/);
});
test('coach authenticated route works without external model, persists private progress and rejects missing key',async()=>{
 const db=openDatabase(),origin='https://jobpilot.test';
 const invoke=(path,method='GET',data,cookie='')=>worker.fetch(new Request(origin+path,{method,headers:{origin,cookie,'content-type':'application/json','cf-connecting-ip':'192.0.2.10'},...(data===undefined?{}:{body:JSON.stringify(data)})}),{DB:db});
 try{
 assert.equal((await invoke('/api/career/coach','POST',{question:'Switch role?'})).status,401);
 const reg=await invoke('/api/auth/register','POST',{name:'Test',email:'coach@example.invalid',password:'long-testing-password'});
 const cookie=reg.headers.get('set-cookie').split(';')[0];
 const goal={goal:'AI Backend Engineer',weeks:4,hours:5};
 let r=await invoke('/api/career/coach','POST',{mode:'roadmap',career:goal,ai:false},cookie);assert.equal(r.status,200);let {plan}=await r.json();assert.equal(plan.tasks.length,12);plan.tasks[0].done=true;
 r=await invoke('/api/state','PUT',{revision:0,state:{career:{...goal,plan,messages:[{role:'user',text:'Hello'}]}}},cookie);assert.equal(r.status,200);
 const saved=await (await invoke('/api/state','GET',undefined,cookie)).json();assert.equal(saved.state.career.plan.tasks[0].done,true);
 r=await invoke('/api/career/coach','POST',{mode:'chat',career:goal,question:'How can I find jobs abroad?',ai:false},cookie);assert.equal(r.status,200);assert.match((await r.json()).answer,/International job search/);
 assert.equal((await invoke('/api/career/coach','POST',{mode:'chat',career:goal,question:'How can I find jobs abroad?',ai:true},cookie)).status,400);
 }finally{db.close()}
});
