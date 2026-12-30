// Gmail OAuth uses the narrow gmail.send scope. No read access or scraping.
// All external sends require a separate explicit reviewed-send action.
const e=new TextEncoder(), d=new TextDecoder();
const text=(x,n)=>typeof x==='string'?x.trim().slice(0,n):'';
export const validEmail=x=>typeof x==='string'&&x.length<=254&&/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(x);
const bytes64=b=>btoa(Array.from(b,x=>String.fromCharCode(x)).join(''));
const url64=b=>bytes64(b).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
const from64url=v=>Uint8Array.from(atob(v.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(v.length/4)*4,'=')),x=>x.charCodeAt(0));
const rand=()=>url64(crypto.getRandomValues(new Uint8Array(32)));
const hash=async v=>url64(new Uint8Array(await crypto.subtle.digest('SHA-256',e.encode(v))));
const query=(db,sql,...values)=>db.prepare(sql).bind(...values);
const first=(db,sql,...values)=>query(db,sql,...values).first();
const run=(db,sql,...values)=>query(db,sql,...values).run();
const endpoint='https://oauth2.googleapis.com/token',scope='https://www.googleapis.com/auth/gmail.send';
export function gmailConfigured(env){return !!(env.GMAIL_CLIENT_ID&&env.GMAIL_CLIENT_SECRET&&typeof env.GMAIL_TOKEN_SECRET==='string'&&env.GMAIL_TOKEN_SECRET.length>=32)}
async function cipherKey(secret){return crypto.subtle.importKey('raw',await crypto.subtle.digest('SHA-256',e.encode(secret)),{name:'AES-GCM'},false,['encrypt','decrypt'])}
export async function sealToken(secret,userId,token){const iv=crypto.getRandomValues(new Uint8Array(12));const ct=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:e.encode(userId)},await cipherKey(secret),e.encode(token));return url64(iv)+'.'+url64(new Uint8Array(ct))}
export async function unsealToken(secret,userId,value){const [iv,ct]=value.split('.');return d.decode(await crypto.subtle.decrypt({name:'AES-GCM',iv:from64url(iv),additionalData:e.encode(userId)},await cipherKey(secret),from64url(ct)))}
export function sanitizeOutreach(raw){
 const seen=new Set();
 return (Array.isArray(raw)?raw:[]).slice(0,250).filter(x=>x&&text(x.id,80)&&text(x.jobId,500)&&text(x.title,300)&&text(x.company,160)&&['email','linkedin'].includes(x.channel)).map(x=>({id:text(x.id,80),jobId:text(x.jobId,500),title:text(x.title,300),company:text(x.company,160),url:(()=>{try{let u=new URL(x.url);return u.protocol==='https:'&&!u.username&&!u.password?u.href:''}catch{return ''}})(),contact:text(x.contact,150),recipient:validEmail(x.recipient)?x.recipient.trim().toLowerCase():'',channel:x.channel,subject:text(x.subject,180).replace(/[\r\n]+/g,' '),message:text(x.message,5000),status:['Draft','Sent','Replied','Declined','Unknown'].includes(x.status)?x.status:'Draft',createdAt:text(x.createdAt,30),sentAt:text(x.sentAt,30),notes:text(x.notes,1200)})).filter(x=>!seen.has(x.id)&&seen.add(x.id));
}
function oauthRedirect(origin){return origin+'/api/gmail/callback'}
export async function startGmail(env,userId,origin){
 if(!gmailConfigured(env))throw Error('Gmail OAuth is not configured by the deployment owner.');
 const state=rand(),verifier=rand(),db=env.DB;
 await run(db,'DELETE FROM gmail_oauth_attempts WHERE user_id=? OR expires_at<?',userId,Date.now());
 await run(db,'INSERT INTO gmail_oauth_attempts(state_hash,user_id,verifier,expires_at) VALUES(?,?,?,?)',await hash(state),userId,verifier,Date.now()+600000);
 const u=new URL('https://accounts.google.com/o/oauth2/v2/auth');
 for(const [k,v] of Object.entries({client_id:env.GMAIL_CLIENT_ID,redirect_uri:oauthRedirect(origin),response_type:'code',scope,state,code_challenge:await hash(verifier),code_challenge_method:'S256',access_type:'offline',prompt:'consent',include_granted_scopes:'false'}))u.searchParams.set(k,v);
 return u.href;
}
async function tokenRequest(params,fetcher){const r=await fetcher(endpoint,{method:'POST',redirect:'error',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams(params),signal:AbortSignal.timeout(15000)});if(!r.ok)throw Error('Google authorization failed. Reconnect Gmail.');return r.json()}
export async function finishGmail(env,userId,origin,state,code,fetcher=fetch){
 if(!gmailConfigured(env)||!state||!code||state.length>200||code.length>3000)throw Error('Invalid OAuth callback');
 const db=env.DB;
 // Delete/return consumes a matching single-use state atomically.
 const row=await first(db,'DELETE FROM gmail_oauth_attempts WHERE state_hash=? AND user_id=? AND expires_at>? RETURNING verifier',await hash(state),userId,Date.now());
 if(!row)throw Error('OAuth request expired or already used');
 const t=await tokenRequest({client_id:env.GMAIL_CLIENT_ID,client_secret:env.GMAIL_CLIENT_SECRET,redirect_uri:oauthRedirect(origin),grant_type:'authorization_code',code,code_verifier:row.verifier},fetcher);
 if(!t.refresh_token||!String(t.scope||'').split(' ').includes(scope))throw Error('Gmail send permission was not granted');
 await run(db,'INSERT INTO gmail_connections(user_id,encrypted_token,created_at) VALUES(?,?,?) ON CONFLICT(user_id) DO UPDATE SET encrypted_token=excluded.encrypted_token,created_at=excluded.created_at',userId,await sealToken(env.GMAIL_TOKEN_SECRET,userId,t.refresh_token),Date.now());
}
export async function disconnectGmail(env,userId,fetcher=fetch){
 const row=await first(env.DB,'SELECT encrypted_token FROM gmail_connections WHERE user_id=?',userId);
 await run(env.DB,'DELETE FROM gmail_connections WHERE user_id=?',userId);
 await run(env.DB,'DELETE FROM gmail_oauth_attempts WHERE user_id=?',userId);
 if(!row||!gmailConfigured(env))return false;
 try{const token=await unsealToken(env.GMAIL_TOKEN_SECRET,userId,row.encrypted_token);const r=await fetcher('https://oauth2.googleapis.com/revoke',{method:'POST',redirect:'error',headers:{'content-type':'application/x-www-form-urlencoded'},body:new URLSearchParams({token}),signal:AbortSignal.timeout(12000)});return r.ok}catch{return false}
}
export function buildMime(to,subject,body){
 if(!validEmail(to)||!text(subject,180)||!text(body,5000)||/[\r\n]/.test(subject))throw Error('Invalid recipient, subject or message.');
 const encoded=bytes64(e.encode(subject));
 const wrapped=bytes64(e.encode(body)).match(/.{1,76}/g).join('\r\n');
 return url64(e.encode(['To: '+to,'Subject: =?UTF-8?B?'+encoded+'?=','MIME-Version: 1.0','Content-Type: text/plain; charset=UTF-8','Content-Transfer-Encoding: base64','',wrapped].join('\r\n')));
}
export async function sendReviewedEmail(env,userId,data,fetcher=fetch){
 const db=env.DB,to=text(data.recipient,254).toLowerCase(),subject=text(data.subject,180),body=text(data.message,5000),jobId=text(data.jobId,500);
 if(!gmailConfigured(env)||data.reviewed!==true||!jobId)throw Error('Connect Gmail and review the complete message before sending.');
 const raw=buildMime(to,subject,body),row=await first(db,'SELECT encrypted_token FROM gmail_connections WHERE user_id=?',userId);
 if(!row)throw Error('Connect Gmail before sending.');
 const dedup=await hash(jobId+'\n'+to);
 const old=await first(db,'SELECT status,message_id FROM gmail_deliveries WHERE user_id=? AND dedup_key=?',userId,dedup);
 if(old)return {status:old.status,messageId:old.message_id||null,duplicate:true};
 // Refresh before claiming the delivery; failure cannot create a sent email.
 const refresh=await unsealToken(env.GMAIL_TOKEN_SECRET,userId,row.encrypted_token);
 const token=await tokenRequest({client_id:env.GMAIL_CLIENT_ID,client_secret:env.GMAIL_CLIENT_SECRET,grant_type:'refresh_token',refresh_token:refresh},fetcher);
 if(!token.access_token)throw Error('Gmail authorization expired. Reconnect Gmail.');
 const claim=await first(db,'INSERT INTO gmail_deliveries(user_id,dedup_key,status,created_at) VALUES(?,?,?,?) ON CONFLICT(user_id,dedup_key) DO NOTHING RETURNING status',userId,dedup,'Unknown',Date.now());
 if(!claim){const previous=await first(db,'SELECT status,message_id FROM gmail_deliveries WHERE user_id=? AND dedup_key=?',userId,dedup);return {status:previous?.status||'Unknown',messageId:previous?.message_id||null,duplicate:true}}
 // Unknown is retained if the response is lost; never retry blindly.
 let response;
 try{response=await fetcher('https://gmail.googleapis.com/gmail/v1/users/me/messages/send',{method:'POST',redirect:'error',headers:{authorization:'Bearer '+token.access_token,'content-type':'application/json'},body:JSON.stringify({raw}),signal:AbortSignal.timeout(20000)})}catch{return {status:'Unknown',message:'Delivery uncertain. Check Gmail Sent before retrying.'}}
 if(!response.ok){if([400,401,403,404,429].includes(response.status)){await run(db,'DELETE FROM gmail_deliveries WHERE user_id=? AND dedup_key=?',userId,dedup);throw Error('Gmail rejected sending ('+response.status+'). Review your account and quota.')}return {status:'Unknown',message:'Delivery uncertain. Check Gmail Sent.'}}
 let result;try{result=await response.json()}catch{return {status:'Unknown',message:'Delivery uncertain. Check Gmail Sent.'}}
 if(!result.id)return {status:'Unknown',message:'Delivery uncertain. Check Gmail Sent.'};
 await run(db,'UPDATE gmail_deliveries SET status=?,message_id=? WHERE user_id=? AND dedup_key=?','Sent',text(result.id,180),userId,dedup);return {status:'Sent',messageId:text(result.id,180),duplicate:false};
}
