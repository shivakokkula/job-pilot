import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import worker from '../worker/index.js';
import {normalized,SOURCES,smartList,smartDetail,isPublicationDate} from '../worker/jobs.js';
import {openDatabase} from '../server.js';
import {startGmail,finishGmail,sendReviewedEmail,sealToken,unsealToken,sanitizeOutreach,buildMime,disconnectGmail} from '../worker/outreach.js';

test('direct career feeds distinguish original posting, republication, created and updated dates',()=>{
 const dates=new Date(Date.now()-2*86400000).toISOString(), old=new Date(Date.now()-30*86400000).toISOString();
 const g=normalized({id:11,title:'Software Engineer',location:{name:'India'},absolute_url:'https://example.com/job',first_published:old,updated_at:dates},'greenhouse','example','Example');
 assert.equal(g.date,old);assert.equal(g.dateType,'Posted');assert.equal(g.updatedDate,dates);
 const g2=normalized({id:12,title:'Engineer',absolute_url:'https://example.com/job2',updated_at:dates},'greenhouse','example','Example');assert.equal(g2.dateType,'Updated');assert(!isPublicationDate(g2));
 const l=normalized({id:'a',text:'Engineer',applyUrl:'https://jobs.lever.co/test/a/apply',createdAt:Date.now()},'lever','test','Test');assert.equal(l.dateType,'Created');assert(!isPublicationDate(l));
 const a=normalized({id:'a',title:'Engineer',jobUrl:'https://jobs.ashbyhq.com/test/a',publishedAt:dates,workplaceType:'Hybrid',isRemote:true},'ashby','test','Test');assert.equal(a.dateType,'Published');assert(!a.remote);assert(isPublicationDate(a));
 const sr=normalized({id:'100',name:'Engineer',releasedDate:dates,location:{fullLocation:'Mumbai, India'},visibility:'PUBLIC'},'smartrecruiters','BoschGroup','Bosch');assert.equal(sr.dateType,'Released');assert(sr.detailAvailable);assert.equal(sr.url,'https://jobs.smartrecruiters.com/BoschGroup/100');
 assert.equal(normalized({id:'1',name:'Hidden',visibility:'INTERNAL'},'smartrecruiters','t','T'),null);assert(SOURCES.length>=60);
});
test('SmartRecruiters bounded pagination preserves source total and deduplicates India sample; details on demand',async()=>{
 const mock=globalThis.fetch;let calls=[];try{globalThis.fetch=async url=>{calls.push(url);const original=new URL(url);assert.equal(original.hostname,'api.smartrecruiters.com');if(original.pathname.endsWith('/100'))return Response.json({id:'100',name:'Engineer',visibility:'PUBLIC',releasedDate:new Date().toISOString(),postingUrl:'https://jobs.smartrecruiters.com/BoschGroup/100',jobAd:{sections:{jobDescription:{text:'<p>Python API</p>'},qualifications:{text:'PostgreSQL'}}}});let i=Number(original.searchParams.get('offset'));return Response.json({totalFound:1000,content:[{id:original.searchParams.get('country')?'india':'a'+i,name:'Role'}]})};
 const result=await smartList('BoschGroup');assert.equal(result.total,1000);assert.equal(result.raw.length,4);assert(result.partial);assert(calls.some(x=>x.includes('country=in')));
 const detail=await smartDetail('BoschGroup','100');assert.match(detail.description,/Python API PostgreSQL/);assert(!detail.detailAvailable);await assert.rejects(smartDetail('../../evil','100'),/Invalid/);
 }finally{globalThis.fetch=mock}
});
test('browser default 7-day filter excludes old updated and creation-only dates, prioritizes 24h',async()=>{
 const html=await (await worker.fetch(new Request('https://jobpilot.test/'),{})).text();
 const script=html.match(/<script(?: [^>]*)?>([\s\S]*?)<\/script>/)[1].replace(/\ninit\(\);setInterval\([^\n]+\);/,'');
 const ctx=vm.createContext({document:{addEventListener(){},getElementById(){return null}},window:{addEventListener(){}},setInterval(){},Date,console});
 vm.runInContext(script,ctx);assert.equal(vm.runInContext("filter.age",ctx),'posted:7');
 const now=Date.now();ctx.now=now;ctx.jobs=[{id:'today',dateType:'Posted',date:new Date(now-1000).toISOString()},{id:'week',dateType:'Published',date:new Date(now-3*86400000).toISOString()},{id:'old',dateType:'Posted',date:new Date(now-12*86400000).toISOString(),updatedDate:new Date(now-1000).toISOString()},{id:'created',dateType:'Created',date:new Date(now-1000).toISOString()},{id:'unknown',dateType:'',date:null}];
 assert.equal(vm.runInContext("jobs.filter(j=>dateMatches(j,'posted:7',now)).map(j=>j.id).join(',')",ctx),'today,week');
 assert.equal(vm.runInContext("jobs.filter(j=>dateMatches(j,'older:30',now)).map(j=>j.id).join(',')",ctx),'old');
 assert.equal(vm.runInContext("jobs.filter(j=>dateMatches(j,'unconfirmed',now)).map(j=>j.id).join(',')",ctx),'created,unknown');
 assert(vm.runInContext("freshnessRank(jobs[0],now)<freshnessRank(jobs[1],now)",ctx));
 assert.match(html,/Connect LinkedIn/);assert.match(html,/Connect Gmail/);
});
test('Gmail OAuth uses single-use bound state, PKCE, send-only scope, encrypted refresh token and dedup',async()=>{
 const db=openDatabase();const env={DB:db,GMAIL_CLIENT_ID:'synthetic-client',GMAIL_CLIENT_SECRET:'synthetic-client-secret',GMAIL_TOKEN_SECRET:'synthetic-encryption-secret-for-tests-only'};
 const origin='https://jobpilot.test';const user='qa';
 db.sqlite.prepare('INSERT INTO users(id,email,display_name,password_hash,password_salt,created_at) VALUES(?,?,?,?,?,?)').run(user,'qa@example.invalid','QA','hash','salt',Date.now());
 try{
 const url=new URL(await startGmail(env,user,origin));assert.equal(url.origin,'https://accounts.google.com');assert.equal(url.searchParams.get('scope'),'https://www.googleapis.com/auth/gmail.send');assert.equal(url.searchParams.get('code_challenge_method'),'S256');
 const state=url.searchParams.get('state');
 const fake=async(url,opt)=>{assert.equal(url,'https://oauth2.googleapis.com/token');assert.equal(opt.body.get('grant_type'),'authorization_code');assert(opt.body.get('code_verifier'));return Response.json({refresh_token:'synthetic-refresh-token',scope:'https://www.googleapis.com/auth/gmail.send'})};
 await finishGmail(env,user,origin,state,'fake-code',fake);
 await assert.rejects(finishGmail(env,user,origin,state,'fake-code',fake),/expired or already used/);
 const stored=db.sqlite.prepare('SELECT encrypted_token FROM gmail_connections WHERE user_id=?').get(user);assert(!stored.encrypted_token.includes('synthetic-refresh-token'));
 assert.equal(await unsealToken(env.GMAIL_TOKEN_SECRET,user,stored.encrypted_token),'synthetic-refresh-token');await assert.rejects(unsealToken(env.GMAIL_TOKEN_SECRET,'other',stored.encrypted_token));
 let sends=0;const transport=async(url,opt)=>{if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'fake-access'});assert.equal(url,'https://gmail.googleapis.com/gmail/v1/users/me/messages/send');assert.equal(opt.headers.authorization,'Bearer fake-access');assert(JSON.parse(opt.body).raw);sends++;return Response.json({id:'fake-message-id'})};
 const data={jobId:'gh:job',recipient:'person@example.invalid',subject:'Referral request',message:'A reviewed personalized note',reviewed:true};
 await assert.rejects(sendReviewedEmail(env,user,{...data,reviewed:false},transport),/review/);
 let first=await sendReviewedEmail(env,user,data,transport);assert.equal(first.status,'Sent');
 let repeat=await sendReviewedEmail(env,user,data,transport);assert(repeat.duplicate);assert.equal(sends,1);
 let uncertain=await sendReviewedEmail(env,user,{...data,jobId:'job2'},async(url)=>{if(url.includes('oauth2.googleapis.com'))return Response.json({access_token:'fake-access'});throw Error('network')});assert.equal(uncertain.status,'Unknown');
 assert.equal((await sendReviewedEmail(env,user,{...data,jobId:'job2'},transport)).status,'Unknown');assert.equal(sends,1);
 assert(await disconnectGmail(env,user,async()=>new Response('',{status:200})));assert.equal(db.sqlite.prepare('SELECT COUNT(*) AS n FROM gmail_connections').get().n,0);
 assert.throws(()=>buildMime('bad\r\nBcc: test@example.com','Hello','msg'),/Invalid/);
 assert.equal(sanitizeOutreach([{id:'one',jobId:'1',company:'A',title:'Role',channel:'email',recipient:'a@example.invalid',message:'Hi',status:'Draft',secret:'discard'}])[0].secret,undefined);
 }finally{db.close()}
});

test('SmartRecruiters selected country sampling requests UAE and Ireland only, not default India',async()=>{
 const mock=globalThis.fetch,calls=[];
 try{globalThis.fetch=async url=>{const p=new URL(url);calls.push(p.searchParams.get('country'));return Response.json({totalFound:900,content:[{id:(p.searchParams.get('country')||'global')+p.searchParams.get('offset')}]})};
  const result=await smartList('DeliveryHero',['AE','IE','invalid']);
  assert(calls.includes('ae'));assert(calls.includes('ie'));assert(!calls.includes('in'));assert(!calls.includes('invalid'));assert(result.partial);
 }finally{globalThis.fetch=mock}
});
