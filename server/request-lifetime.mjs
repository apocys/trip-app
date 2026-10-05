/** @typedef {'PLANNING_DEADLINE'|'PLANNING_ALLOWANCE'|'PLANNING_OPERATION'} PlanningLimitCode */
/** @typedef {{check():void, admit(provider:string):{commit():void, release():void}, trackDrain?:(promise:Promise<void>)=>void}} PlanningAllowance */
/** @typedef {{signal?: AbortSignal, check?: ()=>void, allowance?: PlanningAllowance, principal?:string, trackDrain?:(promise:Promise<void>)=>void}} RequestOptions */
export class PlanningLimitError extends Error {
  /** @param {PlanningLimitCode} code @param {number} [status] @param {string} [message] */
  constructor(code = 'PLANNING_OPERATION', status = code === 'PLANNING_DEADLINE' ? 504 : code === 'PLANNING_ALLOWANCE' ? 429 : 410, message = code === 'PLANNING_DEADLINE' ? 'Planning deadline reached.' : code === 'PLANNING_ALLOWANCE' ? 'Planning allowance reached.' : 'Planning operation unavailable.') {
    super(message); this.name = 'PlanningLimitError'; this.code = code; this.status = status;
  }
}
/** @param {AbortSignal} signal */
function signalError(signal) { return signal.reason instanceof PlanningLimitError ? signal.reason : abortError(); }

/** An owned planning deadline races response delivery without pretending physical work stopped.
 * @param {{signal?:AbortSignal,timeoutMs?:number,check?:()=>void,monotonicNow?:()=>number}} [options]
 */
export function createRequestLifetime({signal: incoming, timeoutMs = 28000, check: authority, monotonicNow = () => performance.now()} = {}) {
  if (!Number.isFinite(timeoutMs) || timeoutMs <= 0 || timeoutMs > 2147483647) throw new PlanningLimitError('PLANNING_OPERATION',400);
  const started = monotonicNow(); if (!Number.isFinite(started)) throw new PlanningLimitError('PLANNING_OPERATION',400);
  const deadline = started + timeoutMs, controller = new AbortController(), signal = incoming ? AbortSignal.any([incoming,controller.signal]) : controller.signal;
  const outstanding = new Set(); let lastTime = started;
  const expire = () => controller.abort(new PlanningLimitError('PLANNING_DEADLINE'));
  const timer = setTimeout(expire,timeoutMs);
  const check = () => {
    if (signal.aborted) throw signalError(signal);
    const now = monotonicNow();
    if (!Number.isFinite(now) || now < lastTime) { controller.abort(new PlanningLimitError('PLANNING_OPERATION',410)); throw signalError(signal); }
    lastTime = now; if (now >= deadline) { expire(); throw signalError(signal); }
    authority?.();
  };
  const track = promise => {
    const actual = Promise.resolve(promise); outstanding.add(actual);
    void actual.then(()=>outstanding.delete(actual),()=>outstanding.delete(actual)); return actual;
  };
  const wait = async promise => {
    const actual = track(Promise.resolve(promise).then(async value=>{
      if (signal.aborted && typeof value?.body?.cancel === 'function') await value.body.cancel().catch(()=>{});
      return value;
    })); let listener, value;
    try {
      check();
      const cancelled = new Promise((_,reject)=>{listener=()=>reject(signalError(signal));signal.addEventListener('abort',listener,{once:true});});
      value = await Promise.race([actual,cancelled]); check(); return value;
    } catch (error) {
      if (typeof value?.body?.cancel === 'function') void track(value.body.cancel()).catch(()=>{});
      throw error;
    } finally { if (listener) signal.removeEventListener('abort',listener); }
  };
  return {signal,check,wait,track,dispose:()=>clearTimeout(timer),drain:async()=>{while(outstanding.size)await Promise.allSettled([...outstanding]);}};
}

/** Per-caller authority is separate from a coalesced supplier operation. */
export function checkRequest(/** @type {RequestOptions} */ options = {}) {
  if (options.signal?.aborted) throw signalError(options.signal);
  options.check?.(); options.allowance?.check();
}

function abortError() { return new DOMException('Request cancelled.', 'AbortError'); }

export function createRequestCoalescer({ pending = new Map(), maxPending = 2, clone = value => structuredClone(value) } = {}) {
  function run(key, /** @type {RequestOptions} */ options = {}, task, busyValue, /** @type {{onDrain?:()=>void}} */ { onDrain } = {}) {
    checkRequest(options);
    let entry = pending.get(key);
    if (entry && (entry.controller.signal.aborted || entry.finished)) return Promise.resolve(clone(busyValue));
    if (!entry) {
      if (pending.size >= maxPending) return Promise.resolve(clone(busyValue));
      /** @type {()=>void} */ let resolveDrain;
      /** @type {Promise<void>} */ const drain = new Promise(resolve=>{resolveDrain=resolve;});
      entry = { controller: new AbortController(), subscribers: new Set(), outstanding: new Set(), finished: false, drain, resolveDrain };
      pending.set(key, entry);
      const owned = entry;
      const prune = () => {
        let reason;
        for (const subscriber of owned.subscribers) {
          try { checkRequest(subscriber.options); }
          catch (error) { reason ??= error; subscriber.settle(false, error); }
        }
        if (!owned.subscribers.size) owned.controller.abort(reason ?? abortError());
        if (owned.controller.signal.aborted) throw owned.controller.signal.reason ?? abortError();
      };
      const track = promise => {
        const tracked = Promise.resolve(promise);
        owned.outstanding.add(tracked);
        void tracked.then(() => owned.outstanding.delete(tracked), () => owned.outstanding.delete(tracked));
        return tracked;
      };
      const scoped = signal => {
        const check = () => { prune(); if (signal.aborted) throw signal.reason ?? abortError(); };
        const wait = async promise => {
          const actual = track(Promise.resolve(promise).then(async value => {
            if (signal.aborted && typeof value?.body?.cancel === 'function') await value.body.cancel().catch(() => {});
            return value;
          })); let listener;
          let value;
          try {
            check();
            const cancelled = new Promise((_, reject) => { listener = () => reject(signal.reason ?? abortError()); signal.addEventListener('abort', listener, { once: true }); });
            value = await Promise.race([actual, cancelled]); check(); return value;
          } catch (error) {
            if (typeof value?.body?.cancel === 'function') void track(value.body.cancel()).catch(() => {});
            throw error;
          } finally { if (listener) signal.removeEventListener('abort', listener); }
        };
        const readText = async (response, maxBytes) => {
          check();
          if (!response.ok || !response.body || Number(response.headers.get('content-length')) > maxBytes) {
            if (response.body) void track(response.body.cancel()).catch(() => {});
            throw new Error('provider-response');
          }
          const reader = response.body.getReader(); const chunks = []; let bytes = 0;
          let cancellation;
          const cancel = () => { cancellation ??= track(reader.cancel()); void cancellation.catch(() => {}); };
          signal.addEventListener('abort', cancel, { once: true });
          try {
            while (true) {
              const { done, value } = await wait(reader.read()); if (done) break;
              bytes += value.byteLength; if (bytes > maxBytes) throw new Error('provider-size'); chunks.push(value);
            }
            check(); return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
          } catch (error) { cancel(); throw error; }
          finally { signal.removeEventListener('abort', cancel); try { reader.releaseLock(); } catch {} }
        };
        return { signal, check, wait, track, readText, readJson: async (response, maxBytes) => JSON.parse(await readText(response, maxBytes)) };
      };
      const shared = scoped(owned.controller.signal);
      const admit = async (provider, budget) => {
        prune(); let owner, permit, refusal;
        for (const subscriber of [...owned.subscribers]) {
          try {
            checkRequest(subscriber.options);
            permit = subscriber.options.allowance?.admit(provider);
            owner = subscriber; break;
          } catch (error) {
            if (!(error instanceof PlanningLimitError)) throw error;
            refusal = error; subscriber.settle(false,error);
          }
        }
        if (!owner) { owned.controller.abort(refusal ?? abortError()); throw refusal ?? abortError(); }
        if (!budget) { permit?.commit(); shared.check(); return true; }
        let reservation;
        try {
          // Settle the captured permit on physical reservation completion, even after every caller leaves.
          reservation = track(Promise.resolve(budget.reserve(provider,{signal:shared.signal,check:shared.check,principal:owner.options.principal})).then(allowed=>{
            if (allowed === true) permit?.commit(); else permit?.release(); return allowed === true;
          },error=>{permit?.release();throw error;}));
        } catch (error) { permit?.release(); throw error; }
        const allowed = await shared.wait(reservation); shared.check(); return allowed;
      };
      const lifetime = { ...shared, admit, timeout: async (milliseconds, work) => {
        const timeout = new AbortController();
        const timer = setTimeout(() => timeout.abort(new Error('provider-timeout')), Math.max(1, milliseconds));
        const signal = AbortSignal.any([owned.controller.signal, timeout.signal]);
        try { const active = scoped(signal); active.check(); return await active.wait(work(active)); }
        finally { clearTimeout(timer); }
      } };
      let drained = false;
      const release = () => { if (drained) return; drained = true; if (pending.get(key) === owned) pending.delete(key); onDrain?.(); owned.resolveDrain(); };
      void Promise.resolve().then(async () => {
        try {
          prune(); const result = await task(lifetime); prune();
          owned.finished = true; if (!owned.outstanding.size) release();
          for (const subscriber of [...owned.subscribers]) subscriber.settle(true, clone(result));
        } catch (error) { owned.finished = true; if (!owned.outstanding.size) release(); for (const subscriber of [...owned.subscribers]) subscriber.settle(false, error); }
        finally {
          owned.finished = true;
          // Keep capacity occupied while a supplier ignoring AbortSignal is draining.
          while (owned.outstanding.size) await Promise.allSettled([...owned.outstanding]);
          release();
        }
      });
    }
    const subscribed = entry;
    return new Promise((resolve, reject) => {
      const subscriber = { options, settle(success, value) {
        if (!subscribed.subscribers.delete(subscriber)) return;
        options.signal?.removeEventListener('abort', cancel);
        if (success) resolve(value); else reject(value);
      } };
      const cancel = () => { const reason = options.signal ? signalError(options.signal) : abortError(); subscriber.settle(false, reason); if (!subscribed.subscribers.size) subscribed.controller.abort(reason); };
      subscribed.subscribers.add(subscriber);
      try { options.trackDrain?.(subscribed.drain); options.allowance?.trackDrain?.(subscribed.drain); }
      catch (error) { subscriber.settle(false,error); if (!subscribed.subscribers.size) subscribed.controller.abort(error); return; }
      options.signal?.addEventListener('abort', cancel, { once: true });
      if (options.signal?.aborted) cancel();
    });
  }
  return { run };
}
