import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';

test('HTML minification preserves Quizdown questions and answer lines', t => {
  const site = mkdtempSync(join(tmpdir(), 'fq-quizdown-'));
  t.after(() => rmSync(site, { recursive: true, force: true }));
  mkdirSync(join(site, 'layouts/_shortcodes'), { recursive: true });
  mkdirSync(join(site, 'content'));
  copyFileSync(new URL('../layouts/_shortcodes/quizdown.html', import.meta.url),
    join(site, 'layouts/_shortcodes/quizdown.html'));
  writeFileSync(join(site, 'hugo.toml'), '[minify]\nminifier = "myminify"\n');
  writeFileSync(join(site, 'layouts/page.html'), '{{ .Content }}');
  const quiz = '### Water\n\n1. [x] H2O\n1. [ ] CO2';
  writeFileSync(join(site, 'content/quiz.md'), `---\ntitle: Quiz\n---\n{{< quizdown >}}\n${quiz}\n{{< /quizdown >}}`);
  execFileSync('hugo', ['--minify'], { cwd: site, stdio: 'pipe' });
  const html = readFileSync(join(site, 'public/quiz/index.html'), 'utf8');
  assert.ok(html.includes(quiz));
});
