// Local developer preview. Production continues to require an explicit HTTPS
// PUBLIC_ORIGIN and uses server.js directly.
import {createJobPilotServer} from '../server.js';
const port=Number(process.env.PORT||4173);
const origin=process.env.PUBLIC_ORIGIN||'http://127.0.0.1:'+port;
const {server,db}=createJobPilotServer({origin});
server.listen(port,process.env.HOST||'0.0.0.0',()=>console.log('JobPilot preview: '+origin));
for(const signal of ['SIGINT','SIGTERM'])process.on(signal,()=>server.close(()=>{db.close();process.exit(0)}));
