// Normalize just the exact job path/ID and non-tracking query parameters.
// Never merge unrelated vacancies from the same employer.
export function applicationKey(value){
 try{const u=new URL(value);if(u.protocol!=='https:'&&!(u.protocol==='http:'&&['127.0.0.1','localhost'].includes(u.hostname)))return '';
 const h=u.hostname.toLowerCase(),path=u.pathname.replace(/\/+$/,'');
 if(h==='jobs.lever.co'||h==='jobs.eu.lever.co'||h==='jobs.ashbyhq.com')return u.origin+path.replace(/\/(?:apply|application)$/i,'');
 const gh=u.searchParams.get('gh_jid')||(/greenhouse\.io$/.test(h)?path.match(/\/jobs\/(\d+)/)?.[1]:'');if(gh&&/^\d+$/.test(gh))return 'greenhouse:'+gh;
 if(h==='jobs.smartrecruiters.com'){const m=path.match(/^\/([^/]+)\/(\d+)/);if(m)return 'smartrecruiters:'+m[1].toLowerCase()+':'+m[2]}
 for(const k of [...u.searchParams.keys()])if(/^(?:utm_.+|trk|ref|source|gh_src|lever-source|fbclid)$/i.test(k))u.searchParams.delete(k);
 u.hash='';u.pathname=path;u.searchParams.sort();return u.href;
 }catch{return ''}
}
