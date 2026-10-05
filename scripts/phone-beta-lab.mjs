/** TEST ONLY. Isolated usability lab; never import into the product server. */
import http from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {startTripMealFixture,dates,origin,destination} from './fixtures/trip-meal-preparation-e2e.mjs';

// This dedicated process must never call an actual supplier, including a future
// fixture fallback. HTTP forwarding below is restricted to its own loopback app.
globalThis.fetch=async()=>{throw new Error('External fetch disabled in TEST ONLY phone lab');};
// Keep restaurant identities stable for matching sampled points across arms.
const fixture=await startTripMealFixture({freshEvSessions:true});fixture.state.hours=5;
const html=await readFile(new URL('../public/index.html',import.meta.url),'utf8');
const files=new Map([
 ['/',['phone-beta-lab.html','text/html; charset=utf-8']],
 ['/__lab/lab.js',['phone-beta-lab.js','text/javascript; charset=utf-8']],
 ['/__lab/lab.css',['phone-beta-lab.css','text/css; charset=utf-8']],
 ['/__lab/scorecard.csv',['../../docs/assets/phone-beta-ab-scorecard.csv','text/csv; charset=utf-8']],
]);
const scenario={date:dates.departure,time:'10:30',zone:'Europe/Paris',origin:origin.label,destination:destination.label,routeHours:5,testOnly:true};
const send=(res,status,type,data)=>{res.writeHead(status,{'Content-Type':type,'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','X-Miloroute-Test-Lab':'synthetic-only','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'"});res.end(data);};
const server=http.createServer(async(req,res)=>{
 try{
  if(!req.url?.startsWith('/')||req.url.startsWith('//')||req.url.includes('\\'))return send(res,400,'text/plain','Local paths only');
  const url=new URL(req.url,'http://localhost');
  if(['/sw.js','/manifest.webmanifest','/shell-manifest.json'].includes(url.pathname))return send(res,404,'text/plain','Test lab has no offline shell or install.');
  if(url.pathname==='/__lab/scenario')return send(res,200,'application/json',JSON.stringify(scenario));
  if(files.has(url.pathname)){
   if(req.method!=='GET')return send(res,405,'text/plain','GET only');
   const [name,type]=files.get(url.pathname);
   if(type.startsWith('text/csv'))res.setHeader('Content-Disposition','attachment; filename="miloroute-phone-ab-scorecard.csv"');
   return send(res,200,type,await readFile(new URL('./fixtures/'+name,import.meta.url)));
  }
  if(url.pathname==='/trial'){
   const variant=url.searchParams.get('variant');
   if(!['a','b'].includes(variant))return send(res,400,'text/plain','Choose A or B from the test lab.');
   const label=variant==='a'?'A · Easy / Simple':'B · Customize / Personnaliser';
   const decorated=html.replace('<body ',`<body data-phone-lab="${variant}" `)
    .replace('<link rel="manifest" href="/manifest.webmanifest">','<link rel="stylesheet" href="/__lab/lab.css">')
    .replace('<script type="module" src="/app.js"></script>','<script type="module" src="/app.js"></script><script type="module" src="/__lab/lab.js"></script>')
    .replace('miloroute<span class="brand-dot">.</span>','<span>miloroute<span class="brand-dot">.</span><small class="lab-label">TEST ONLY · '+label+'</small></span>')
    .replace('aria-label="Miloroute home"','aria-label="Test lab instructions and fresh trial"');
   return send(res,200,'text/html; charset=utf-8',decorated);
  }
  // No open proxy: all paths go exclusively to this process's synthetic app.
  if(url.pathname==='/index.html')return send(res,400,'text/plain','Start a labelled trial from /.');
  const target=new URL(fixture.base);target.pathname=url.pathname;target.search=url.search;
  // Preserve the browser-facing Host so the app's original same-origin guards
  // still compare it with Origin. The network destination remains fixed above.
  const upstream=http.request(target,{method:req.method,headers:req.headers},incoming=>{
   res.writeHead(incoming.statusCode,{...incoming.headers,'Cache-Control':'no-store','Referrer-Policy':'no-referrer','X-Miloroute-Test-Lab':'synthetic-only','Content-Security-Policy':"default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; font-src 'self'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'; form-action 'self'"});incoming.pipe(res);
  });
  upstream.setTimeout(120000,()=>upstream.destroy(new Error('Test lab request timeout')));
  upstream.on('error',()=>{if(!res.headersSent)send(res,502,'text/plain','Test lab request unavailable.');else res.destroy();});
  res.on('close',()=>upstream.destroy());req.pipe(upstream);
 }catch{if(!res.headersSent)send(res,500,'text/plain','Test lab unavailable.');else res.destroy();}
});
const port=Number(process.env.PHONE_LAB_PORT??4292);
if(!Number.isInteger(port)||port<0||port>65535)throw new RangeError('Invalid PHONE_LAB_PORT');
server.listen(port,'127.0.0.1',()=>console.log(JSON.stringify({testOnly:true,productionReady:false,port:(/** @type {import('node:net').AddressInfo} */(server.address())).port,entry:'/',variants:['/trial?variant=a','/trial?variant=b'],date:scenario.date,source:fileURLToPath(import.meta.url)})));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,async()=>{server.closeAllConnections();await new Promise(resolve=>server.close(resolve));await fixture.close();process.exit(0);});
