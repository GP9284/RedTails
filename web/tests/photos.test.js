import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPhotos, pickPhotos } from '../app/js/photos.js';
import { reply } from './examples.js';

const page = (title, date, extra = {}) => ({
  title,
  imageinfo: [{
    mime: 'image/jpeg', width: 3000, height: 2000, thumburl: `https://img.test/${date}.jpg`, thumbwidth: 640, thumbheight: 427,
    descriptionurl: 'https://commons.test/file',
    extmetadata: {
      Artist: { value: '<a href="//x">Sam &amp; Co</a>' },
      LicenseShortName: { value: 'CC BY 2.0' },
      LicenseUrl: { value: 'https://creativecommons.org/licenses/by/2.0' },
      DateTimeOriginal: { value: date },
    },
    ...extra,
  }],
});

test('the newest whole-aircraft shot comes first, with a nose close-up next', () => {
  const found = pickPhotos([
    page('File:Virgin G-VCRU old.jpg', '2016-01-01'),
    page('File:Virgin G-VCRU new.jpg', '2023-02-06'),
    page('File:Virgin G-VCRU new again.jpg', '2023-02-06'),
    page('File:Virgin G-VCRU cabin.jpg', '2025-01-01'),
    page('File:Virgin G-VCRU Nose.jpg', '2013-11-16', { width: 2000, height: 3000 }),
    page('File:Virgin G-VCRU engine.jpg', '2025-01-01'),
    page('File:Some other aircraft.jpg', '2025-01-01'),
  ], 'G-VCRU');
  assert.deepEqual(found.map((p) => [p.src.slice(17, 27), p.closeUp]),
    [['2023-02-06', false], ['2013-11-16', true], ['2016-01-01', false]]);
  assert.equal(found[0].artist, 'Sam & Co');
  assert.equal(found[0].licence, 'CC BY 2.0');
});

test('no more than six are offered', () => {
  const pages = Array.from({ length: 9 }, (_, i) => page(`File:Virgin G-VCRU ${i}.jpg`, `2020-01-0${i + 1}`));
  assert.equal(pickPhotos(pages, 'G-VCRU').length, 6);
});

test('a photo taken at Seattle is not mistaken for one of a seat', () => {
  assert.equal(pickPhotos([page('File:Virgin G-VCRU at Seattle.jpg', '2024-01-01')], 'G-VCRU').length, 1);
});

test('no picture and a failed search are told apart', async () => {
  assert.deepEqual(await findPhotos('G-VMAN', reply(200, { batchcomplete: '' })), []);
  await assert.rejects(findPhotos('G-VMAN', reply(503, {})), /503/);
  await assert.rejects(findPhotos('G-VMAN', reply(200, { error: { code: 'x' } })), /failed/);
  assert.deepEqual(await findPhotos('not a registration', reply(500, {})), []);
});
