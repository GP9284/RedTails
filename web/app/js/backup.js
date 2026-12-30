// Saving ticks and the logbook to a file, and reading them back.
import { entry } from './journal.js';

const REGISTRATION = /^[A-Z0-9-]{3,10}$/;
const registrations = (list) => (Array.isArray(list) ? list.filter((r) => typeof r === 'string' && REGISTRATION.test(r)) : []);

export const makeBackup = ({ flown, spotted, journal, pinned }, now = new Date()) =>
  JSON.stringify({ app: 'RedTails', version: 1, saved: now.toISOString(), flown, spotted, journal, pinned }, null, 1);

/** What a backup file holds. Throws if it isn't one of ours. */
export function readBackup(text) {
  let raw;
  try {
    raw = JSON.parse(text);
  } catch {
    raw = null;
  }
  if (raw?.app !== 'RedTails') throw new Error('That isn’t a RedTails backup.');
  return {
    flown: registrations(raw.flown),
    spotted: registrations(raw.spotted),
    journal: (Array.isArray(raw.journal) ? raw.journal : []).map(entry).filter(Boolean),
    pinned: /^VS\d{1,4}$/.test(raw.pinned) ? raw.pinned : null,
  };
}
