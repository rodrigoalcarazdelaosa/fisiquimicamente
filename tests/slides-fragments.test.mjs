import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
let output;

before(() => {
  output = mkdtempSync(join(tmpdir(), 'fisiquimicamente-slides-'));
  execFileSync('hugo', ['--minify', '--destination', output], { cwd: root, stdio: 'pipe' });
});

after(() => {
  if (output) rmSync(output, { recursive: true, force: true });
});

function deck(name) {
  return readFileSync(join(output, 'es', 'recursos-fisica-quimica', 'apuntes',
    '2eso-3eso', name, 'diapositivas', 'index.html'), 'utf8');
}

for (const [name, listFragments] of [
  ['materia', 3],
  ['actividad-cientifica', 10],
  ['estructura-atomica', 12],
]) {
  test(`${name}: list fragments render as list items, not escaped markup`, () => {
    const html = deck(name);
    assert.doesNotMatch(html, /&lt;span class=["']?fragment/);
    assert.equal((html.match(/<li class="fragment">/g) || []).length, listFragments);
    assert.doesNotMatch(html, /<span class="fragment[^"]*"[^>]*>\s*<(?:li|dt|dd)\b/);
  });
}

test('definition fragments retain their intended steps', () => {
  const materia = deck('materia');
  assert.match(materia, /<dt class="fragment">Sistema material<\/dt>\s*<dd class="fragment">/);
  assert.match(materia, /<dt class="fragment">Sustancia<\/dt>\s*<dd class="fragment">/);

  const atoms = deck('estructura-atomica');
  assert.match(atoms, /<div class="fragment"><dt>Catión<\/dt>\s*<dd>[\s\S]*?<\/dd><\/div>/);
  assert.match(atoms, /<div class="fragment"><dt>Anión<\/dt>\s*<dd>[\s\S]*?<\/dd><\/div>/);
});

test('inline text and formula fragments still render', () => {
  const html = deck('actividad-cientifica');
  assert.match(html, /<span class="fragment[^"]*"[^>]*>\s*Características\s*<\/span>/);
  assert.match(html, /<span class="fragment[^"]*"[^>]*>\s*<span class="katex"><math/);
});

test('Rocket Loader leaves Reveal and its dependent molecule viewer in script order', () => {
  const html = readFileSync(join(output, 'es', 'recursos-fisica-quimica', 'apuntes',
    'formulacion-nomenclatura-quimica', 'organica', 'diapositivas', 'index.html'), 'utf8');
  const scripts = html.match(/<script\b[^>]*\/(?:reveal\.min|wowchemy-slides|molecule-viewers)\.[^>]*>/g) ?? [];
  assert.equal(scripts.length, 3);
  assert.match(scripts[0], /data-cfasync="false"[^>]+src="[^"]+\/reveal\.min\./);
  assert.match(scripts[1], /data-cfasync="false"[^>]+src="[^"]+\/wowchemy-slides\./);
  assert.match(scripts[2], /data-cfasync="false"[^>]+src="[^"]+\/molecule-viewers\./);
});
