// Times and lengths of time as the screen writes them.

export function duration(minutes) {
  const hours = Math.floor(minutes / 60);
  return [hours && `${hours} h`, minutes % 60 && `${minutes % 60} min`].filter(Boolean).join(' ');
}

export const ago = (time) => `${duration(Math.max(1, Math.round((Date.now() - time) / 60_000)))} ago`;

const FIVE_MINUTES = 300_000;
/** Estimates are rounded, so they don't look more exact than they are. */
export const toFive = (time) => Math.round(time / FIVE_MINUTES) * FIVE_MINUTES;

/** A time where the reader is, with the day when it isn't today. */
export function clock(time) {
  const when = new Date(time);
  const at = when.toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
  return when.toDateString() === new Date().toDateString()
    ? at
    : `${at} ${when.toLocaleDateString('en-GB', { weekday: 'short' })}`;
}
