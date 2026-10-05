import { createApp } from './app.mjs';

const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
const host = process.env.HOST ?? '127.0.0.1';
if (!/^(?:[a-zA-Z0-9.-]+|::1|::)$/.test(host) || host.length > 253) throw new Error('HOST must be a hostname or IP address.');
const app = createApp();
app.listen(port, host, () => console.log(`Miloroute listening on port ${port}. Liveness: /api/health; provider status: /api/providers; deployment gates: /api/readiness.`));
let shuttingDown = false;
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => {
  if (shuttingDown) return; shuttingDown = true;
  const deadline = setTimeout(() => { console.error('Shutdown deadline reached; physical work may remain.'); app.closeAllConnections(); process.exit(1); }, 10000);
  void app.shutdown().then(()=>{clearTimeout(deadline);process.exit(0);},()=>{clearTimeout(deadline);console.error('Shutdown failed; physical work may remain.');app.closeAllConnections();process.exit(1);});
});
