// The planes you've ticked as flown on, by registration. Saved on this device only.

// Named, as every app on the same GitHub Pages address shares this storage.
const SAVED = 'redtails.flown';

/** `storage` is a function, as even reaching for a browser's storage can throw. */
export function createLogbook(storage) {
  let ticked = new Set();
  try {
    const saved = JSON.parse(storage().getItem(SAVED));
    if (Array.isArray(saved)) ticked = new Set(saved);
  } catch {
    // Nothing readable saved, so start with no ticks.
  }
  return {
    has: (registration) => ticked.has(registration),
    all: () => [...ticked],
    /** Returns false if the tick couldn't be saved for next time. */
    set(registration, flown) {
      if (flown) ticked.add(registration);
      else ticked.delete(registration);
      try {
        storage().setItem(SAVED, JSON.stringify([...ticked]));
        return true;
      } catch {
        return false;
      }
    },
  };
}
