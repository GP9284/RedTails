// A photo of a particular aircraft from Wikimedia Commons, where pictures are free to reuse with credit.

const API = 'https://commons.wikimedia.org/w/api.php';
// Cabins and close-ups are filed under a registration too, but the whole aircraft is wanted.
const DETAIL = /\b(cockpit|flight deck|cabin|interior|seats?|galley|engines?|tail|wing|winglet|gear|logo|nose)\b/i;
const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", nbsp: ' ' };

const plain = (html = '') => html
  .replace(/<[^>]*>/g, '')
  .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_, name) => ENTITIES[name])
  .replace(/\s+/g, ' ')
  .trim();

const webAddress = (url) => (/^https?:\/\//.test(url) ? url : null);
const taken = (info) => info.extmetadata?.DateTimeOriginal?.value?.match(/\d{4}-\d{2}-\d{2}/)?.[0] ?? '';

/** The newest wide shot of the aircraft, preferring ones that say it is in Virgin colours. */
export function pickPhoto(pages, registration) {
  const [best] = pages
    .map((page) => ({ title: page.title, info: page.imageinfo?.[0] }))
    .filter(({ title, info }) => info?.mime === 'image/jpeg' && info.width >= 640 && info.width > info.height * 1.2
      && title.toUpperCase().includes(registration) && !DETAIL.test(title))
    .sort((a, b) => /virgin/i.test(b.title) - /virgin/i.test(a.title) || taken(b.info).localeCompare(taken(a.info)));
  if (!best) return null;
  const { info } = best;
  return {
    src: info.thumburl,
    width: info.thumbwidth,
    height: info.thumbheight,
    page: info.descriptionurl,
    artist: plain(info.extmetadata?.Artist?.value) || 'Unknown photographer',
    licence: plain(info.extmetadata?.LicenseShortName?.value),
    licenceUrl: webAddress(info.extmetadata?.LicenseUrl?.value),
  };
}

/** Resolves to null when there is no picture, and rejects when the search itself fails. */
export async function findPhoto(registration, fetchImpl = fetch) {
  const reg = registration.toUpperCase();
  if (!/^[A-Z0-9-]{2,10}$/.test(reg)) return null;
  const query = new URLSearchParams({
    action: 'query',
    format: 'json',
    origin: '*',
    generator: 'search',
    gsrnamespace: '6',
    gsrlimit: '30',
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
  return pickPhoto(Object.values(body?.query?.pages ?? {}), reg);
}
