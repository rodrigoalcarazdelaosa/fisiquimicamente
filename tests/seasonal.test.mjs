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
    assert.equal((lights.match(/<animate\b[^>]*dur="1\.4s"/g) || []).length, 10);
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

test('garland lights hang from the cable in both motion modes', () => {
  const dir = join(output, 'true', 'es', 'media/christmas');
  const wire = readFileSync(join(dir, 'garland-wire.svg'), 'utf8');
  const animated = readFileSync(join(dir, 'garland-lights.svg'), 'utf8');
  const still = readFileSync(join(dir, 'garland.svg'), 'utf8');
  const viewBox = /viewBox="([^"]+)"/;
  assert.equal(wire.match(viewBox)?.[1], animated.match(viewBox)?.[1]);
  assert.equal(still.match(viewBox)?.[1], animated.match(viewBox)?.[1]);
  assert.doesNotMatch(wire, /transform=/);
  assert.match(wire, /d="M0 0C18 12\.5 46 12\.5 64 0"/);
  assert.match(wire, /<mask id="wire-cutouts"[\s\S]*<use href="#supports" fill="#000"\/>[\s\S]*<\/mask>/);
  assert.match(wire, /<g mask="url\(#wire-cutouts\)">/);
  assert.match(wire, /<use href="#supports" fill="none" stroke="#000"/);
  const supports = [...wire.matchAll(/<rect x="([\d.]+)" y="([\d.]+)"/g)]
    .map(([, x, y]) => [Number(x), Number(y)]);
  assert.equal(supports.length, 5);
  assert.deepEqual(supports.map(position => position.join(' ')),
    [...animated.matchAll(/<g transform="translate\(([\d.]+ [\d.]+)\)"/g)].map(([, position]) => position));
  for (const [left, top] of supports) {
    let low = 0;
    let high = 1;
    for (let i = 0; i < 30; i++) {
      const t = (low + high) / 2;
      const x = 3 * (1 - t) ** 2 * t * 18 + 3 * (1 - t) * t ** 2 * 46 + t ** 3 * 64;
      if (x < left + 3) low = t;
      else high = t;
    }
    const t = (low + high) / 2;
    const cableY = 3 * (1 - t) * t * 12.5;
    assert.ok(Math.abs(cableY - (top + 1)) < 0.1, 'support must sit on the cable');
  }
  assert.doesNotMatch(animated, /<rect\b/);
  assert.equal(animated.replace(/<animate\b[^>]*\/>/g, '').replace(/><\/circle>/g, '/>'), still);
});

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
