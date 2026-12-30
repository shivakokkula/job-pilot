// Local, conservative résumé parsing. Missing facts are never fabricated.
const headings = {
 summary: /^(?:professional\s+)?(?:summary|profile|objective|about(?: me)?|career objective|professional overview)$/i,
 skills: /^(?:technical |core |professional |key )?(?:skills|competencies|technologies|expertise|tech stack)$/i,
 workHistory: /^(?:professional |work |employment |career |relevant )?(?:experience|history|employment|work history)$/i,
 education: /^(?:education(?:al background)?|academic(?: background| qualifications)?|qualifications)$/i,
 certifications: /^(?:certifications?|licenses(?: and certifications)?|certificates|training(?: and certifications)?)$/i,
 projects: /^(?:personal |selected |technical |academic |key )?projects?$/i,
 languages: /^languages(?: spoken)?$/i,
 other: /^(?:awards|achievements|honors|references|interests|publications|volunteering|activities|hobbies)$/i
};
const clean=s=>s.replace(/^[\s•●▪◦–—]+/u,'').trim();
const caps={summary:3000,skills:1600,workHistory:10000,education:5000,certifications:3000,projects:5000,languages:1000};
function sectionHeading(line){
 const i=line.indexOf(':');const head=(i>=0?line.slice(0,i):line).trim();
 for(const [key,re] of Object.entries(headings))if(re.test(head))return [key,i>=0?clean(line.slice(i+1)):''];
 return null;
}
const skillPatterns=[
 ['Python',/\bpython\b/i],['JavaScript',/\bjavascript\b/i],['TypeScript',/\btypescript\b/i],['Java',/\bjava\b(?!script)/i],['C++',/(?:^|\W)c\+\+(?=\W|$)/i],['C#',/(?:^|\W)c#(?=\W|$)/i],['Go',/\b(?:golang|go programming)\b/i],['Rust',/\brust\b/i],['SQL',/\bsql\b/i],['Node.js',/\bnode(?:\.?js| js)\b/i],['React',/\breact(?:\.js|js)?\b/i],['Angular',/\bangular\b/i],['Vue',/\bvue(?:\.js)?\b/i],['FastAPI',/\bfastapi\b/i],['Django',/\bdjango\b/i],['Flask',/\bflask\b/i],['Spring Boot',/\bspring boot\b/i],['Express',/\bexpress(?:\.js|js)\b/i],['PostgreSQL',/\bpostgres(?:ql)?\b/i],['MySQL',/\bmysql\b/i],['MongoDB',/\bmongodb\b/i],['Redis',/\bredis\b/i],['AWS',/\b(?:aws|amazon web services)\b/i],['Azure',/\bazure\b/i],['GCP',/\b(?:gcp|google cloud)\b/i],['Docker',/\bdocker\b/i],['Kubernetes',/\b(?:kubernetes|k8s)\b/i],['Terraform',/\bterraform\b/i],['Kafka',/\bkafka\b/i],['CI/CD',/\bci\s*\/\s*cd\b/i],['Git',/\bgit\b/i],['REST APIs',/\brest(?:ful)?\s+(?:apis?|services?)\b/i],['GraphQL',/\bgraphql\b/i],['LLM',/\b(?:llms?|large language models?)\b/i],['RAG',/\b(?:rag|retrieval.augmented generation)\b/i],['LangChain',/\blangchain\b/i],['LangGraph',/\blanggraph\b/i],['Machine learning',/\bmachine learning\b/i],['Excel',/\b(?:microsoft |ms )?excel\b/i],['Power BI',/\bpower bi\b/i],['Tableau',/\btableau\b/i],['Figma',/\bfigma\b/i],['Salesforce',/\bsalesforce\b/i],['SAP',/\bsap\b/i]
];
const labeled=(text,pattern)=>text.match(new RegExp('(?:^|\\n)\\s*(?:'+pattern+')\\s*[:–-]\\s*([^\\n|]{1,250})','i'))?.[1]?.trim()||'';
const safeLink=s=>{try{let u=new URL(/^https?:\/\//i.test(s)?s:'https://'+s);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}};
export function parseResume(raw){
 const text=String(raw||'').normalize('NFKC').replace(/\r\n?/g,'\n').replace(/[\u200b\ufeff]/g,'').slice(0,100000);
 const lines=text.split('\n').map(clean).filter(Boolean);
 const result={}, sections={};let section='';
 const first=lines.slice(0,12).join('\n');
 let email=text.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i)?.[0];
 if(email)result.email=email;
 const phoneLine=labeled(text,'phone|mobile|contact(?: number)?|tel(?:ephone)?')||first;
 const phone=phoneLine.match(/(?:^|[^\w@/])((?:\+\d{1,3}[ .-]?)?(?:\(\d{2,4}\)[ .-]?)?\d(?:[ .-]?\d){7,13})(?![\w/])/m)?.[1];
 if(phone&&phone.replace(/\D/g,'').length>=9&&!/^\d{4}[ .-]\d{4}$/.test(phone))result.phone=phone.trim();
 const name=labeled(text,'full name|name')||lines.slice(0,4).find(l=>/^[\p{L}\p{M}][\p{L}\p{M}.'’ -]{2,79}$/u.test(l)&&l.split(/\s+/).length>=2&&l.split(/\s+/).length<=6&&!sectionHeading(l)&&!/resume|curriculum vitae|engineer|developer|designer|manager|analyst|consultant|specialist|professional|architect|director|accountant|student|job seeker|application/i.test(l));
 if(name)result.name=name;
 const role=labeled(text,'current (?:job title|role|position)|job title|professional title')||lines.slice(0,5).find(l=>l!==name&&l.length<100&&/\b(engineer|developer|designer|manager|analyst|consultant|specialist|architect|director|accountant|researcher|scientist|administrator|teacher)\b/i.test(l)&&!/@|https?:\/\/|\d{3}|\bexperience\b/i.test(l));
 if(role)result.currentTitle=role;
 const company=labeled(text,'current (?:employer|company|organization)|employer');if(company)result.currentEmployer=company;
 const loc=labeled(text,'current location|location|based in|city|address');if(loc)result.currentLocation=loc;
 const years=text.match(/\b(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)\s*(?:of\s+)?(?:(?:professional|relevant|work|software|industry|hands-on|total)\s+){0,4}experience\b/i)||text.match(/(?:total|overall)\s+(?:work\s+)?experience\s*[:–-]?\s*(\d{1,2}(?:\.\d)?)\s*\+?\s*(?:years?|yrs?)?/i);
 if(years&&Number(years[1])<=60)result.experience=years[1];
 for(const [key,pattern] of Object.entries({target:'expected (?:salary|ctc|compensation)|salary expectation',notice:'notice period|availability to join',preferred:'location preference|preferred work arrangement',targetRegions:'preferred (?:locations?|cities|countries)|target (?:cities|countries)',visa:'work authorization|visa status|visa sponsorship|relocation preference'})){let v=labeled(text,pattern);if(v)result[key]=v;}
 for(const [key,re] of Object.entries({linkedin:/(?:https?:\/\/)?(?:www\.)?linkedin\.com\/(?:in|pub)\/[^\s|<>()]+/i,github:/(?:https?:\/\/)?(?:www\.)?github\.com\/[a-z\d_.-]+/i})){let m=text.match(re);if(m){let u=safeLink(m[0].replace(/[.,;]+$/,''));if(u)result[key]=u;}}
 const site=labeled(text,'portfolio|website|personal website');if(site){const u=safeLink(site);if(u&&u.includes('.'))result.portfolio=u;}
 for(const l of lines){let h=sectionHeading(l);if(h){section=h[0];if(h[1]) (sections[section]??=[]).push(h[1]);continue;}if(section)(sections[section]??=[]).push(l);}
 for(const [k,max] of Object.entries(caps)){if(k==='skills')continue;let v=sections[k]?.join('\n').trim();if(v)result[k]=v.slice(0,max);}
 // Keep the candidate's skills, including ones outside the built-in vocabulary.
 const names=(sections.skills||[]).flatMap(l=>l.replace(/^[\w /&-]{2,40}:\s*/,'').split(/[,;|•·]/)).map(clean).filter(v=>v.length>0&&v.length<=100);
 const detected=skillPatterns.filter(([,re])=>re.test(text)).map(([label])=>label);
 const seen=new Set();const skills=[...names,...detected].filter(v=>{let k=v.toLowerCase();if(seen.has(k))return false;seen.add(k);return true;});
 if(skills.length)result.skills=skills.join(', ').slice(0,caps.skills);
 return result;
}
