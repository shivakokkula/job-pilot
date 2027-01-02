import {lookupJobContacts,scrapeJobContacts} from './job-contacts.js';
import {sanitizeOutreach,gmailConfigured,startGmail,finishGmail,disconnectGmail,sendReviewedEmail} from './outreach.js';
import {PROVIDERS,MAX_SOURCES,smartDetail} from './jobs.js';
import {sanitizeCareer,careerContext,starterRoadmap,guidedAnswer,callGemini,DEFAULT_MODEL} from './career.js';
const enc = new TextEncoder();
const COOKIE = '__Host-jobpilot';
const DAY=86400000;
export const headers = {'cache-control':'no-store','x-content-type-options':'nosniff','referrer-policy':'strict-origin-when-cross-origin','x-frame-options':'DENY','permissions-policy':'camera=(), microphone=(), geolocation=()'};
export const json=(data,status=200,extra={})=>new Response(JSON.stringify(data),{status,headers:{...headers,'content-type':'application/json; charset=utf-8',...extra}});
const str=(v,max=300)=>typeof v==='string'?v.trim().slice(0,max):'';
const hex=buf=>[...new Uint8Array(buf)].map(x=>x.toString(16).padStart(2,'0')).join('');
const random=(n=32)=>hex(crypto.getRandomValues(new Uint8Array(n)));
const sha=async s=>hex(await crypto.subtle.digest('SHA-256',enc.encode(s)));
const fromHex=s=>Uint8Array.from(s.match(/.{2}/g).map(x=>parseInt(x,16)));
const derive=async(password,salt)=>{
 const key=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);
 return hex(await crypto.subtle.deriveBits({name:'PBKDF2',salt:fromHex(salt),iterations:100000,hash:'SHA-256'},key,256));
};
const equal=(a,b)=>{if(typeof a!=='string'||typeof b!=='string'||a.length!==b.length)return false;let n=0;for(let i=0;i<a.length;i++)n|=a.charCodeAt(i)^b.charCodeAt(i);return n===0};
const cookie=(token,secure=true,expires=7*DAY)=> (secure?COOKIE:'jobpilot_dev')+'='+token+'; Path=/; HttpOnly; SameSite=Lax; '+(secure?'Secure; ':'')+'Max-Age='+Math.floor(expires/1000);
const isSecure=req=>new URL(req.url).protocol==='https:';
const tokenFor=req=>{const name=isSecure(req)?COOKIE:'jobpilot_dev';return (req.headers.get('cookie')||'').split(';').map(x=>x.trim()).find(x=>x.startsWith(name+'='))?.slice(name.length+1)||''};
const safeUrl=v=>{try{const u=new URL(v);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
const emailValid=v=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)&&v.length<=254;
async function body(req,max=1000000){const len=Number(req.headers.get('content-length')||0);if(len>max)throw new Error('Request too large');if(!req.headers.get('content-type')?.toLowerCase().includes('application/json'))throw new Error('Expected JSON');const reader=req.body?.getReader();if(!reader)throw new Error('JSON body required');const chunks=[];let size=0;while(true){let {value,done}=await reader.read();if(done)break;size+=value.length;if(size>max){await reader.cancel();throw new Error('Request too large')}chunks.push(value)}const all=new Uint8Array(size);let offset=0;for(const c of chunks){all.set(c,offset);offset+=c.length}const data=JSON.parse(new TextDecoder().decode(all));if(!data||typeof data!=='object'||Array.isArray(data))throw new Error('Object required');return data}
const query=(db,sql,...v)=>db.prepare(sql).bind(...v);
const run=(db,s,...v)=>query(db,s,...v).run();
const first=(db,s,...v)=>query(db,s,...v).first();
export async function limit(db,key,count,window){const b=Math.floor(Date.now()/window);const k=await sha(key);const row=await first(db,'INSERT INTO rate_limits(key,bucket,hits) VALUES(?,?,1) ON CONFLICT(key) DO UPDATE SET hits=CASE WHEN bucket=excluded.bucket THEN hits+1 ELSE 1 END,bucket=excluded.bucket RETURNING hits',k,b);return row.hits<=count}
async function session(req,db){const t=tokenFor(req);if(!/^[a-f0-9]{64}$/.test(t))return null;return first(db,'SELECT u.id,u.email,u.display_name FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=? AND s.expires_at>?',await sha(t),Date.now())}
async function sessionResponse(req,db,user,status=200){const t=random();await run(db,'DELETE FROM sessions WHERE user_id=? AND expires_at<=?',user.id,Date.now());await run(db,'INSERT INTO sessions (token_hash,user_id,expires_at) VALUES (?,?,?)',await sha(t),user.id,Date.now()+7*DAY);return json({user:{id:user.id,name:user.display_name,email:user.email}},status,{'set-cookie':cookie(t,isSecure(req))})}
const profileKeys=['name','email','phone','experience','skills','target','notice','currentLocation','preferred','targetRegions','summary','linkedin','github','portfolio','visa','currentTitle','currentEmployer','workHistory','education','certifications','projects','languages','desiredRoles'];
const statuses=['Shortlisted','Applied','Recruiter reply','Interview','Offer','Rejected','Withdrawn'];
const jobKeys=['id','company','title','location','description','date','dateType','updatedDate','department','salary','provider','status','added','applied','followup','notes','recruiter','deadline','interviewDate','expectedSalary','priority','source','contact'];
export function sanitizeState(data){const p={};for(const k of profileKeys)p[k]=str(data.profile?.[k],k==='workHistory'?10000:['education','projects'].includes(k)?5000:['summary','certifications'].includes(k)?3000:k==='skills'?1600:k==='languages'?1000:500);const tracked=[];const seen=new Set();for(const t of Array.isArray(data.tracked)?data.tracked.slice(0,250):[]){if(!t||typeof t!=='object')continue;const j={};for(const k of jobKeys)j[k]=str(t[k],k==='description'?2200:k==='notes'?4000:500);j.url=safeUrl(t.url);j.remote=!!t.remote;j.unverified=!!t.unverified;if(!j.id||!j.title||!j.company||seen.has(j.id)||j.url&&seen.has(j.url))continue;seen.add(j.id);if(j.url)seen.add(j.url);j.status=statuses.includes(j.status)?j.status:'Shortlisted';tracked.push(j)}const sources=Array.isArray(data.sources)?data.sources.filter(s=>Array.isArray(s)&&PROVIDERS.includes(s[0])&&/^[a-z0-9][a-z0-9_-]{0,70}$/i.test(s[1])).slice(0,MAX_SOURCES).map(s=>[s[0],s[0]==='smartrecruiters'?s[1]:s[1].toLowerCase(),str(s[2],90)||s[1]]):null;const config={sourceVersion:[2,3].includes(data.config?.sourceVersion)?data.config.sourceVersion:1,age:['all','posted:1','posted:7','first:7','older:30','unconfirmed','updated:7','updated:30'].includes(data.config?.age)?data.config.age:'posted:7',firecrawl:!!data.config?.firecrawl,autoRefresh:!!data.config?.autoRefresh,autoQueue:!!data.config?.autoQueue,lastAutoQueue:/^\d{4}-\d{2}-\d{2}$/.test(data.config?.lastAutoQueue||'')?data.config.lastAutoQueue:'',region:['eligible','india','remote','remote-all','visa','abroad','all'].includes(data.config?.region)?data.config.region:'all',searchCountries:[...new Set((Array.isArray(data.config?.searchCountries)?data.config.searchCountries:[]).filter(x=>['AE','IE','IN','GB','DE','NL','US','CA','AU','SG','JP','SA'].includes(x)))].slice(0,6),searchQuery:str(data.config?.searchQuery,250),searchCity:str(data.config?.searchCity,150),searchGlobalRemote:!!data.config?.searchGlobalRemote,searchVisa:['any','not-denied','available'].includes(data.config?.searchVisa)?data.config.searchVisa:'any',searchWorkMode:['any','remote','hybrid','onsite'].includes(data.config?.searchWorkMode)?data.config.searchWorkMode:'any',searchExp:['any','3','5','7'].includes(data.config?.searchExp)?data.config.searchExp:'any',searchMin:['0','35','50','65','80'].includes(data.config?.searchMin)?data.config.searchMin:'0',searchSort:data.config?.searchSort==='score'?'score':'recent'};return {profile:p,tracked,sources,config,career:sanitizeCareer(data.career),outreach:sanitizeOutreach(data.outreach)}}
export async function firecrawlSearch({query:q,key},env){const apikey=str(key,260)||env.FIRECRAWL_API_KEY||'';if(!/^fc-[A-Za-z0-9_-]{8,240}$/.test(apikey))return json({error:'Enter your own Firecrawl API key. It is sent only to Firecrawl and is never stored.'},400);const queryText=str(q,200);if(queryText.length<3)return json({error:'Enter a role or search query.'},400);const r=await fetch('https://api.firecrawl.dev/v2/search',{method:'POST',headers:{authorization:'Bearer '+apikey,'content-type':'application/json'},body:JSON.stringify({query:queryText+' job opening career application',sources:['web'],limit:10,tbs:'qdr:m',scrapeOptions:{formats:['markdown'],onlyMainContent:true}}),signal:AbortSignal.timeout(25000)});if(!r.ok)return json({error:r.status===401?'Firecrawl rejected your key.':r.status===402?'Firecrawl credits unavailable.':r.status===429?'Firecrawl rate limit reached.':'Firecrawl request failed ('+r.status+').' },502);const d=await r.json();const list=Array.isArray(d.data)?d.data:d.data?.web||[];const jobs=[];for(const item of list){const url=safeUrl(item.url||item.metadata?.sourceURL);const title=str(item.title||item.metadata?.title,300);if(!url||!title||!/job|career|position|engineer|developer|hiring|apply|workday|greenhouse|lever|ashby|recruit/i.test(title+' '+url))continue;const desc=str(item.markdown||item.description,7500);if(/(?:this job|this position|this posting|applications?) (?:is |are |has been |have been )?(?:closed|no longer accepting|no longer available|filled|expired)/i.test(desc))continue;let host=new URL(url).hostname.replace(/^www\./,'');jobs.push({id:'web:'+await sha(url),company:host,title,location:'Check posting',description:desc,url,date:null,dateType:'',remote:false,department:'',salary:'',provider:'firecrawl',unverified:true})}return json({jobs,total:jobs.length})}
export async function handleApi(req,env,services){
 const path=new URL(req.url).pathname, method=req.method, db=env.DB;
 if(path==='/api/health'&&method==='GET'){try{await first(db,'SELECT 1 AS ok');return json({status:'ok'})}catch{return json({status:'unavailable'},503)}}
 if(!db)return json({error:'Database is not configured'},503);
 if(!['GET','POST','PUT','DELETE'].includes(method))return json({error:'Method not allowed'},405);
 if(method!=='GET'){const origin=req.headers.get('origin');if(origin!==new URL(req.url).origin)return json({error:'Invalid request origin'},403)}
 const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-jobpilot-client-ip')||'unknown';
 try {
 if(path==='/api/auth/register'&&method==='POST'){
  if(!await limit(db,'reg:'+ip,8,DAY))return json({error:'Too many registration attempts. Try tomorrow.'},429);
  const d=await body(req,5000), email=str(d.email,254).toLowerCase(),name=str(d.name,100),password=typeof d.password==='string'?d.password:'';
  if(!emailValid(email)||!name||password.length<12||password.length>128)return json({error:'Use a valid email, name, and a password of 12–128 characters.'},400);
  const existing=await first(db,'SELECT id FROM users WHERE email=?',email);if(existing)return json({error:'Account already exists. Sign in instead.'},409);
  const id=crypto.randomUUID(),salt=random(16),hash=await derive(password,salt);
  try{await run(db,'INSERT INTO users (id,email,display_name,password_hash,password_salt,created_at) VALUES (?,?,?,?,?,?)',id,email,name,hash,salt,Date.now())}catch(e){if(await first(db,'SELECT id FROM users WHERE email=?',email))return json({error:'Account already exists. Sign in instead.'},409);throw e}
  return sessionResponse(req,db,{id,email,display_name:name},201);
 }
 if(path==='/api/auth/login'&&method==='POST'){
  const d=await body(req,5000),email=str(d.email,254).toLowerCase(),password=typeof d.password==='string'?d.password:'';
  if(!await limit(db,'login-ip:'+ip,30,3600000)||!await limit(db,'login-email:'+email,12,3600000))return json({error:'Too many sign-in attempts. Try again later.'},429);
  if(!emailValid(email)||password.length>128)return json({error:'Invalid email or password'},401);
  let u=await first(db,'SELECT * FROM users WHERE email=?',email);let computed=await derive(password,u?.password_salt||'0123456789abcdef0123456789abcdef');if(!u||!equal(computed,u.password_hash))return json({error:'Invalid email or password'},401);
  return sessionResponse(req,db,u);
 }
 const u=await session(req,db);
 if(path==='/api/auth/session'&&method==='GET')return json({user:u?{id:u.id,name:u.display_name,email:u.email}:null});
 if(!u)return json({error:'Sign in to continue'},401);
 if(path==='/api/gmail/status'&&method==='GET'){
  const configured=gmailConfigured(env);const row=configured?await first(db,'SELECT user_id FROM gmail_connections WHERE user_id=?',u.id):null;
  return json({configured,connected:!!row});
 }
 if(path==='/api/gmail/connect'&&method==='POST'){
  if(!gmailConfigured(env))return json({error:'Gmail connection requires deployment OAuth credentials.'},503);
  if(!await limit(db,'gmail-connect:'+u.id,4,3600000))return json({error:'Too many connection attempts.'},429);
  return json({url:await startGmail(env,u.id,new URL(req.url).origin)});
 }
 if(path==='/api/gmail/callback'&&method==='GET'){
  const url=new URL(req.url);
  try{await finishGmail(env,u.id,url.origin,url.searchParams.get('state'),url.searchParams.get('code'));return new Response(null,{status:303,headers:{...headers,location:'/?gmail=connected'}})}catch{return new Response(null,{status:303,headers:{...headers,location:'/?gmail=failed'}})}
 }
 if(path==='/api/gmail/disconnect'&&method==='POST'){
  return json({ok:true,revoked:await disconnectGmail(env,u.id)});
 }
 if(path==='/api/gmail/send'&&method==='POST'){
  if(!await limit(db,'gmail-send-hour:'+u.id,3,3600000)||!await limit(db,'gmail-send-day:'+u.id,10,DAY))return json({error:'Referral sending limit reached. Focus on relevant personalized outreach.'},429);
  const d=await body(req,18000);try{return json(await sendReviewedEmail(env,u.id,d))}catch(e){return json({error:str(e.message,200)},400)}
 }
 if(path==='/api/auth/logout'&&method==='POST'){await run(db,'DELETE FROM sessions WHERE token_hash=?',await sha(tokenFor(req)));return json({ok:true},200,{'set-cookie':cookie('',isSecure(req),0)})}
 if(path==='/api/auth/password'&&method==='POST'){
  if(!await limit(db,'password:'+u.id,8,3600000))return json({error:'Too many attempts'},429);
  const d=await body(req,5000),current=typeof d.current==='string'?d.current:'',next=typeof d.password==='string'?d.password:'';
  if(current.length>128||next.length<12||next.length>128)return json({error:'New password must contain 12–128 characters.'},400);
  const record=await first(db,'SELECT password_hash,password_salt FROM users WHERE id=?',u.id);if(!equal(await derive(current,record.password_salt),record.password_hash))return json({error:'Current password is incorrect'},403);
  const salt=random(16);await run(db,'UPDATE users SET password_hash=?,password_salt=? WHERE id=?',await derive(next,salt),salt,u.id);await run(db,'DELETE FROM sessions WHERE user_id=?',u.id);return sessionResponse(req,db,u);
 }
 if(path==='/api/auth/delete'&&method==='POST'){
  const d=await body(req,5000),password=typeof d.password==='string'?d.password:'';if(password.length>128||!await limit(db,'delete:'+u.id,6,DAY))return json({error:'Invalid request'},400);
  const record=await first(db,'SELECT password_hash,password_salt FROM users WHERE id=?',u.id);if(!equal(await derive(password,record.password_salt),record.password_hash))return json({error:'Incorrect password'},403);
  if(gmailConfigured(env))await disconnectGmail(env,u.id);await db.batch([query(db,'DELETE FROM sessions WHERE user_id=?',u.id),query(db,'DELETE FROM workspaces WHERE user_id=?',u.id),query(db,'DELETE FROM users WHERE id=?',u.id)]);return json({ok:true},200,{'set-cookie':cookie('',isSecure(req),0)});
 }
 if(path==='/api/state'&&method==='GET'){const r=await first(db,'SELECT state,revision FROM workspaces WHERE user_id=?',u.id);return json({state:r?JSON.parse(r.state):null,revision:r?.revision||0})}
 if(path==='/api/state'&&method==='PUT'){
  const d=await body(req,2000000);if(!Number.isSafeInteger(d.revision)||d.revision<0||!d.state||typeof d.state!=='object')return json({error:'Invalid state revision'},400);
  const state=sanitizeState(d.state);const raw=JSON.stringify(state);
  const r=await first(db,'INSERT INTO workspaces (user_id,state,revision,updated_at) SELECT ?,?,1,? WHERE ?=0 OR EXISTS(SELECT 1 FROM workspaces WHERE user_id=?) ON CONFLICT(user_id) DO UPDATE SET state=excluded.state,revision=workspaces.revision+1,updated_at=excluded.updated_at WHERE workspaces.revision=? RETURNING revision',u.id,raw,Date.now(),d.revision,u.id,d.revision);
  if(!r)return json({error:'Workspace changed in another session. Export current changes and reload before editing again.'},409);
  return json({revision:r.revision});
 }
 if(path==='/api/career/status'&&method==='GET')return json({configured:!!env.GEMINI_API_KEY,model:env.GEMINI_MODEL||DEFAULT_MODEL});
 if(path==='/api/career/coach'&&method==='POST'){
  if(!await limit(db,'coach:'+u.id,40,3600000))return json({error:'Hourly career coach limit reached.'},429);
  const d=await body(req,85000),mode=d.mode==='roadmap'?'roadmap':'chat',career=sanitizeCareer(d.career),question=str(d.question,2500);
  if(mode==='chat'&&!question)return json({error:'Enter a career question.'},400);
  if(mode==='roadmap'&&!career.goal)return json({error:'Enter a career goal.'},400);
  const row=await first(db,'SELECT state FROM workspaces WHERE user_id=?',u.id),profile=row?JSON.parse(row.state).profile||{}:{};
  if(d.ai!==true)return json(mode==='roadmap'?{plan:starterRoadmap(profile,career),source:'starter'}:{answer:guidedAnswer(question,profile,career),source:'guide'});
  const personalKey=str(d.key,180),key=personalKey||env.GEMINI_API_KEY;
  if(!key)return json({error:'Connect your Gemini API key or use the built-in guide.'},400);
  if(!personalKey&&!await limit(db,'coach-hosted-global',100,DAY))return json({error:'Daily hosted AI quota reached. Use your own key or the guide.'},429);
  if(!await limit(db,'coach-ai:'+u.id,20,DAY))return json({error:'Daily AI coach limit reached. The built-in guide is still available.'},429);
  try{return json(await callGemini({key,model:personalKey?(str(d.model,90)||DEFAULT_MODEL):(env.GEMINI_MODEL||DEFAULT_MODEL),mode,question,context:careerContext(profile,career),messages:career.messages.slice(-8).map(m=>({role:m.role,text:m.text}))}))}catch(e){return json({error:str(e.message,200)||'AI request failed'},502)}
 }
 if(path==='/api/sources'&&method==='GET')return json(services.sources);
 if(path==='/api/board'&&method==='GET'){
  if(!await limit(db,'board:'+u.id,320,3600000))return json({error:'Hourly board refresh limit reached'},429);
  const url=new URL(req.url);const p=url.searchParams.get('provider'),t=url.searchParams.get('token'),c=str(url.searchParams.get('company')||t,90);
  try{return json(await services.scanBoard(p,t,c, (url.searchParams.get('countries')||'').split(',').filter(x=>['AE','IE','IN','GB','DE','NL','US','CA','AU','SG','JP','SA'].includes(x)).slice(0,6)))}catch(e){return json({error:str(e.message,150)||'Feed unavailable'},502)}
 }
 if(path==='/api/smart-detail'&&method==='GET'){
  if(!await limit(db,'detail:'+u.id,60,3600000))return json({error:'Hourly detail limit reached'},429);
  const u=new URL(req.url);try{return json(await smartDetail(u.searchParams.get('token')||'',u.searchParams.get('id')||''))}catch(e){return json({error:str(e.message,160)},502)}
 }
 if(path==='/api/job-contacts'&&method==='POST'){
  if(!await limit(db,'job-contacts:'+u.id,20,3600000))return json({error:'Hourly contact lookup limit reached.'},429);
  const d=await body(req,8000);
  try{return json(await lookupJobContacts(str(d.provider,30),str(d.token,80),str(d.posting,1200)))}catch(e){return json({error:str(e.message,200)},502)}
 }
 if(path==='/api/page-contacts'&&method==='POST'){
  const row=await first(db,'SELECT state FROM workspaces WHERE user_id=?',u.id);
  if(!row||!JSON.parse(row.state)?.config?.firecrawl)return json({error:'Enable optional Firecrawl in Live sources first.'},403);
  if(!await limit(db,'page-contacts:'+u.id,8,DAY))return json({error:'Daily public-page lookup limit reached.'},429);
  const d=await body(req,8000);
  if(d.reviewed!==true)return json({error:'Confirm the public page lookup and possible Firecrawl credit usage.'},400);
  try{return json(await scrapeJobContacts({url:str(d.url,3000),key:str(d.key,260)||env.FIRECRAWL_API_KEY}))}catch(e){return json({error:str(e.message,200)},502)}
 }
 if(path==='/api/web-search'&&method==='POST'){
  const row=await first(db,'SELECT state FROM workspaces WHERE user_id=?',u.id);if(!row||!JSON.parse(row.state)?.config?.firecrawl)return json({error:'Enable Firecrawl in Live sources first.'},403);
  if(!await limit(db,'web:'+u.id,12,DAY))return json({error:'Daily web search limit reached'},429);
  const d=await body(req,5000);return await firecrawlSearch(d,env);
 }
 return json({error:'Not found'},404);
 }catch(e){if(/Request too large|Expected JSON|JSON body|required|Object required|Unexpected token|JSON at position|JSON input/i.test(e.message||''))return json({error:'Invalid or oversized request'},400);return json({error:'Request could not be completed. Try again.'},500)}
}
