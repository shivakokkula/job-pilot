// Local stdio bridge for MCP clients including Claude Desktop.
// JSON-RPC packets are newline-delimited; stdout is reserved for protocol data.
import {createInterface} from 'node:readline';
import {dispatchMcp} from '../worker/mcp.js';
const lines=createInterface({input:process.stdin,crlfDelay:Infinity});
for await(const line of lines){
 if(!line.trim())continue;
 try{
  if(line.length>32000){process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32600,message:'Request too large'}})+'\n');continue;}
  const msg=JSON.parse(line),res=await dispatchMcp(msg);
  if(res!==null)process.stdout.write(JSON.stringify(res)+'\n');
 }catch{process.stdout.write(JSON.stringify({jsonrpc:'2.0',id:null,error:{code:-32700,message:'Invalid JSON'}})+'\n')}
}
