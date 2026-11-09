import { createApp } from './app.mjs';
import { createAdminControl } from './admin-control.mjs';

const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
const host = process.env.HOST ?? '127.0.0.1';
if (!/^(?:[a-zA-Z0-9.-]+|::1|::)$/.test(host) || host.length > 253) throw new Error('HOST must be a hostname or IP address.');
let app, adminControl, activeSettings, shuttingDown = false, applying = false;
async function listen(settings) {
  if(shuttingDown)throw new Error('shutting-down');
  const next=createApp({env:settings.env,adminControl,onAdminApply:applySettings});
  try{
    await new Promise((resolve,reject)=>{next.once('error',reject);next.listen(port,host,()=>{next.removeListener('error',reject);resolve(undefined);});});
    if(shuttingDown){await next.shutdown();throw new Error('shutting-down');}
    app=next;activeSettings=settings;adminControl?.markApplied(settings.revision);
  }catch(error){await next.shutdown().catch(()=>{});throw error;}
}
async function applySettings(settings) {
  if(shuttingDown||applying)throw new Error('restart-unavailable');
  applying=true;
  const previous=activeSettings;
  // No new provider epoch may run before the previous physical work drains.
  // Durable admission files are never initialized or reset here.
  const deadline=setTimeout(()=>{console.error('Settings restart drain deadline reached.');app.closeAllConnections();process.exit(1);},10000);
  try{
    await app.shutdown();clearTimeout(deadline);
    if(shuttingDown)throw new Error('shutting-down');
    try{await listen(settings);}
    catch(error){if(!shuttingDown)await listen(previous);throw error;}
  }finally{clearTimeout(deadline);applying=false;}
}
try{
  adminControl=await createAdminControl({env:process.env});
  await listen(adminControl?.getEnvironment()??{env:{...process.env},revision:0});
  console.log(`Miloroute listening on port ${port}. Liveness: /api/health; provider status: /api/providers; deployment gates: /api/readiness.${adminControl?' Owner panel: /admin.':''}`);
}catch{console.error('Miloroute could not start. Check the private configuration and listener.');process.exit(1);}
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => {
  if (shuttingDown) return; shuttingDown = true;
  const deadline = setTimeout(() => { console.error('Shutdown deadline reached; physical work may remain.'); app.closeAllConnections(); process.exit(1); }, 10000);
  void app.shutdown().then(()=>{clearTimeout(deadline);process.exit(0);},()=>{clearTimeout(deadline);console.error('Shutdown failed; physical work may remain.');app.closeAllConnections();process.exit(1);});
});
