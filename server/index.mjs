import { createApp } from './app.mjs';

const port = Number(process.env.PORT ?? 4173);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT must be an integer from 1 to 65535.');
const app = createApp();
app.listen(port, '127.0.0.1', () => console.log(`Trip app available at http://127.0.0.1:${port} (provider road preview + sample itinerary planner)`));
for (const signal of ['SIGTERM', 'SIGINT']) process.on(signal, () => app.close(() => process.exit(0)));
