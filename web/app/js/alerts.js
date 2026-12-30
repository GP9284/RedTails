// "Tell me when it takes off": notifications, sent by the relay.
import { ALERTS, createTicks } from './ticks.js';

const toBytes = (text) => Uint8Array.from(atob(text.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0));
const same = (a, b) => a && a.byteLength === b.length && new Uint8Array(a).every((byte, i) => byte === b[i]);

/** Why alerts can't be turned on here, or null if they can. */
export function unavailable(url, win = window) {
  if (!url) return 'Alerts need live flights to be connected.';
  const { navigator } = win;
  const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const installed = navigator.standalone || win.matchMedia('(display-mode: standalone)').matches;
  // Apple only allows notifications from an app on the Home Screen.
  if (apple && !installed) return 'Add RedTails to your Home Screen first, then open it there to turn alerts on.';
  if (!('serviceWorker' in navigator) || !('PushManager' in win) || !('Notification' in win)) return 'This browser can’t show alerts.';
  return null;
}

/** `nameOf` gives a plane's name for a registration, to put in the notification. */
export function createAlerts({ url, storage, nameOf }) {
  const wanted = createTicks(storage, ALERTS);

  async function relayKey() {
    const res = await fetch(new URL('push', url));
    const key = res.ok ? (await res.json()).key : null;
    if (!key) throw new Error('Alerts need the new relay code in Cloudflare first.');
    return key;
  }

  return {
    has: wanted.has,
    all: wanted.all,
    /** Turns the alert for one plane on or off. Throws an Error with a message to show. */
    async set(registration, on) {
      const why = unavailable(url);
      if (why) throw new Error(why);
      // Asked first, while the tap still counts as the reason for asking.
      if (on && (await Notification.requestPermission()) !== 'granted') {
        throw new Error('Notifications are turned off for RedTails. Turn them on in your settings.');
      }
      const key = await relayKey();
      // `ready` waits for ever if the worker never started, so give up after a while.
      const worker = await Promise.race([navigator.serviceWorker.ready, new Promise((_, reject) => {
        setTimeout(() => reject(new Error('Alerts couldn’t start. Close RedTails and open it again.')), 8000);
      })]);
      let subscription = await worker.pushManager.getSubscription();
      if (subscription && !same(subscription.options.applicationServerKey, toBytes(key))) {
        await subscription.unsubscribe();
        subscription = null;
      }
      subscription ??= await worker.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) });
      const planes = new Set(wanted.all());
      if (on) planes.add(registration);
      else planes.delete(registration);
      const res = await fetch(new URL('push', url), {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ subscription: subscription.toJSON(), key, planes: Object.fromEntries([...planes].map((r) => [r, nameOf(r)])) }),
      });
      if (!res.ok) throw new Error('The alert couldn’t be saved. Try again in a minute.');
      wanted.set(registration, on);
    },
  };
}
