// Local developer preview. Production uses the explicit HTTPS PUBLIC_ORIGIN.
import {createJobPilotServer} from '../server.js';
const args=process.argv.slice(2);
const flag=name=>{const i=args.indexOf(name);return i>=0?args[i+1]:undefined};
const port=Number(flag('--port')||process.env.PORT||4173);
const host=flag('--host')||process.env.HOST||'0.0.0.0';
const managed=process.env.SITES_MANAGED_LINUX_CONTAINER==='1'&&args.includes('--strictPort');
const origin=process.env.PUBLIC_ORIGIN||(managed?'http://127.0.0.1:4173':'http://127.0.0.1:'+port);
const {server,db}=createJobPilotServer({origin});
server.listen(port,host,()=>console.log('JobPilot preview: '+origin+' (listener '+host+':'+port+')'));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0)}));
