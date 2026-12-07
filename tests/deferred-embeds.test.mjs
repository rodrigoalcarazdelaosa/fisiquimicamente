import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../assets/js/deferred-embeds.js', import.meta.url), 'utf8')
  .replace("import {adobeURL, widgetsURL} from '@params';", '');

test('PDF fallback disappears only after its preview succeeds', async () => {
  let resolvePreview;
  const preview = new Promise(resolve => { resolvePreview = resolve; });
  const fallbacks = Array.from({ length: 2 }, () => ({
    removed: false,
    hasAttribute: name => name === 'data-pdf-fallback',
    remove() { this.removed = true; },
  }));
  const targets = fallbacks.map((fallback, index) => ({
    id: `pdf-${index}`,
    dataset: { pdfUrl: `pdf-${index}.pdf`, pdfClientId: 'key', pdfFilename: 'file.pdf' },
    previousElementSibling: fallback,
    hasAttribute: name => name === 'data-pdf-url',
    replaceChildren() { this.cleared = true; },
  }));
  const warnings = [];
  class View {
    constructor({ divId }) { this.divId = divId; }
    previewFile() {
      return this.divId === 'pdf-0' ? preview : Promise.reject(new Error('preview failed'));
    }
  }
  runInNewContext(source, {
    window: { AdobeDC: { View } },
    document: { querySelectorAll: () => targets },
    console: { warn: (...args) => warnings.push(args) },
  });
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fallbacks[0].removed, false);
  assert.equal(fallbacks[1].removed, false);
  assert.equal(targets[1].hidden, true);
  assert.equal(targets[1].cleared, true);
  assert.equal(warnings.length, 1);

  resolvePreview();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(fallbacks[0].removed, true);
  assert.equal(fallbacks[1].removed, false);
});
