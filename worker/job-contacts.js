import {extractContacts,blocksAndLinks,publicHttps} from './contact-parser.js';
import {normalized,PROVIDERS} from './jobs.js';
const allowedToken=/^[a-z0-9][a-z0-9_-]{0,70}$/i;
const validPosting=/^[a-z0-9_-]{1,100}$/i;
const blocked=['linkedin.com','naukri.com','indeed.com','foundit.in','monster.com','facebook.com','instagram.com','x.com','twitter.com','glassdoor.com'];
const ATS=['greenhouse.io','greenhouse.com','lever.co','ashbyhq.com','myworkdayjobs.com','myworkdaysite.com','workable.com','smartrecruiters.com','icims.com','jobvite.com','bamboohr.com'];
const hostMatch=(h,domains)=>domains.some(d=>h===d||h.endsWith('.'+d));
export function publicJobPage(value){
 const url=publicHttps(value);if(!url)return '';
 const u=new URL(url),h=u.hostname.toLowerCase();
 if(!h.includes('.')||hostMatch(h,blocked)||/^(?:\d+\.){3}\d+$/.test(h)||h.endsWith('.local')||h.endsWith('.internal')||u.port&&u.port!=='443')return '';
 if(!hostMatch(h,ATS)&&!/career|job|position|vacanc|apply|recruit|employment|opportunit/i.test(u.pathname+' '+u.searchParams.toString()))return '';
 // Exclude account/auth/private application routes, URL credentials and sensitive query parameters.
 if(/\/(?:login|signin|sign-in|account|dashboard|profile|candidatehome|candidate-home|auth|inbox|messages|settings)(?:\/|$)/i.test(u.pathname)||[...u.searchParams.keys()].some(k=>/token|session|auth|password|email|code|secret|signature|key/i.test(k)))return '';
 u.hash='';return u.href;
}
function rawDescriptions(p,raw){
 if(p==='greenhouse')return [raw.content];
 if(p==='lever')return [raw.description,raw.descriptionPlain,...(raw.lists||[]).map(x=>x.text+' '+x.content),raw.additional,raw.additionalPlain];
 if(p==='ashby')return [raw.descriptionHtml||raw.descriptionPlain];
 return Object.values(raw.jobAd?.sections||{}).map(x=>x?.text||'');
}
export async function lookupJobContacts(provider,token,posting,fetcher=fetch){
 if(!PROVIDERS.includes(provider)||!allowedToken.test(token)||typeof posting!=='string'||posting.length>1200)throw Error('Invalid employer posting');
 let url;
 if(provider==='greenhouse'){if(!/^\d{1,30}$/.test(posting))throw Error('Invalid Greenhouse posting ID');url='https://boards-api.greenhouse.io/v1/boards/'+token+'/jobs/'+posting}
 else if(provider==='lever'){if(!validPosting.test(posting))throw Error('Invalid Lever posting ID');url='https://api.lever.co/v0/postings/'+token+'/'+posting+'?mode=json'}
 else if(provider==='smartrecruiters'){if(!/^\d{1,30}$/.test(posting))throw Error('Invalid SmartRecruiters posting ID');url='https://api.smartrecruiters.com/v1/companies/'+token+'/postings/'+posting}
 else url='https://api.ashbyhq.com/posting-api/job-board/'+token+'?includeCompensation=false';
 const response=await fetcher(url,{headers:{accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(18000)});
 if(!response.ok)throw Error('Employer posting unavailable ('+response.status+')');
 const data=await response.json();
 const raw=provider==='ashby'?(data.jobs||[]).find(j=>j.isListed!==false&&[String(j.id||''),j.applyUrl,j.jobUrl,publicHttps(j.applyUrl||j.jobUrl)].includes(posting)):data;
 if(!raw)throw Error('This posting is no longer available in the public feed.');
 const job=normalized(raw,provider,token,token);if(!job)throw Error('This posting is no longer public.');
 // A single selected job only; don't extract contact details as part of batch scans.
 const combined=rawDescriptions(provider,raw).filter(x=>typeof x==='string').map(blocksAndLinks);
 const contacts=extractContacts({blocks:combined.flatMap(x=>x.blocks),links:combined.flatMap(x=>x.links),sourceUrl:job.url});
 return {contacts,sourceUrl:job.url,title:job.title,source:'Official employer ATS posting',checkedAt:new Date().toISOString()};
}
export async function scrapeJobContacts({url,key},fetcher=fetch){
 const page=publicJobPage(url);if(!page)throw Error('Enter a public HTTPS employer job posting, not a job portal account or private page.');
 if(!/^fc-[A-Za-z0-9_-]{8,240}$/.test(key||''))throw Error('Enter your Firecrawl API key for this session.');
 const r=await fetcher('https://api.firecrawl.dev/v2/scrape',{method:'POST',redirect:'error',headers:{authorization:'Bearer '+key,'content-type':'application/json'},body:JSON.stringify({url:page,formats:['markdown','html'],onlyMainContent:true,timeout:25000}),signal:AbortSignal.timeout(30000)});
 if(!r.ok)throw Error(r.status===401?'Firecrawl rejected the API key.':r.status===402?'Firecrawl credits are unavailable.':r.status===429?'Firecrawl rate limit reached.':'Public page could not be read ('+r.status+').');
 const body=await r.json(),data=body.data;
 if(!body.success||!data||data.metadata?.statusCode&&data.metadata.statusCode>=400)throw Error('The public job page could not be read.');
 const actual=publicJobPage(data.metadata?.sourceURL||page);if(!actual||new URL(actual).hostname!==new URL(page).hostname)throw Error('The page redirected to a different domain; open it directly and use the extension.');
 const content=blocksAndLinks(data.html||data.markdown||'');
 return {contacts:extractContacts({...content,sourceUrl:actual}),sourceUrl:actual,source:'Public employer page via Firecrawl',checkedAt:new Date().toISOString()};
}
