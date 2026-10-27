import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { MILO_CLIPS, hydrateMilo, setMiloState, resetMilo, releaseMilo, playMiloWelcome, setMiloPaused } from '../public/motion.mjs';

class ImageStub extends EventTarget {
  dataset = {};
  src = '';
  isConnected = true;
  width = 0;
  height = 0;
  handlers = {};
  visible = true;
  hasAttribute(name) { return this[name] > 0; }
  getBoundingClientRect() { return this.visible ? { width: 180, height: 180, bottom: 180, right: 180, top: 0, left: 0 } : { width: 0, height: 0, bottom: 0, right: 0, top: 0, left: 0 }; }
  addEventListener(name, handler, options) { this.handlers[name] = handler; super.addEventListener(name, handler, options); }
}
const media = new EventTarget();
media.matches = false;
const documentStub = new EventTarget();
documentStub.hidden = false;
const frames = new Map();
let frameId = 0;
let intersect;
globalThis.window = { innerHeight: 900, innerWidth: 1440, matchMedia: () => media, IntersectionObserver: true };
globalThis.document = documentStub;
globalThis.requestAnimationFrame = callback => { frames.set(++frameId, callback); return frameId; };
globalThis.cancelAnimationFrame = id => frames.delete(id);
globalThis.IntersectionObserver = class {
  constructor(callback) { intersect = callback; }
  observe() {}
  unobserve() {}
};
const subtree = image => ({ querySelectorAll: () => [image] });
function frame() { for (const [id, callback] of [...frames]) { frames.delete(id); callback(); } }
function cleanup(image) { releaseMilo(subtree(image)); media.matches = false; documentStub.hidden = false; frames.clear(); }

test('runtime assets preserve the supplied bytes and clip timings', async () => {
  const manifest = JSON.parse(await readFile(new URL('../design/mascot/mascot-kit/manifest.json', import.meta.url), 'utf8'));
  const checksums = await readFile(new URL('../design/mascot/mascot-kit/SHA256SUMS', import.meta.url), 'utf8');
  for (const clip of manifest.clips) {
    const state = clip.name.toLowerCase();
    assert.equal(MILO_CLIPS[state].durationMs, clip.duration * 1000);
    for (const [source, destination] of [[clip.files.mobile, `${state}-256.webp`], [clip.files.poster, `${state}.png`]]) {
      const bytes = await readFile(new URL(`../public/assets/mascot/${destination}`, import.meta.url));
      const expected = checksums.split('\n').find(line => line.endsWith(`  ${source}`)).split('  ')[0];
      assert.equal(createHash('sha256').update(bytes).digest('hex'), expected);
    }
  }
});

test('hydration reserves layout and welcomes once without preloading animation clips', () => {
  const image = new ImageStub();
  const root = subtree(image);
  hydrateMilo(root);
  assert.equal(image.width, 256);
  assert.equal(image.height, 256);
  assert.equal(image.src, '/assets/mascot/idle.png');
  assert.equal(frames.size, 0);
  playMiloWelcome(root);
  frame();
  assert.equal(image.src, '/assets/mascot/hello-256.webp');
  resetMilo(image);
  playMiloWelcome(root);
  assert.equal(image.src, '/assets/mascot/idle.png');
  assert.equal(frames.size, 0);
  assert.equal(setMiloState(image, 'toString'), false);
  cleanup(image);
});

test('repeated idle resets do not measure layout or restart poster decoding', () => {
  const image = new ImageStub();
  let layoutReads = 0, sourceWrites = 0, stateWrites = 0, source = '';
  const bounds = image.getBoundingClientRect.bind(image);
  image.getBoundingClientRect = () => { layoutReads++; return bounds(); };
  Object.defineProperty(image, 'src', { get: () => source, set: value => { sourceWrites++; source = value; } });
  image.dataset = new Proxy(image.dataset, { set(target, key, value) { stateWrites++; target[key] = value; return true; } });
  setMiloState(image, 'think');
  frame();
  const lateLoad = image.handlers.load;
  resetMilo(image);
  const settled = { layoutReads, sourceWrites, stateWrites };
  for (let key = 0; key < 12; key++) assert.equal(resetMilo(image), true);
  lateLoad();
  assert.deepEqual({ layoutReads, sourceWrites, stateWrites }, settled);
  assert.equal(image.src, '/assets/mascot/idle.png');
  assert.equal(image.dataset.miloPlaying, 'false');
  assert.equal(frames.size, 0);
  setMiloState(image, 'confirm');
  frame();
  image.dispatchEvent(new Event('load'));
  assert.equal(image.dataset.miloPlaying, 'true', 'a later real event can still play');
  cleanup(image);
});

test('completed events return to a still and stale loads cannot restart a settled query', context => {
  context.mock.timers.enable({ apis: ['setTimeout'] });
  const image = new ImageStub();
  setMiloState(image, 'celebrate');
  frame();
  image.dispatchEvent(new Event('load'));
  assert.equal(image.dataset.miloPlaying, 'true');
  context.mock.timers.tick(2500);
  assert.equal(image.src, '/assets/mascot/celebrate.png');
  assert.equal(image.dataset.miloPlaying, 'false');
  setMiloState(image, 'think');
  frame();
  const lateLoad = image.handlers.load;
  resetMilo(image);
  lateLoad();
  assert.equal(image.src, '/assets/mascot/idle.png');
  assert.equal(image.dataset.miloPlaying, 'false');
  cleanup(image);
});

test('reduced motion and visibility stop decoding; only an active query resumes', () => {
  const image = new ImageStub();
  media.matches = true;
  setMiloState(image, 'celebrate');
  frame();
  assert.equal(image.src, '/assets/mascot/celebrate.png');
  media.matches = false;
  media.dispatchEvent(new Event('change'));
  frame();
  assert.equal(image.src, '/assets/mascot/celebrate.png');
  setMiloState(image, 'think');
  frame();
  documentStub.hidden = true;
  documentStub.dispatchEvent(new Event('visibilitychange'));
  assert.equal(image.src, '/assets/mascot/think.png');
  documentStub.hidden = false;
  documentStub.dispatchEvent(new Event('visibilitychange'));
  frame();
  assert.equal(image.src, '/assets/mascot/think-256.webp');
  intersect([{ target: image, isIntersecting: false }]);
  assert.equal(image.src, '/assets/mascot/think.png');
  resetMilo(image);
  intersect([{ target: image, isIntersecting: true }]);
  frame();
  assert.equal(image.src, '/assets/mascot/idle.png');
  cleanup(image);
});

test('released or detached markup cannot receive pending animation callbacks', () => {
  const image = new ImageStub();
  setMiloState(image, 'hop');
  releaseMilo(subtree(image));
  frame();
  assert.equal(image.dataset.miloPlaying, 'false');
  const detached = new ImageStub();
  setMiloState(detached, 'fly');
  detached.isConnected = false;
  hydrateMilo({ querySelectorAll: () => [] });
  frame();
  assert.equal(detached.dataset.miloPlaying, 'false');
  cleanup(detached);
});

test('confirmation is brief, typing cancels it, and stale image events cannot restart it', context => {
  context.mock.timers.enable({apis:['setTimeout']});
  const image=new ImageStub();
  assert.equal(setMiloState(image,'confirm'),true);
  frame();image.dispatchEvent(new Event('load'));
  assert.equal(image.dataset.miloPlaying,'true');
  const stale=image.handlers.load;resetMilo(image);stale();
  assert.equal(image.dataset.miloState,'idle');assert.equal(image.dataset.miloPlaying,'false');
  setMiloState(image,'warning');frame();image.dispatchEvent(new Event('load'));
  context.mock.timers.tick(900);assert.equal(image.dataset.miloPlaying,'false');
  assert.equal(image.src,'/assets/mascot/idle.png');cleanup(image);
});


test('manual pause stops a pending request and gestures; fallback cannot replay stale motion', () => {
 const image=new ImageStub();setMiloState(image,'think');frame();image.dispatchEvent(new Event('load'));
 setMiloPaused(true);assert.equal(image.dataset.miloPlaying,'false');assert.equal(image.src,'/assets/mascot/think.png');
 setMiloPaused(false);frame();assert.equal(image.src,'/assets/mascot/think-256.webp');
 image.dispatchEvent(new Event('error'));assert.equal(image.src,'/assets/mascot/think.png');
 image.dispatchEvent(new Event('error'));assert.equal(image.src,'/assets/milo.png');
 setMiloState(image,'confirm');frame();image.dispatchEvent(new Event('load'));setMiloPaused(true);setMiloPaused(false);frame();
 assert.equal(image.dataset.miloPlaying,'false');assert.equal(image.src,'/assets/mascot/idle.png');cleanup(image);
});

// Exact end boundaries catch controller/CSS drift that could truncate a pose or leave it running.
for (const [state,durationMs] of Object.entries({confirm:250,notice:250,warning:300,error:350})) {
 test(`${state} settles once at its short feedback boundary`, async context => {
  context.mock.timers.enable({apis:['setTimeout']});
  const image=new ImageStub();setMiloState(image,state);frame();image.dispatchEvent(new Event('load'));
  context.mock.timers.tick(durationMs-1);assert.equal(image.dataset.miloPlaying,'true');
  context.mock.timers.tick(1);assert.equal(image.dataset.miloPlaying,'false');
  const css=await readFile(new URL('../public/milo-motion.css',import.meta.url),'utf8');
  const declaration=css.match(new RegExp('\\[data-milo-state='+state+'\\]\\{animation:[^}]+'))?.[0];
  assert.ok(declaration?.includes(` ${durationMs}ms `),'CSS and playback deadline must agree');
  cleanup(image);
 });
}
