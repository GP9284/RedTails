import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const app = fileURLToPath(new URL('../app/', import.meta.url));

test('every file the app needs is saved for offline use', () => {
  const context = { self: { addEventListener() {} } };
  vm.runInNewContext(`${readFileSync(`${app}sw.js`, 'utf8')}\nglobalThis.files = FILES;`, context);
  const needed = readdirSync(app, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => `${entry.parentPath}/${entry.name}`.replace(/\/+/g, '/').slice(app.length))
    // The page itself is saved as "./", and licences are never asked for.
    .filter((path) => !['index.html', 'sw.js'].includes(path) && !path.endsWith('.txt'));
  assert.deepEqual([...context.files].filter((f) => f !== './').sort(), needed.sort());
});
