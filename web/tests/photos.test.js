import assert from 'node:assert/strict';
import { test } from 'node:test';
import { findPhoto, pickPhoto } from '../app/js/photos.js';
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

test('the newest whole-aircraft shot is chosen and credited', () => {
  const found = pickPhoto([
    page('File:Virgin G-VCRU old.jpg', '2016-01-01'),
    page('File:Virgin G-VCRU new.jpg', '2023-02-06'),
    page('File:Virgin G-VCRU cabin.jpg', '2025-01-01'),
    page('File:Virgin G-VCRU portrait.jpg', '2025-01-01', { width: 2000, height: 3000 }),
    page('File:Some other aircraft.jpg', '2025-01-01'),
  ], 'G-VCRU');
  assert.equal(found.src, 'https://img.test/2023-02-06.jpg');
  assert.equal(found.artist, 'Sam & Co');
  assert.equal(found.licence, 'CC BY 2.0');
});

test('a photo taken at Seattle is not mistaken for one of a seat', () => {
  assert.ok(pickPhoto([page('File:Virgin G-VCRU at Seattle.jpg', '2024-01-01')], 'G-VCRU'));
});

test('no picture and a failed search are told apart', async () => {
  assert.equal(await findPhoto('G-VMAN', reply(200, { batchcomplete: '' })), null);
  await assert.rejects(findPhoto('G-VMAN', reply(503, {})), /503/);
  await assert.rejects(findPhoto('G-VMAN', reply(200, { error: { code: 'x' } })), /failed/);
  assert.equal(await findPhoto('not a registration', reply(500, {})), null);
});
