export const SOURCES = [
['greenhouse','stripe','Stripe'],['greenhouse','databricks','Databricks'],['greenhouse','okta','Okta'],['greenhouse','rubrik','Rubrik'],['greenhouse','coinbase','Coinbase'],['greenhouse','cloudflare','Cloudflare'],['greenhouse','elastic','Elastic'],['greenhouse','gitlab','GitLab'],['greenhouse','mongodb','MongoDB'],['greenhouse','twilio','Twilio'],['greenhouse','hackerrank','HackerRank'],['lever','meesho','Meesho'],['lever','nium','Nium'],['lever','shyftlabs','ShyftLabs'],['lever','zeta','Zeta'],['greenhouse','druva','Druva'],['greenhouse','pubmatic','PubMatic'],['greenhouse','zuora','Zuora'],['greenhouse','inmobi','InMobi'],['greenhouse','doitintl','DoiT'],['lever','porter','Porter'],['lever','mindtickle','Mindtickle'],['lever','entrata','Entrata']
];
const clean = (s='') => String(s).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;|&#34;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim();
const safeUrl = u => {try{const v=new URL(u);return v.protocol==='https:'?v.href:''}catch{return ''}};
export function normalized(raw, provider, token, company) {
 let title, location, desc, url, id, date, dateType, remote, department, salary;
 if(provider==='greenhouse'){
 title=raw.title; location=raw.location?.name; desc=raw.content; url=raw.absolute_url; id=raw.id; date=raw.updated_at; dateType='Updated'; department=raw.departments?.map(d=>d.name).join(', ');
 }else if(provider==='lever'){
 title=raw.text; location=[raw.categories?.location,...(raw.categories?.allLocations||[])].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i).join(' · ');desc=[raw.descriptionPlain||raw.description,...(raw.lists||[]).map(l=>l.text+' '+l.content),raw.additionalPlain||raw.additional].filter(Boolean).join(' ');url=raw.applyUrl||raw.hostedUrl;id=raw.id;date=raw.createdAt?new Date(raw.createdAt).toISOString():null;dateType='Posted';remote=raw.workplaceType==='remote';department=raw.categories?.team;salary=raw.salaryRange?String(raw.salaryRange.currency||'')+' '+raw.salaryRange.min+'–'+raw.salaryRange.max:'';
 }else if(provider==='ashby'){
 if(raw.isListed===false)return null;
 title=raw.title;location=[raw.location,...(raw.secondaryLocations||[]).map(x=>x.location||x)].filter(x=>typeof x==='string').join(' · ');desc=raw.descriptionPlain||raw.descriptionHtml;url=raw.applyUrl||raw.jobUrl;id=raw.id||url;date=raw.publishedAt;dateType='Posted';remote=raw.isRemote||raw.workplaceType==='Remote';department=raw.department;salary=raw.compensation?.compensationTierSummary||'';
 }
 if(!title||!id||!safeUrl(url))return null;
 // Greenhouse descriptions are sometimes entity-encoded HTML.
 desc=clean(clean(desc||''));
 location=location||'Not specified';
 return {id:provider+':'+token+':'+id, company:company||token,title:String(title),location,description:desc.slice(0,4500),url:safeUrl(url),date:date||null,dateType,remote:!!remote||/remote/i.test(location),department:department||'',salary:salary||'',provider};
}
const cache=new Map();
export async function scanBoard(provider,token,company) {
 if(!['greenhouse','lever','ashby'].includes(provider)||!/^[a-z0-9][a-z0-9_-]{0,70}$/i.test(token))throw new Error('Invalid board');
 const cacheKey=provider+':'+token.toLowerCase(),now=Date.now();const previous=cache.get(cacheKey);if(previous&&now-previous.time<3*60*1000){const d=await previous.promise;return {...d,jobs:d.jobs.map(j=>({...j,company:company||token}))};}
 const url=provider==='greenhouse'?'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs?content=true':provider==='lever'?'https://api.lever.co/v0/postings/'+token+'?mode=json':'https://api.ashbyhq.com/posting-api/job-board/'+token+'?includeCompensation=true';
 const promise=(async()=>{const r=await fetch(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(18000)});
 if(!r.ok)throw new Error('Board returned HTTP '+r.status);
 const data=await r.json(), jobs=Array.isArray(data)?data:data.jobs;
 if(!Array.isArray(jobs))throw new Error('Feed did not return jobs');
 return {total:jobs.length,jobs:jobs.map(j=>normalized(j,provider,token,token)).filter(Boolean),checkedAt:new Date().toISOString()};})();
 if(cache.size>=5)cache.delete(cache.keys().next().value);cache.set(cacheKey,{time:now,promise});try{const d=await promise;return {...d,jobs:d.jobs.map(j=>({...j,company:company||token}))}}catch(e){if(cache.get(cacheKey)?.promise===promise)cache.delete(cacheKey);throw e}
}
