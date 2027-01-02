export const LEGACY_SOURCE_COUNT=23;
export const MAX_SOURCES=80;
export const PROVIDERS=['greenhouse','lever','ashby','smartrecruiters'];
export const SOURCES = [
['greenhouse','stripe','Stripe'],['greenhouse','databricks','Databricks'],['greenhouse','okta','Okta'],['greenhouse','rubrik','Rubrik'],['greenhouse','coinbase','Coinbase'],['greenhouse','cloudflare','Cloudflare'],['greenhouse','elastic','Elastic'],['greenhouse','gitlab','GitLab'],['greenhouse','mongodb','MongoDB'],['greenhouse','twilio','Twilio'],['greenhouse','hackerrank','HackerRank'],['lever','meesho','Meesho'],['lever','nium','Nium'],['lever','shyftlabs','ShyftLabs'],['lever','zeta','Zeta'],['greenhouse','druva','Druva'],['greenhouse','pubmatic','PubMatic'],['greenhouse','zuora','Zuora'],['greenhouse','inmobi','InMobi'],['greenhouse','doitintl','DoiT'],['lever','porter','Porter'],['lever','mindtickle','Mindtickle'],['lever','entrata','Entrata'] ,
['greenhouse','anthropic','Anthropic'],['greenhouse','scaleai','Scale AI'],['greenhouse','grafanalabs','Grafana Labs'],['greenhouse','canonical','Canonical'],['greenhouse','cockroachlabs','Cockroach Labs'],['greenhouse','reddit','Reddit'],['greenhouse','figma','Figma'],['greenhouse','twitch','Twitch'],['greenhouse','fivetran','Fivetran'],['greenhouse','duolingo','Duolingo'],['greenhouse','harnessinc','Harness'],['greenhouse','slice','slice'],['greenhouse','groww','Groww'],['greenhouse','samsara','Samsara'],
['lever','cred','CRED'],['lever','paytm','Paytm'],['lever','palantir','Palantir'],['lever','binance','Binance'],['lever','crypto','Crypto.com'],['lever','logrocket','LogRocket'],['lever','ninjavan','Ninja Van'],
['ashby','openai','OpenAI'],['ashby','linear','Linear'],['ashby','ramp','Ramp'],['ashby','perplexity','Perplexity'],['ashby','notion','Notion'],['ashby','replit','Replit'],['ashby','supabase','Supabase'],['ashby','elevenlabs','ElevenLabs'],['ashby','vapi','Vapi'],['ashby','cohere','Cohere'],
['smartrecruiters','BoschGroup','Bosch Group'],['smartrecruiters','WesternDigital','Western Digital'],['smartrecruiters','Experian','Experian'],['smartrecruiters','Endava','Endava'],['smartrecruiters','NielsenIQ','NielsenIQ'],['smartrecruiters','Sutherland','Sutherland'],['smartrecruiters','NECSWS','NEC Software Solutions'],['smartrecruiters','Wise','Wise'],['smartrecruiters','Talan','Talan'],['smartrecruiters','Continental','Continental'],['smartrecruiters','Eurofins','Eurofins'],['smartrecruiters','QADInc','QAD'],['smartrecruiters','DeliveryHero','Delivery Hero group (incl. talabat)'],['greenhouse','intercom','Fin (Intercom)']

];
const clean = (s='') => String(s).replace(/<[^>]*>/g,' ').replace(/&nbsp;|&#160;/gi,' ').replace(/&amp;/gi,'&').replace(/&lt;/gi,'<').replace(/&gt;/gi,'>').replace(/&quot;|&#34;/gi,'"').replace(/&#39;|&apos;/gi,"'").replace(/\s+/g,' ').trim();
export const isoDate = (value,now=Date.now()) => {if(value===null||value===undefined||value==='')return null;const n=typeof value==='number'?value:Date.parse(value);return Number.isFinite(n)&&n>=Date.UTC(1990,0,1)&&n<=now+86400000?new Date(n).toISOString():null};
const safeUrl = u => {try{const v=new URL(u);return v.protocol==='https:'&&!v.username&&!v.password?v.href:''}catch{return ''}};
export function normalized(raw, provider, token, company) {
 let title, location, desc, url, id, date, dateType, remote, department, salary, updatedDate, detailAvailable=false;
 if(provider==='greenhouse'){
 title=raw.title; location=raw.location?.name; desc=raw.content; url=raw.absolute_url; id=raw.id; updatedDate=isoDate(raw.updated_at); date=isoDate(raw.first_published)||updatedDate; dateType=isoDate(raw.first_published)?'Posted':'Updated'; department=raw.departments?.map(d=>d.name).join(', ');
 }else if(provider==='lever'){
 title=raw.text; location=[raw.categories?.location,...(raw.categories?.allLocations||[])].filter(Boolean).filter((x,i,a)=>a.indexOf(x)===i).join(' · ');desc=[raw.descriptionPlain||raw.description,...(raw.lists||[]).map(l=>l.text+' '+l.content),raw.additionalPlain||raw.additional].filter(Boolean).join(' ');url=raw.applyUrl||raw.hostedUrl;id=raw.id;date=isoDate(Number(raw.createdAt));dateType='Created';remote=raw.workplaceType==='remote';department=raw.categories?.team;salary=raw.salaryRange?String(raw.salaryRange.currency||'')+' '+raw.salaryRange.min+'–'+raw.salaryRange.max:'';
 }else if(provider==='ashby'){
 if(raw.isListed===false)return null;
 title=raw.title;location=[raw.location,...(raw.secondaryLocations||[]).map(x=>x.location||x)].filter(x=>typeof x==='string').join(' · ');desc=raw.descriptionPlain||raw.descriptionHtml;url=raw.applyUrl||raw.jobUrl;id=raw.id||url;date=isoDate(raw.publishedAt);dateType='Published';remote=raw.workplaceType==='Remote'||(!raw.workplaceType&&raw.isRemote);department=raw.department;salary=raw.compensation?.compensationTierSummary||'';
 }else if(provider==='smartrecruiters'){
 if(raw.active===false||raw.visibility&&raw.visibility!=='PUBLIC')return null;
 title=raw.name;id=raw.id;location=raw.location?.fullLocation||[raw.location?.city,raw.location?.region,raw.location?.country].filter(Boolean).join(', ');remote=raw.location?.remote===true&&!raw.location?.hybrid;department=raw.department?.label||raw.function?.label||'';date=isoDate(raw.releasedDate);dateType='Released';
 url=raw.postingUrl||'https://jobs.smartrecruiters.com/'+encodeURIComponent(token)+'/'+encodeURIComponent(id);
 const sections=raw.jobAd?.sections;desc=sections?[sections.jobDescription?.text,sections.qualifications?.text,sections.additionalInformation?.text].filter(Boolean).join(' '):'';detailAvailable=!desc;
 }
 if(!title||!id||!safeUrl(url))return null;
 // Greenhouse descriptions are sometimes entity-encoded HTML.
 desc=clean(clean(desc||''));
 location=location||'Not specified';
 return {id:provider+':'+token+':'+id, company:company||token,title:String(title),location,description:desc.slice(0,4500),url:safeUrl(url),date:date||null,dateType:date?dateType:'',updatedDate:updatedDate||null,detailAvailable,remote:!!remote||/remote/i.test(location),department:department||'',salary:salary||'',provider};
}
// Scope outbound requests to fixed public ATS endpoints. SmartRecruiters boards can
// be thousands of jobs; sample the latest pages with an India-specific page for wider coverage.
const cache=new Map();
export const isPublicationDate=j=>['Posted','Published','Released'].includes(j.dateType)&&!!isoDate(j.date);
export async function smartList(token,countries=[]){
 const base='https://api.smartrecruiters.com/v1/companies/'+encodeURIComponent(token)+'/postings';
 const load=async(offset,country='')=>{const url=base+'?destination=PUBLIC&limit=100&offset='+offset+(country?'&country='+country:'');const r=await fetch(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(8000)});if(!r.ok)throw Error('Board returned HTTP '+r.status);let d=await r.json();if(!Array.isArray(d.content))throw Error('Feed did not return postings');return d};
 const first=await load(0), all=new Map(first.content.map(j=>[j.id,j])),total=Number(first.totalFound)||first.content.length;
 let partial=false;
 const requests=[];if(total>100)requests.push(load(100));if(total>200)requests.push(load(200));if(total>300){const selected=[...new Set(countries.map(x=>String(x).toLowerCase()).filter(x=>['ae','ie','in','gb','de','nl','us','ca','au','sg','jp','sa'].includes(x)))].slice(0,6);for(const country of selected.length?selected:['in'])requests.push(load(0,country));}
 const pages=await Promise.allSettled(requests);
 for(const page of pages){if(page.status==='fulfilled')for(const j of page.value.content)all.set(j.id,j);else partial=true}
 return {raw:[...all.values()],total,partial:partial||all.size<total};
}
export async function smartDetail(token,id){
 if(!/^[a-z0-9][a-z0-9_-]{0,70}$/i.test(token)||!/^\d{1,30}$/.test(id))throw Error('Invalid posting ID');
 const r=await fetch('https://api.smartrecruiters.com/v1/companies/'+encodeURIComponent(token)+'/postings/'+id,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(12000)});if(!r.ok)throw Error('Posting unavailable ('+r.status+')');const data=await r.json();const j=normalized(data,'smartrecruiters',token,data.company?.name||token);if(!j)throw Error('Posting no longer public');return j;
}

export async function scanBoard(provider,token,company,countries=[]) {
 if(!PROVIDERS.includes(provider)||!/^[a-z0-9][a-z0-9_-]{0,70}$/i.test(token))throw new Error('Invalid board');
 const countryKey=provider==='smartrecruiters'?[...new Set(countries)].sort().join(','):'';const cacheKey=provider+':'+token.toLowerCase()+':'+countryKey,now=Date.now();const previous=cache.get(cacheKey);if(previous&&now-previous.time<3*60*1000){const d=await previous.promise;return {...d,jobs:d.jobs.map(j=>({...j,company:company||token}))};}
 const url=provider==='greenhouse'?'https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs?content=true':provider==='lever'?'https://api.lever.co/v0/postings/'+token+'?mode=json':'https://api.ashbyhq.com/posting-api/job-board/'+token+'?includeCompensation=true';
 const promise=(async()=>{if(provider==='smartrecruiters'){const d=await smartList(token,countries);return {total:d.total,jobs:d.raw.map(j=>normalized(j,provider,token,token)).filter(Boolean),partial:d.partial,checkedAt:new Date().toISOString()}}const r=await fetch(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(18000)});
 if(!r.ok)throw new Error('Board returned HTTP '+r.status);
 const data=await r.json(), jobs=Array.isArray(data)?data:data.jobs;
 if(!Array.isArray(jobs))throw new Error('Feed did not return jobs');
 return {total:jobs.length,jobs:jobs.map(j=>normalized(j,provider,token,token)).filter(Boolean),checkedAt:new Date().toISOString()};})();
 if(cache.size>=10)cache.delete(cache.keys().next().value);cache.set(cacheKey,{time:now,promise});try{const d=await promise;return {...d,jobs:d.jobs.map(j=>({...j,company:company||token}))}}catch(e){if(cache.get(cacheKey)?.promise===promise)cache.delete(cacheKey);throw e}
}
