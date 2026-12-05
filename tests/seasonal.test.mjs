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
  output = mkdtempSync(join(tmpdir(), 'fisiquimicamente-seasonal-'));
  for (const christmas of [true, false]) {
    execFileSync('hugo', ['--minify', '--destination', join(output, String(christmas))], {
      cwd: root,
      env: { ...process.env, HUGOxPARAMSxSEASONALxCHRISTMAS: String(christmas) },
      stdio: 'pipe',
    });
  }
});

after(() => {
  if (output) rmSync(output, { recursive: true, force: true });
});

function page(christmas, language, path = 'index.html') {
  return readFileSync(join(output, String(christmas), language, path), 'utf8');
}

function stylesheet(christmas, language, html) {
  const href = html.match(/href="([^"]*\/css\/site\.min\.[^"]+\.css)"/)?.[1];
  assert.ok(href, 'site stylesheet must be present');
  return readFileSync(join(output, String(christmas), language, href), 'utf8');
}

for (const [language, privacy, snowLabel] of [
  ['es', 'privacidad', 'Copos de nieve'],
  ['en', 'privacy', 'Falling snow'],
  ['ca', 'privacitat', 'Flocs de neu'],
]) {
  test(`${language}: Christmas decorations are enabled on home and inner pages`, () => {
    const home = page(true, language);
    for (const html of [home, page(true, language, `${privacy}/index.html`)]) {
      assert.match(html, /<html\b[^>]*class="seasonal-christmas"/);
      assert.match(html, /class="christmas-garland" aria-hidden="true"/);
      assert.match(html, /class="christmas-garland-lights"/);
      assert.match(html, /id="christmas-snow-toggle"/);
      assert.ok(html.includes(`aria-label="${snowLabel}"`));
      assert.match(html, /src="\/js\/christmas-snow\.[^"]+\.js"/);
    }
    assert.match(home, /data-src="\/media\/lottie\/home-navidad\.tgs"/);
    assert.match(home, /family=Mountains\+of\+Christmas/);
    const css = stylesheet(true, language, home);
    assert.match(css, /h1,h2,h3,h4,h5,h6\{font-family:mountains of christmas,/i);
    assert.match(css, /\/media\/christmas\/garland\.svg/);
    assert.match(css, /\.christmas-garland::?before\{[^}]*background-color:var\(--page-text\)[^}]*\/media\/christmas\/garland-wire\.svg/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.christmas-garland-lights\{[^}]*\/media\/christmas\/garland-lights\.svg/);
    assert.match(css, /\/media\/christmas\/garland-lights\.svg/);
    const garland = readFileSync(join(output, 'true', language, 'media/christmas/garland.svg'), 'utf8');
    assert.doesNotMatch(garland, /<animate|animation\s*:/);
    readFileSync(join(output, 'true', language, 'media/christmas/garland-wire.svg'));
    const lights = readFileSync(join(output, 'true', language, 'media/christmas/garland-lights.svg'), 'utf8');
    assert.equal((lights.match(/<animate\b[^>]*dur="1\.4s"/g) || []).length, 12);
  });

  test(`${language}: disabling Christmas restores the normal site`, () => {
    const home = page(false, language);
    for (const html of [home, page(false, language, `${privacy}/index.html`)]) {
      assert.doesNotMatch(html, /seasonal-christmas|christmas-garland|christmas-snow/);
    }
    assert.match(home, /data-src="\/media\/lottie\/home\.tgs"/);
    assert.match(home, /data-src-dark="\/media\/lottie\/home-dark\.tgs"/);
    assert.doesNotMatch(home, /home-navidad|Mountains\+of\+Christmas/);
    assert.match(stylesheet(false, language, home), /h1,h2,h3,h4,h5,h6\{font-family:cabin sketch,/i);
  });
}

test('compiled styles provide normal and seasonal dividers in each theme', () => {
  for (const [christmas, selector, suffix] of [
    [false, ':root', ''],
    [false, ':root[data-theme=dark]', '-dark'],
    [false, ':root:not([data-theme])', '-dark'],
    [true, ':root.seasonal-christmas', ''],
    [true, ':root[data-theme=dark].seasonal-christmas', '-dark'],
    [true, ':root:not([data-theme]).seasonal-christmas', '-dark'],
  ]) {
    const css = stylesheet(christmas, 'es', page(christmas, 'es'));
    const rule = css.slice(css.indexOf(`${selector}{`)).split('}')[0];
    assert.ok(rule.startsWith(`${selector}{`), `missing ${selector}`);
    for (const name of ['divider', 'divider-en']) {
      const path = `/media/${christmas ? 'christmas/' : ''}${name}${suffix}.svg`;
      assert.ok(rule.includes(path), `missing ${path} in ${selector}`);
      readFileSync(join(output, String(christmas), 'es', path));
    }
  }
});

test('anchor navigation accounts for the seasonal header height', () => {
  for (const christmas of [true, false]) {
    const home = page(christmas, 'es');
    const css = stylesheet(christmas, 'es', home);
    assert.match(home, /href="\/#explora"/);
    assert.match(home, /id="explora"/);
    const selector = 'html:has(.page-header #navbar-main){';
    const rule = css.slice(css.indexOf(selector)).split('}')[0];
    assert.ok(rule.startsWith(selector), 'missing header scroll offset');
    assert.match(rule, /--navbar-scroll-offset:calc\([^;]*var\(--navbar-height\)[^;]*var\(--christmas-garland-height,0px\)/);
    assert.match(rule, /scroll-padding-top:var\(--navbar-scroll-offset\)/);
  }
});
