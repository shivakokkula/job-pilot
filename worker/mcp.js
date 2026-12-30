import {SOURCES,scanBoard,isPublicationDate} from './jobs.js';
import {json,limit} from './api.js';
const info={name:'jobpilot',version:'2.2.0'};
export const toolDefinitions=[
 {name:'list_job_sources',title:'List company career feeds',description:'List verified configured public employer boards. Source IDs are provider:slug. Actual provider availability varies.',inputSchema:{type:'object',properties:{},additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true}},
 {name:'search_live_jobs',title:'Find current company job openings',description:'Search currently published employer career boards using role/location keywords and optional posting freshness. Returns real direct application links, never submits applications. Use list_job_sources to choose up to eight boards. Publication dates are distinct from update/creation dates; Ashby can show republication. Defaults to the last seven days.',inputSchema:{type:'object',properties:{query:{type:'string',description:'Role or job keyword, e.g. backend engineer',maxLength:120},location:{type:'string',description:'Location substring, e.g. India or remote',maxLength:80},source_ids:{type:'array',items:{type:'string'},maxItems:8,description:'Optional board IDs from list_job_sources'},posted_within_days:{type:'integer',minimum:1,maximum:90,description:'Freshness cutoff in days (defaults to 7)'},include_updated:{type:'boolean',description:'Also include recent update/creation dates, which are not confirmed postings'},limit:{type:'integer',minimum:1,maximum:30}},required:['query'],additionalProperties:false},annotations:{readOnlyHint:true,destructiveHint:false,openWorldHint:true}}
];
const content=(data,isError=false)=>({content:[{type:'text',text:JSON.stringify(data)}],...(isError?{isError:true}:{})});
const short=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
const defaultIds=['greenhouse:stripe','greenhouse:databricks','greenhouse:rubrik','greenhouse:inmobi','greenhouse:harnessinc','greenhouse:groww','ashby:openai','smartrecruiters:BoschGroup'];
export async function runMcpTool(name,args={},services={sources:SOURCES,scanBoard}){
 if(name==='list_job_sources')return content({sources:services.sources.map(([provider,slug,company])=>({id:provider+':'+slug,company,provider}))});
 if(name!=='search_live_jobs')return content({error:'Unknown tool'},true);
 const query=short(args.query,120).toLowerCase();if(query.length<2)return content({error:'Enter role or keyword, at least two characters.'},true);
 const loc=short(args.location,80).toLowerCase(),cutoff=Number.isInteger(args.posted_within_days)&&args.posted_within_days>=1&&args.posted_within_days<=90?Date.now()-args.posted_within_days*86400000:Date.now()-7*86400000;
 const ids=Array.isArray(args.source_ids)&&args.source_ids.length?args.source_ids.slice(0,8):defaultIds;const boards=services.sources.filter(b=>ids.includes(b[0]+':'+b[1]));
 if(!boards.length)return content({error:'No recognized board IDs; call list_job_sources first.'},true);
 const successes=[],failures=[];let jobs=[];
 await Promise.all(boards.map(async ([p,t,c])=>{try{const d=await services.scanBoard(p,t,c);jobs.push(...d.jobs);successes.push({company:c,checkedAt:d.checkedAt,count:d.jobs.length});}catch(e){failures.push({company:c,error:'Feed unavailable'});}}));
 if(!successes.length)return content({error:'No career feeds responded. Try again later.',failed_sources:failures},true);
 const words=query.split(/\s+/).filter(Boolean);
 const unique=new Set();jobs=jobs.filter(j=>{if(unique.has(j.url))return false;unique.add(j.url);const hay=(j.title+' '+j.description).toLowerCase();if(!words.every(w=>hay.includes(w)))return false;if(loc&&!j.location.toLowerCase().includes(loc)&&!(loc==='remote'&&j.remote))return false;const publication=isPublicationDate(j)&&Date.parse(j.date)>=cutoff;const updated=args.include_updated&&Math.max(Date.parse(j.date)||0,Date.parse(j.updatedDate)||0)>=cutoff;if(!publication&&!updated)return false;return true;});
 const titleScore=j=>words.filter(w=>j.title.toLowerCase().includes(w)).length;
 jobs.sort((a,b)=>Number(isPublicationDate(b))-Number(isPublicationDate(a))||(Date.parse(b.date)||0)-(Date.parse(a.date)||0)||titleScore(b)-titleScore(a));
 const matches=jobs.length,max=Math.min(30,Math.max(1,Number.isInteger(args.limit)?args.limit:15));
 return content({matched:matches,checked_sources:successes,failed_sources:failures,jobs:jobs.slice(0,max).map(j=>({company:j.company,title:j.title,location:j.location,date:j.date,date_kind:j.dateType,updated_date:j.updatedDate||null,details_limited:!!j.detailAvailable,remote:j.remote,listed_salary:j.salary,application_url:j.url,description_excerpt:j.description.slice(0,500)})),note:'Official feeds were checked now or cached for at most three minutes. Verify eligibility, application details and current availability at source. Posted is first publication where provided; Published or Released may be republication. Created and Updated are unconfirmed posting dates. Large SmartRecruiters boards return a bounded sample; details may be limited.'});
}
const supported=['2026-07-28','2025-11-25','2025-06-18','2025-03-26','2024-11-05'];
export async function dispatchMcp(msg,services){
 const id=msg?.id??null;
 const wrap=result=>({jsonrpc:'2.0',id,result});
 const error=(code,message)=>({jsonrpc:'2.0',id,error:{code,message}});
 if(!msg||msg.jsonrpc!=='2.0'||typeof msg.method!=='string')return error(-32600,'Invalid request');
 if(msg.id===undefined){return null;}
 switch(msg.method){
 case 'server/discover':return wrap({supportedVersions:supported,capabilities:{tools:{}},serverInfo:info});
 case 'initialize':return wrap({protocolVersion:supported.includes(msg.params?.protocolVersion)&&msg.params.protocolVersion!=='2026-07-28'?msg.params.protocolVersion:'2025-11-25',capabilities:{tools:{}},serverInfo:info});
 case 'ping':return wrap({});
 case 'tools/list':return wrap({tools:toolDefinitions});
 case 'tools/call':if(!msg.params||typeof msg.params.name!=='string')return error(-32602,'Invalid params');return wrap(await runMcpTool(msg.params.name,msg.params.arguments||{},services));
 default:return error(-32601,'Method not found');
 }
}
export async function handleMcpHttp(req,env){
 if(req.method!=='POST')return new Response(null,{status:405,headers:{allow:'POST'}});
 const origin=req.headers.get('origin');if(origin&&origin!==new URL(req.url).origin)return json({error:'Origin denied'},403);
 try{
  if(Number(req.headers.get('content-length')||0)>32000)return json({error:'Request too large'},413);
  const reader=req.body?.getReader();if(!reader)return json({error:'JSON required'},400);let size=0,chunks=[];while(true){let {value,done}=await reader.read();if(done)break;size+=value.length;if(size>32000){await reader.cancel();return json({error:'Request too large'},413)}chunks.push(value);}
  let bytes=new Uint8Array(size),pos=0;for(const c of chunks){bytes.set(c,pos);pos+=c.length;}const msg=JSON.parse(new TextDecoder().decode(bytes));
  if(msg?.method==='tools/call'&&msg.params?.name==='search_live_jobs'){
   if(!env.DB)return json({error:'Search unavailable'},503);
   const ip=req.headers.get('cf-connecting-ip')||req.headers.get('x-jobpilot-client-ip')||'unknown';
   if(!await limit(env.DB,'mcp-ip:'+ip,12,3600000))return json({jsonrpc:'2.0',id:msg.id??null,error:{code:-32000,message:'Hourly MCP search limit reached'}},429);
  }
  const result=await dispatchMcp(msg);return result===null?new Response(null,{status:202}):json(result);
 }catch(e){return json({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON or service unavailable'}},400)}
}
