// The planes you've ticked, by registration: flown on, or spotted. Saved on this device only.

// Named, as every app on the same GitHub Pages address shares this storage.
export const FLOWN = 'redtails.flown';
export const SPOTTED = 'redtails.spotted';
export const ALERTS = 'redtails.alerts';

/** `storage` is a function, as even reaching for a browser's storage can throw. */
export function createTicks(storage, key = FLOWN) {
  let ticked = new Set();
  try {
    const saved = JSON.parse(storage().getItem(key));
    if (Array.isArray(saved)) ticked = new Set(saved);
  } catch {
    // Nothing readable saved, so start with no ticks.
  }
  return {
    has: (registration) => ticked.has(registration),
    all: () => [...ticked],
    /** Returns false if the tick couldn't be saved for next time. */
    set(registration, on) {
      if (on) ticked.add(registration);
      else ticked.delete(registration);
      try {
        storage().setItem(key, JSON.stringify([...ticked]));
        return true;
      } catch {
        return false;
      }
    },
  };
}
