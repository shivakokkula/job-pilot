// Injected only when the user clicks Find hiring contacts.
// No input values, cookies, hidden elements, network, or other tabs are read.
export function collectVisibleContacts(approvedCustomHost=''){
 const url=location.href,host=location.hostname.toLowerCase();
 const allowed=['greenhouse.io','greenhouse.com','lever.co','ashbyhq.com','myworkdayjobs.com','myworkdaysite.com','workable.com','smartrecruiters.com','icims.com','jobvite.com','bamboohr.com'];
 const blocked=['linkedin.com','naukri.com','indeed.com','foundit.in','monster.com','glassdoor.com','facebook.com','instagram.com'];
 const match=domains=>domains.some(d=>host===d||host.endsWith('.'+d));
 const path=location.pathname+' '+location.search;
 if(location.protocol!=='https:'||match(blocked)||/\/(?:login|signin|sign-in|account|dashboard|profile|candidatehome|candidate-home|auth|inbox|messages|settings)(?:\/|$)/i.test(location.pathname))return {error:'Open a public employer vacancy, not a signed-in account or job portal.'};
 if([...new URL(url).searchParams.keys()].some(k=>/token|session|auth|password|email|code|secret|signature|key/i.test(k)))return {error:'This URL may contain private application data. Open the public vacancy instead.'};
 if(!match(allowed)&&(approvedCustomHost!==host||!/career|job|position|vacanc|apply|recruit|employment|opportunit/i.test(path)))return {error:'Verify the employer career domain and enable the custom domain checkbox first.'};
 const blockedSelector='form,input,textarea,select,button,[contenteditable],nav,header,[role=navigation],[role=dialog],[role=menu],[aria-hidden=true],[hidden],script,style,template';
 const visible=e=>e&&!e.closest(blockedSelector)&&e.getClientRects().length>0&&getComputedStyle(e).visibility!=='hidden'&&getComputedStyle(e).display!=='none';
 const normalize=t=>String(t||'').replace(/\s+/g,' ').trim();
 const root=document.querySelector('main,[role=main],article,#content')||document.body;
 if(!root)return {error:'No public job content is visible.'};
 const contextFor=e=>{
  let p=e.closest('p,li,dd,dt,section,article,div,footer');
  const content=normalize(p?.innerText||e.innerText||'');
  const needle=normalize(e.innerText||'');
  let i=needle?content.indexOf(needle):-1;
  return (i>=0?content.slice(Math.max(0,i-120),i+needle.length+80):content.slice(0,250)).slice(0,300);
 };
 const blocks=[],links=[],seen=new Set();
 // Leaf-level public text blocks only. Avoid form values and navigation/account UI.
 for(const e of [...root.querySelectorAll('p,li,dd,dt,div,h1,h2,h3,h4,address')].slice(0,2200)){
  if(!visible(e)||e.querySelector('form,input,textarea,select,[contenteditable]')||e.matches('div')&&e.querySelector('p,li,div,section,article'))continue;
  const text=normalize(e.innerText);if(!text||text.length>4000||!/@|https:\/\/|\+\d|\b(?:phone|mobile|telephone|call|whatsapp|recruit|hiring|career|contact)\b/i.test(text)||seen.has(text))continue;
  seen.add(text);blocks.push(text);if(blocks.length>=400)break;
 }
 const anchors=[...root.querySelectorAll('a[href]'),...document.querySelectorAll('footer a[href]')].slice(0,400);
 for(const a of anchors){if(!visible(a))continue;const href=a.getAttribute('href')||'';if(!/^https:\/\/|^mailto:|^tel:/i.test(href))continue;links.push({href,text:normalize(a.innerText||a.getAttribute('aria-label')||''),context:contextFor(a)})}
 return {sourceUrl:url,host,blocks,links};
}
