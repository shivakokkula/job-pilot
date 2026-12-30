// Extract only contact details explicitly published on a single employer vacancy.
// No guessing, people search, enrichment, bulk collection, or private contact discovery.
const hiring=/\b(?:recruit(?:er|ing|ment|ers)|talent acquisition|hiring (?:team|manager|contact|inquiries)|careers? (?:team|inquiries|contact|email)|job (?:inquiries|enquiries|contact)|application (?:questions|inquiries|enquiries|contact)|human resources|hr (?:team|contact)|referral|apply (?:by|via|at|to)|send (?:your )?(?:cv|résumé|resume))\b/i;
const excluded=/\b(?:accommodations?|accessibility|disability|privacy (?:policy|notice|rights|inquiries|requests)|data protection|fraud|phishing|scam|security (?:issue|report)|unsolicited (?:resumes|applications)|no agencies|no phone calls|do not (?:contact|call|email|send|use)|not (?:for|accepting) (?:applications|recruitment|job inquiries)|equal opportunity complaints|unsubscribe)\b/i;
const recruitmentAlias=/^(?:careers?|jobs?|recruit(?:ment|ing|ers?)?|talent(?:[._-]?acquisition)?|hiring|hr|human[._-]?resources)(?:[._+-][a-z0-9-]+)?$/i;
const generalAlias=/^(?:info|contact|hello|enquiries|inquiries|office|support)(?:[._-][a-z0-9]+)?$/i;
const emailRE=/\b[A-Z0-9.!#$%&'*+/=?^_{}|~-]{1,64}@[A-Z0-9-]+(?:\.[A-Z0-9-]+)+\b/gi;
const textOnly=v=>String(v??'').replace(/\s+/g,' ').trim();
export function decodeEntities(s){return String(s??'').replace(/&(#x[0-9a-f]+|#\d+|amp|quot|apos|lt|gt|nbsp);/gi,(_,n)=>{if(n[0]==='#'){let i=n[1].toLowerCase()==='x'?parseInt(n.slice(2),16):parseInt(n.slice(1),10);return i>0&&i<=0x10FFFF?String.fromCodePoint(i):''}return {amp:'&',quot:'"',apos:"'",lt:'<',gt:'>',nbsp:' '}[n.toLowerCase()]||''})}
export function cleanText(value){return textOnly(decodeEntities(String(value??'').replace(/<[^>]*>/g,' ')))}
export function publicHttps(value){try{const u=new URL(value);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}}
function contextNear(block,index,len){
 // Use a small local sentence around each contact. Do not classify an entire posting as a hiring contact.
 let left=block.slice(Math.max(0,index-120),index),right=block.slice(index+len,index+len+90);
 let split=left.split(/(?:[.!?]\s+|\n)/);left=split.at(-1)||left;
 right=right.split(/(?:[.!?]\s+|\n)/)[0]||right;
 return textOnly(left+' '+block.slice(index,index+len)+' '+right).slice(0,250);
}
function safeSocial(value,context){
 const url=publicHttps(value);if(!url)return null;
 const u=new URL(url),host=u.hostname.toLowerCase().replace(/^www\./,''),path=u.pathname.replace(/\/+$/,'');
 if(host==='linkedin.com'||host.endsWith('.linkedin.com')){
  if(/^\/(company|school)\/[^/]+(?:\/.*)?$/i.test(path))return {type:'linkedin',label:'LinkedIn organization page',value:'https://www.linkedin.com'+path,eligible:false};
  if(/^\/in\/[^/]+$/i.test(path)&&hiring.test(context)&&!excluded.test(context))return {type:'linkedin',label:'Published recruiting profile',value:'https://www.linkedin.com'+path,eligible:true};
  return null;
 }
 if(host==='wa.me'||host==='api.whatsapp.com'){
  if(!hiring.test(context)||excluded.test(context))return null;
  const number=host==='wa.me'?path.slice(1):u.searchParams.get('phone')||'';
  if(!/^\d{8,15}$/.test(number))return null;
  return {type:'whatsapp',label:'Published hiring WhatsApp',value:'https://wa.me/'+number,eligible:true};
 }
 // Public organization/social links only. Never follow, scrape, or infer who owns them.
 if(['facebook.com','instagram.com','x.com','twitter.com','youtube.com','threads.net','threads.com'].includes(host)&&path.length>1&&!/\/(?:share|sharer|sharer.php|intent|login|accounts|watch|status|stories|p|reel|reels|groups|messages|search)(?:\/|$)/i.test(path))return {type:'social',label:'Social page linked by employer (not a verified recruiter)',value:u.origin+path,eligible:false};
 return null;
}
export function extractContacts({blocks=[],links=[],sourceUrl=''}={}){
 const source=publicHttps(sourceUrl);const found=new Map();
 const add=(entry,context='')=>{if(!entry?.value)return;const key=entry.type+':'+entry.value.toLowerCase();if(found.size>=40&&!found.has(key))return;const old=found.get(key);if(old&&(old.eligible||!entry.eligible))return;found.set(key,{...entry,sourceUrl:source,evidence:textOnly(String(context).replace(/<[^>]*>?/g,' ')).slice(0,250)})};
 function email(value,context){
  value=value.trim().replace(/^mailto:/i,'').split('?')[0].replace(/[.,;:]+$/,'');try{value=decodeURIComponent(value)}catch{return}
  if(value.length>254||!value.match(/^[^\s<>@]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i)||excluded.test(context))return;
  let [local,domain]=value.toLowerCase().split('@');if(/^(?:privacy|legal|security|accessibility|accommodation|abuse|noreply|no-reply|dpo|complaints)(?:[._+-]|$)/.test(local)||/\.(?:png|jpeg|jpg|svg|gif|webp)$/.test(domain))return;
  if(hiring.test(context)||recruitmentAlias.test(local)){add({type:'email',label:'Published hiring email',value:value.toLowerCase(),eligible:true},context);return}
  if(generalAlias.test(local))add({type:'email',label:'General company contact (not verified for referrals)',value:value.toLowerCase(),eligible:false},context);
 }
 function phone(value,context){
  if(!hiring.test(context)||excluded.test(context)||!/\b(?:tel(?:ephone)?|phone|mobile|call|whatsapp)\b/i.test(context))return;
  const raw=value.replace(/^tel:/i,'').trim();let digits=raw.replace(/\D/g,'');if(digits.length<8||digits.length>15||!/^\+?[\d ().-]+$/.test(raw))return;
  if(!raw.startsWith('+')&&!/[ ().-]/.test(raw)&&digits.length!==10)return;
  add({type:'phone',label:'Published hiring phone',value:(raw.startsWith('+')?'+':'')+digits,eligible:true},context)
 }
 for(const value of blocks.slice(0,500)){
  const block=String(value??'').slice(0,4000);
  for(const match of block.matchAll(new RegExp(emailRE.source,'gi')))email(match[0],contextNear(block,match.index,match[0].length));
  for(const match of block.matchAll(/(?:\+\d{1,3}[ .-]?)?(?:\(?\d{2,5}\)?[ .-]){1,4}\d{2,5}|\+\d{8,15}|\b\d{10}\b/g)){const ctx=contextNear(block,match.index,match[0].length);phone(match[0],ctx)}
  for(const match of block.matchAll(/https:\/\/[^\s<>"')\]]+/gi)){let url=match[0].replace(/[.,;]+$/,'');const ctx=contextNear(block,match.index,url.length);add(safeSocial(url,ctx),ctx)}
 }
 for(const link of links.slice(0,400)){
  if(!link||typeof link.href!=='string')continue;const href=decodeEntities(link.href).trim().slice(0,2048),context=textOnly((link.text||'')+' '+(link.context||'')).slice(0,300);
  if(/^mailto:/i.test(href)){email(href,context);continue}
  if(/^tel:/i.test(href)){phone(href,/phone|tel|call|mobile/i.test(context)?context:context+' telephone');continue}
  add(safeSocial(href,context),context);
 }
 return [...found.values()].sort((a,b)=>Number(b.eligible)-Number(a.eligible)||a.type.localeCompare(b.type)).slice(0,20);
}
export function blocksAndLinks(raw){
 let html=String(raw??'').slice(0,250000);for(let i=0;i<2;i++)html=decodeEntities(html);
 html=html.replace(/<!--[\s\S]*?-->|<(script|style|form|template|noscript)\b[^>]*>[\s\S]*?<\/\1>/gi,' ');
 const segments=html.split(/<\/(?:p|li|div|h[1-6]|section|article|tr)>|<br\s*\/?\s*>|\n+/gi).slice(0,500);
 const blocks=[],links=[];
 for(const segment of segments){const content=cleanText(segment);if(content)blocks.push(content.slice(0,4000));
  for(const m of segment.matchAll(/<a\s[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)){const href=m[1]||m[2]||m[3],label=cleanText(m[4]);const position=content.indexOf(label);links.push({href,text:label,context:position>=0?contextNear(content,position,label.length):content.slice(0,250)})}
 }
 // Also process anchors spanning line breaks; keep only nearby visible context.
 for(const m of html.matchAll(/<a\s[^>]*?\bhref\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>([\s\S]*?)<\/a>/gi)){
  const label=cleanText(m[4]),near=cleanText(html.slice(Math.max(0,m.index-180),m.index+m[0].length+120)),pos=near.indexOf(label);
  links.push({href:m[1]||m[2]||m[3],text:label,context:pos>=0?contextNear(near,pos,label.length):near.slice(0,250)});
 }
 // Markdown link anchors provide context, including Firecrawl's normalized result.
 for(const block of blocks){for(const m of block.matchAll(/\[([^\]]{1,180})\]\((https:\/\/[^\s)]+|mailto:[^\s)]+|tel:[^\s)]+)\)/gi))links.push({href:m[2],text:m[1],context:contextNear(block,m.index,m[0].length)})}
 return {blocks,links};
}
