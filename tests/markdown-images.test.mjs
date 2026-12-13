import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));

test('Markdown images are figures in blocks and stay within the text or link inline', () => {
  const site = mkdtempSync(join(tmpdir(), 'fisiquimicamente-markdown-images-'));
  const write = (file, contents) => {
    const path = join(site, file);
    mkdirSync(dirname(path), { recursive: true });
    writeFileSync(path, contents);
  };
  try {
    const { markup } = JSON.parse(execFileSync('hugo', ['config', '--format', 'json'], {
      cwd: root, encoding: 'utf8',
    }));
    // Hugo omits false values from the config dump, but this option defaults to true.
    markup.goldmark.parser.wrapstandaloneimagewithinparagraph ??= false;
    write('hugo.json', JSON.stringify({ markup }));
    write('layouts/page.html', '{{ .Content }}');
    write('content/case/index.md', `---
title: Markdown images
---
![Diagram](symbol.svg "The **source**")

Before ![inline *symbol*](symbol.svg "A description"), after.

[See ![linked image](https://example.org/diagram.png)](https://example.org/source).
`);
    write('content/case/symbol.svg', '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="16"></svg>');

    for (const file of [
      'layouts/_markup/render-image.html',
      'layouts/_partials/functions/page_resources.html',
      'layouts/_partials/functions/figure_image_size.html',
    ]) {
      const path = join(site, file);
      mkdirSync(dirname(path), { recursive: true });
      copyFileSync(join(root, file), path);
    }

    execFileSync('hugo', [], { cwd: site, stdio: 'pipe' });
    const html = readFileSync(join(site, 'public/case/index.html'), 'utf8').trim();
    assert.match(html, /^<figure id="figure-the-source">/);
    assert.equal((html.match(/<figure\b/g) ?? []).length, 1, html);
    assert.match(html, /<figcaption>\s*The <strong>source<\/strong>\s*<\/figcaption>/);
    assert.match(html, /<figure\b[\s\S]*?<img\b[^>]*\bdata-zoomable[\s\S]*?<\/figure>/);

    const inline = html.match(/<p>Before (<img\b[^>]*>), after\.<\/p>/)?.[1];
    assert.ok(inline);
    assert.match(inline, /alt="inline symbol"/);
    assert.match(inline, /title="A description"/);
    assert.match(inline, /src="\/case\/symbol\.svg"/);
    assert.doesNotMatch(inline, /data-zoomable/);
    assert.match(html, /<p><a href="https:\/\/example\.org\/source">See <img\b[^>]*src="https:\/\/example\.org\/diagram\.png"[^>]*><\/a>\.<\/p>/);
  } finally {
    rmSync(site, { recursive: true, force: true });
  }
});
