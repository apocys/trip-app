export function ownedDescendantSource({marker, readyFile, signals}) {
  const handlers = signals.map(signal => `process.on(${JSON.stringify(signal)},()=>{});`).join('');
  return `
const {writeFileSync}=require('node:fs');
process.title=${JSON.stringify(marker)};
${handlers}
writeFileSync(${JSON.stringify(readyFile)}, JSON.stringify({pid: process.pid, marker: ${JSON.stringify(marker)}, handlers: ${JSON.stringify(signals)}}));
setInterval(()=>{},1000);
`;
}
