// Photos of a particular aircraft from Wikimedia Commons, where pictures are free to reuse with credit.

const API = 'https://commons.wikimedia.org/w/api.php';
// Cabins and close-ups are filed under a registration too. Only a nose close-up is wanted.
const CABIN = /\b(cockpit|flight deck|cabin|interior|seats?|galley)\b/i;
const DETAIL = /\b(engines?|tail|wing|winglet|gear|logo|nose)\b/i;
const NOSE = /\bnose\b/i;
const MOST = 6;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

const plain = (html = '') => html
  .replace(/<[^>]*>/g, '')
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => ENTITIES[name])
  .replace(/\s+/g, ' ')
  .trim();

const webAddress = (url) => (/^https?:\/\//.test(url) ? url : null);
const taken = (info) => info.extmetadata?.DateTimeOriginal?.value?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '';

const artistOf = (info) => plain(info.extmetadata?.Artist?.value) || 'Unknown photographer';

/**
 * Shots of the aircraft to swipe through: the newest wide one, then a close-up of the nose if a
 * photographer has shared one, then other wide ones. Those saying Virgin come first.
 */
export function pickPhotos(pages, registration) {
  const candidates = pages
    .map((page) => ({ title: page.title, info: page.imageinfo?.[0] }))
    .filter(({ title, info }) => info?.mime === 'image/jpeg' && info.width >= 640
      && title.toUpperCase().includes(registration) && !CABIN.test(title))
    .sort((a, b) => /virgin/i.test(b.title) - /virgin/i.test(a.title) || taken(b.info).localeCompare(taken(a.info)));

  // One from each visit: a photographer's run of near-identical frames adds nothing.
  const visits = new Set();
  const wide = candidates.filter(({ title, info }) => {
    const visit = `${artistOf(info)} ${taken(info)}`;
    if (DETAIL.test(title) || info.width <= info.height * 1.2 || visits.has(visit)) return false;
    return Boolean(visits.add(visit));
  });
  const nose = candidates.find(({ title }) => NOSE.test(title));

  return [...wide.slice(0, 1), ...(nose ? [nose] : []), ...wide.slice(1)].slice(0, MOST).map((shot) => ({
    src: shot.info.thumburl,
    width: shot.info.thumbwidth,
    height: shot.info.thumbheight,
    page: shot.info.descriptionurl,
    closeUp: shot === nose,
    artist: artistOf(shot.info),
    licence: plain(shot.info.extmetadata?.LicenseShortName?.value),
    licenceUrl: webAddress(shot.info.extmetadata?.LicenseUrl?.value),
  }));
}

/** Resolves to an empty list when there is no picture, and rejects when the search itself fails. */
export async function findPhotos(registration, fetchImpl = fetch) {
  const reg = registration.toUpperCase();
  if (!/^[A-Z0-9-]{2,10}$/.test(reg)) return [];
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '50',
    gsrsearch: `intitle:"${reg}" filetype:bitmap`,
    prop: 'imageinfo',
    iiprop: 'url|mime|size|extmetadata',
    iiextmetadatafilter: 'Artist|LicenseShortName|LicenseUrl|DateTimeOriginal',
    iiurlwidth: '640',
  });
  const res = await fetchImpl(`${API}?${query}`, { signal: AbortSignal.timeout(8_000) });
  if (!res.ok) throw new Error(`Photo search returned ${res.status}`);
  const body = await res.json();
  if (body?.error) throw new Error('Photo search failed');
  return pickPhotos(Object.values(body?.query?.pages ?? {}), reg);
}
