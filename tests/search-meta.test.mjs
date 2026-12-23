import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import test from 'node:test';

test('search skips unpublished ancestors unless navigation gives them a label or courses', t => {
  const site = mkdtempSync(join(tmpdir(), 'fq-search-meta-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  function write(file, contents) {
    mkdirSync(dirname(join(site, file)), { recursive: true });
    writeFileSync(join(site, file), contents);
  }
  for (const file of ['layouts/_build/search-meta.html', 'layouts/_partials/components/breadcrumb-ancestors.html']) {
    mkdirSync(dirname(join(site, file)), { recursive: true });
    copyFileSync(new URL('../' + file, import.meta.url), join(site, file));
  }
  write('hugo.toml', '[search]\nenable = true\n');
  write('layouts/home.html', '{{ with site.SearchClient }}{{ .RelPermalink }}{{ end }}');
  write('layouts/page.html', '{{ .Content }}');
  write('layouts/section.html', '{{ .Title }}');
  write('content/notes/_index.md', '---\ntitle: Notes\n---');
  write('content/course/_index.md', '---\ntitle: Year 12\n---');
  const hidden = 'build: {render: never, list: never}';
  write('content/unpublished/_index.md', `---\n${hidden}\ntitle: Draft course\n---`);
  write('content/notes/shared/_index.md', `---\n${hidden}\nbreadcrumb_sections: [/course, /unpublished]\n---`);
  write('content/notes/shared/subject/_index.md', `---\n${hidden}\nbreadcrumb_title: Physics\n---`);
  const topic = 'content/notes/shared/subject/movimiento-parabolico';
  write(topic + '/_index.md', `---\n${hidden}\ntitle: Movimiento parabólico\n---`);
  write(topic + '/notes.md', '---\ntitle: Projectile Motion\n---\nProjectile motion');
  execFileSync('hugo', ['--minify'], { cwd: site, stdio: 'pipe' });
  const index = JSON.parse(readFileSync(join(site, 'public/_search/meta.json'), 'utf8'));
  const id = index.pages.findIndex(([url]) => url.endsWith('/movimiento-parabolico/notes/'));
  assert.ok(id >= 0);
  assert.deepEqual(index.meta[id], { section: 'Notes', trail: ['Year 12', 'Physics'] });
});
