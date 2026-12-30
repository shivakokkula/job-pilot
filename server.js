import { createServer } from 'node:http';
import { DatabaseSync } from 'node:sqlite';
import { mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { Readable } from 'node:stream';
import worker from './worker/index.js';

const root=dirname(fileURLToPath(import.meta.url));
export function openDatabase(file=':memory:'){
 if(file!==':memory:')mkdirSync(dirname(resolve(file)),{recursive:true});
 const sqlite=new DatabaseSync(file);sqlite.exec('PRAGMA foreign_keys = ON; PRAGMA busy_timeout = 5000; PRAGMA journal_mode = WAL;');
 sqlite.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY);');
 for(const name of readdirSync(resolve(root,'drizzle')).filter(x=>x.endsWith('.sql')).sort()){
  if(sqlite.prepare('SELECT name FROM schema_migrations WHERE name=?').get(name))continue;
  sqlite.exec('BEGIN');try{sqlite.exec(readFileSync(resolve(root,'drizzle',name),'utf8'));sqlite.prepare('INSERT INTO schema_migrations(name) VALUES(?)').run(name);sqlite.exec('COMMIT')}catch(e){sqlite.exec('ROLLBACK');throw e}
 }
 class Query{constructor(sql,values=[]){this.sql=sql;this.values=values}bind(...values){return new Query(this.sql,values)}async first(){return sqlite.prepare(this.sql).get(...this.values)||null}async run(){return sqlite.prepare(this.sql).run(...this.values)}}
 return {prepare:sql=>new Query(sql),batch:async qs=>{sqlite.exec('BEGIN');try{const results=qs.map(q=>sqlite.prepare(q.sql).run(...q.values));sqlite.exec('COMMIT');return results}catch(e){sqlite.exec('ROLLBACK');throw e}},close:()=>sqlite.close(),sqlite};
}
export function createJobPilotServer({db=openDatabase(process.env.DATABASE_FILE||'data/jobpilot.sqlite'),origin=process.env.PUBLIC_ORIGIN||'http://localhost:3000',firecrawlKey=process.env.FIRECRAWL_API_KEY}={}){
 const base=new URL(origin);
 if(!['http:','https:'].includes(base.protocol)||base.pathname!=='/'||base.search||base.hash)throw new Error('PUBLIC_ORIGIN must be an origin like https://example.com');
 if(process.env.NODE_ENV==='production'&&base.protocol!=='https:')throw new Error('Production requires PUBLIC_ORIGIN=https://your-public-domain');
 // Set only for a known trusted reverse proxy IP. Never trust arbitrary forwarded addresses.
 const trustedProxy=process.env.TRUSTED_PROXY_IP;
 const server=createServer(async(req,res)=>{
  try{
   if(!req.url?.startsWith('/')||req.url.startsWith('//')){res.writeHead(400).end('Invalid request');return}
   let h=new Headers();for(const [key,value] of Object.entries(req.headers)){if(value!==undefined&&!['cf-connecting-ip','x-jobpilot-client-ip','x-forwarded-for','forwarded'].includes(key))h.set(key,Array.isArray(value)?value.join(', '):value)}
   let ip=req.socket.remoteAddress||'unknown';if(trustedProxy&&trustedProxy===ip){let v=String(req.headers['x-forwarded-for']||'').split(',')[0].trim();if(/^[0-9a-f:.]{1,45}$/i.test(v))ip=v}h.set('x-jobpilot-client-ip',ip);
   const request=new Request(base.origin+req.url,{method:req.method,headers:h,...(!['GET','HEAD'].includes(req.method)?{body:Readable.toWeb(req),duplex:'half'}:{})});
   const response=await worker.fetch(request,{DB:db,FIRECRAWL_API_KEY:firecrawlKey,GEMINI_API_KEY:process.env.GEMINI_API_KEY,GEMINI_MODEL:process.env.GEMINI_MODEL,GMAIL_CLIENT_ID:process.env.GMAIL_CLIENT_ID,GMAIL_CLIENT_SECRET:process.env.GMAIL_CLIENT_SECRET,GMAIL_TOKEN_SECRET:process.env.GMAIL_TOKEN_SECRET});
   res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
  }catch{if(!res.headersSent)res.writeHead(500,{'content-type':'application/json','cache-control':'no-store'});res.end(JSON.stringify({error:'Server error'}))}
 });
 server.headersTimeout=15000;server.requestTimeout=40000;
 return {server,db};
}
if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url)){const {server,db}=createJobPilotServer();const port=Number(process.env.PORT||3000);server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('JobPilot listening on port '+port));for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0)}))}
