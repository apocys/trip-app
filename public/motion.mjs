/** Supplied rendered motion; the source Blender/GLB kit is archived in design/mascot. */
export const MILO_CLIPS = Object.freeze({
  confirm: Object.freeze({ durationMs: 250, loop: false }),
  notice: Object.freeze({ durationMs: 250, loop: false }),
  warning: Object.freeze({ durationMs: 300, loop: false }),
  error: Object.freeze({ durationMs: 350, loop: false }),
  idle: Object.freeze({ durationMs: 3000, loop: false }),
  hello: Object.freeze({ durationMs: 2500, loop: false }),
  think: Object.freeze({ durationMs: 3000, loop: true }),
  celebrate: Object.freeze({ durationMs: 2500, loop: false }),
  hop: Object.freeze({ durationMs: 1500, loop: false }),
  fly: Object.freeze({ durationMs: 3000, loop: false }),
});

/** @typedef {keyof typeof MILO_CLIPS} MiloState */
/** @typedef {{image: HTMLImageElement, state: MiloState, token: number, timer: ReturnType<typeof setTimeout>|null, frame: number|null, onLoad: (()=>void)|null, onError: (()=>void)|null, inViewport: boolean, completed: boolean, welcomed: boolean}} Mount */
/** @type {WeakMap<HTMLImageElement, Mount>} */
const mounts = new WeakMap();
/** @type {Set<Mount>} */
const active = new Set();
/** @type {MediaQueryList|null} */
let motionPreference = null;
/** @type {IntersectionObserver|null} */
let observer = null;
let listening = false;
let manuallyPaused = false;

/** @param {MiloState} state */
const gesture = state => ['confirm','notice','warning','error'].includes(state);
const poster = (state) => `/assets/mascot/${gesture(state)?'idle':state}.png`;
/** @param {MiloState} state */
const animation = (state) => gesture(state)?poster(state):`/assets/mascot/${state}-256.webp`;

/** @param {HTMLImageElement} image */
function inView(image) {
  const rect = image.getBoundingClientRect();
  return rect.width > 0 && rect.height > 0 && rect.bottom > 0 && rect.right > 0
    && rect.top < window.innerHeight && rect.left < window.innerWidth;
}

/** @param {Mount} mount */
function cancelPlayback(mount) {
  mount.token += 1;
  if (mount.timer !== null) clearTimeout(mount.timer);
  if (mount.frame !== null) cancelAnimationFrame(mount.frame);
  if (mount.onLoad) mount.image.removeEventListener('load', mount.onLoad);
  if (mount.onError) mount.image.removeEventListener('error', mount.onError);
  mount.timer = null;
  mount.frame = null;
  mount.onLoad = null;
  mount.onError = null;
  mount.image.dataset.miloPlaying = 'false';
}

/** @param {Mount} mount */
function showPoster(mount) {
  mount.image.src = poster(mount.state);
  // An unsupported/corrupt still falls back to the original artwork once.
  const fallback = () => {
    mount.image.removeEventListener('error', fallback);
    mount.image.src = '/assets/milo.png';
  };
  mount.onError = fallback;
  mount.image.addEventListener('error', fallback, { once: true });
}

/** @param {Mount} mount */
function updatePlayback(mount) {
  cancelPlayback(mount);
  showPoster(mount);
  const canPlay = mount.state !== 'idle' && !mount.completed && !motionPreference?.matches
    && !document.hidden && !manuallyPaused && mount.inViewport;
  if (!canPlay) return;
  const token = mount.token;
  // A frame with the still resets the animated image decoder without busting its cache.
  mount.frame = requestAnimationFrame(() => {
    mount.frame = null;
    if (token !== mount.token || !active.has(mount)) return;
    if (mount.onError) mount.image.removeEventListener('error', mount.onError);
    mount.onError = () => {
      if (token !== mount.token) return;
      mount.completed = true;
      updatePlayback(mount);
    };
    mount.onLoad = () => {
      if (token !== mount.token) return;
      mount.image.dataset.miloPlaying = 'true';
      if (!MILO_CLIPS[mount.state].loop) {
        mount.timer = setTimeout(() => {
          if (token !== mount.token) return;
          mount.completed = true;
          updatePlayback(mount);
        }, MILO_CLIPS[mount.state].durationMs);
      }
    };
    mount.image.addEventListener('load', mount.onLoad, { once: true });
    mount.image.addEventListener('error', mount.onError, { once: true });
    mount.image.src = animation(mount.state);
  });
}

function suspendChanged() {
  for (const mount of active) {
    if ((document.hidden || motionPreference?.matches || manuallyPaused) && !MILO_CLIPS[mount.state].loop) mount.completed = true;
    updatePlayback(mount);
  }
}

function startWatching() {
  if (listening) return;
  listening = true;
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)');
  motionPreference.addEventListener('change', suspendChanged);
  document.addEventListener('visibilitychange', suspendChanged);
  if ('IntersectionObserver' in window) {
    observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const mount = mounts.get(/** @type {HTMLImageElement} */ (entry.target));
        if (!mount || mount.inViewport === entry.isIntersecting) continue;
        mount.inViewport = entry.isIntersecting;
        if (!entry.isIntersecting && !MILO_CLIPS[mount.state].loop) mount.completed = true;
        updatePlayback(mount);
      }
    });
  }
}

/** @param {HTMLImageElement} image */
function mountMilo(image) {
  const existing = mounts.get(image);
  if (existing) return existing;
  startWatching();
  if (!image.hasAttribute('width')) image.width = 256;
  if (!image.hasAttribute('height')) image.height = 256;
  image.decoding = 'async';
  /** @type {Mount} */
  const mount = {
    image, state: /** @type {MiloState} */ ('idle'), token: 0, timer: null,
    frame: null, onLoad: null, onError: null, inViewport: inView(image), completed: false, welcomed: false,
  };
  mounts.set(image, mount);
  active.add(mount);
  image.dataset.miloState = 'idle';
  updatePlayback(mount);
  observer?.observe(image);
  return mount;
}

/** Mount replacement markup without starting animations or preloading clips.
 * @param {ParentNode} root
 */
export function hydrateMilo(root = document) {
  // Rendering may remove old nodes before callers can explicitly release them.
  for (const mount of active) if (!mount.image.isConnected) unmount(mount);
  for (const image of root.querySelectorAll('img[data-milo]')) mountMilo(/** @type {HTMLImageElement} */ (image));
}

/** Start a real product event. Reset Think when its actual request settles.
 * @param {HTMLImageElement|null} image
 * @param {MiloState} state
 */
export function setMiloState(image, state) {
  if (!image || !Object.hasOwn(MILO_CLIPS, state)) return false;
  const mount = mountMilo(image);
  // Typing repeatedly requests idle. Keep its settled poster without measuring
  // layout or restarting image decoding; real animation events still restart.
  if (state === 'idle' && mount.state === 'idle') return true;
  mount.state = state;
  mount.inViewport = inView(image);
  mount.completed = !MILO_CLIPS[state].loop && (document.hidden || !!motionPreference?.matches || manuallyPaused || !mount.inViewport);
  image.dataset.miloState = state;
  updatePlayback(mount);
  return true;
}

/** A short welcome once per mounted image; call only on initial entry.
 * @param {ParentNode} root
 */
export function playMiloWelcome(root = document) {
  hydrateMilo(root);
  for (const image of root.querySelectorAll('img[data-milo]')) {
    const mount = mounts.get(/** @type {HTMLImageElement} */ (image));
    if (mount && !mount.welcomed) {
      mount.welcomed = true;
      setMiloState(mount.image, 'hello');
    }
  }
}

/** @param {HTMLImageElement|null} image */
export function resetMilo(image) { return setMiloState(image, 'idle'); }

/** @param {Mount} mount */
function unmount(mount) {
  cancelPlayback(mount);
  observer?.unobserve(mount.image);
  mounts.delete(mount.image);
  active.delete(mount);
}

/** Clean up before replacing a subtree. Hydration also prunes disconnected images.
 * @param {ParentNode} root
 */
export function releaseMilo(root = document) {
  for (const image of root.querySelectorAll('img[data-milo]')) {
    const mount = mounts.get(/** @type {HTMLImageElement} */ (image));
    if (mount) unmount(mount);
  }
}

/** Pause all motion explicitly without overriding the operating-system preference. */
export function setMiloPaused(paused) { manuallyPaused=Boolean(paused); suspendChanged(); }
