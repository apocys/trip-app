(() => {
  if (window.top !== window || window.MilorouteNative) return;
  const origin = window.location.origin;
  let port = null, active = false, sequence = 0;
  const pending = new Map();
  function close() {
    active = false;
    for (const {reject, timer} of pending.values()) {
      clearTimeout(timer);
      const error = new Error('Action cancelled'); error.code = 'cancelled'; reject(error);
    }
    pending.clear();
    if (port) port.close();
    port = null;
  }
  function invoke(action, payload = {}) {
    if (!active || !port) return Promise.reject(new Error('Native actions are not ready'));
    if (action !== 'cancelLocation' && !navigator.userActivation?.isActive) return Promise.reject(new Error('Use an app button to continue'));
    if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return Promise.reject(new Error('Invalid request'));
    const id = ++sequence;
    return new Promise((resolve, reject) => {
      // Location has separate bounded consent/permission and fresh-fix windows.
      const timer = setTimeout(() => { pending.delete(id); reject(new Error('Native action timed out')); }, action === 'location' ? 65000 : 30000);
      pending.set(id, {resolve, reject, timer});
      try { port.postMessage(JSON.stringify({...payload, action, id})); }
      catch (error) { clearTimeout(timer); pending.delete(id); reject(error); }
    });
  }
  const methods = {
    platform: 'android', supports: Object.freeze(['location', 'share', 'notifications', 'haptics', 'external']),
    getLocation: () => invoke('location'), cancelLocation: () => invoke('cancelLocation'),
    share: payload => invoke('share', payload), notify: payload => invoke('notify', payload),
    cancelReminder: () => invoke('cancelReminder'),
    haptic: () => invoke('haptic'), openExternal: payload => invoke('external', payload)
  };
  Object.defineProperty(window, 'MilorouteNative', {value: Object.freeze(methods), writable: false, configurable: false});
  const handshake = event => {
    let greeting; try { greeting = typeof event.data === 'string' ? JSON.parse(event.data) : event.data; } catch { return; }
    if (greeting?.type !== 'miloroute-native-channel' || greeting?.origin !== origin || event.ports.length !== 1 || port) return;
    // Native WebView messages have an empty source/origin; Java delivers only to this exact HTTPS origin.
    if (event.origin !== '' && event.origin !== origin) return;
    port = event.ports[0];
    port.onmessage = event => {
      let reply; try { reply = JSON.parse(event.data); } catch { return; }
      if (reply.ready === true) {
        active = true;
        window.dispatchEvent(new Event('miloroute-native-ready'));
        return;
      }
      const promise = pending.get(reply.id); if (!promise) return;
      pending.delete(reply.id); clearTimeout(promise.timer);
      if (reply.error) { const error = new Error(reply.error.message); error.code = reply.error.code; promise.reject(error); }
      else promise.resolve(reply.result);
    };
    port.start();
    port.postMessage(JSON.stringify({action: 'ready'}));
  };
  window.addEventListener('message', handshake);
  window.addEventListener('pagehide', close);
  Object.defineProperty(window, '__milorouteNativeRevoke', {value: close, writable: false, configurable: false});
  Object.defineProperty(window, '__milorouteNativeSuspend', {value: () => { active = false; }, writable: false, configurable: false});
  const originalConfirm = window.confirm.bind(window);
  window.confirm = message => navigator.userActivation?.isActive === true && originalConfirm(message);
})();
