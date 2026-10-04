/** @typedef {{signal?: AbortSignal, check?: ()=>void}} RequestOptions */

/** Per-caller authority is separate from a coalesced supplier operation. */
export function checkRequest(/** @type {RequestOptions} */ options = {}) {
  if (options.signal?.aborted) throw new DOMException('Request cancelled.', 'AbortError');
  options.check?.();
}

function abortError() { return new DOMException('Request cancelled.', 'AbortError'); }

export function createRequestCoalescer({ pending = new Map(), maxPending = 2, clone = value => structuredClone(value) } = {}) {
  function run(key, /** @type {RequestOptions} */ options = {}, task, busyValue, /** @type {{onDrain?:()=>void}} */ { onDrain } = {}) {
    checkRequest(options);
    let entry = pending.get(key);
    if (entry && (entry.controller.signal.aborted || entry.finished)) return Promise.resolve(clone(busyValue));
    if (!entry) {
      if (pending.size >= maxPending) return Promise.resolve(clone(busyValue));
      entry = { controller: new AbortController(), subscribers: new Set(), outstanding: new Set(), finished: false };
      pending.set(key, entry);
      const owned = entry;
      const prune = () => {
        for (const subscriber of owned.subscribers) {
          try { checkRequest(subscriber.options); }
          catch (error) { subscriber.settle(false, error); }
        }
        if (!owned.subscribers.size) owned.controller.abort();
        if (owned.controller.signal.aborted) throw abortError();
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
      const lifetime = { ...scoped(owned.controller.signal), timeout: async (milliseconds, work) => {
        const timeout = new AbortController();
        const timer = setTimeout(() => timeout.abort(new Error('provider-timeout')), Math.max(1, milliseconds));
        const signal = AbortSignal.any([owned.controller.signal, timeout.signal]);
        try { const active = scoped(signal); active.check(); return await active.wait(work(active)); }
        finally { clearTimeout(timer); }
      } };
      let drained = false;
      const release = () => { if (drained) return; drained = true; if (pending.get(key) === owned) pending.delete(key); onDrain?.(); };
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
      const cancel = () => { subscriber.settle(false, abortError()); if (!subscribed.subscribers.size) subscribed.controller.abort(); };
      subscribed.subscribers.add(subscriber);
      options.signal?.addEventListener('abort', cancel, { once: true });
      if (options.signal?.aborted) cancel();
    });
  }
  return { run };
}
