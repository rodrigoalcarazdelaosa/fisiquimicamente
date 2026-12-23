import test, { after, before } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = dirname(dirname(fileURLToPath(import.meta.url)));
let output;

before(() => {
  output = mkdtempSync(join(tmpdir(), 'fisiquimicamente-seasonal-'));
  for (const [mode, christmas, halloween] of [
    ['true', true, false],
    ['false', false, false],
    ['halloween', true, true],
  ]) {
    execFileSync('hugo', ['--minify', '--destination', join(output, mode)], {
      cwd: root,
      env: {
        ...process.env,
        HUGOxPARAMSxSECURITYxCSPxENFORCE_SCRIPTS: 'true',
        // Exercise both the deployment and audit HTML pipelines.
        HUGO_MINIFY_DISABLEHTML: String(mode === 'false'),
        HUGOxPARAMSxSEASONALxCHRISTMAS: String(christmas),
        HUGOxPARAMSxSEASONALxHALLOWEEN: String(halloween),
      },
      stdio: 'pipe',
    });
  }
});

after(() => {
  if (output) rmSync(output, { recursive: true, force: true });
});

function page(mode, language, path = 'index.html') {
  return readFileSync(join(output, String(mode), language, path), 'utf8');
}

function stylesheet(mode, language, html) {
  const href = html.match(/href="([^"]*\/css\/site\.min\.[^"]+\.css)"/)?.[1];
  assert.ok(href, 'site stylesheet must be present');
  return readFileSync(join(output, String(mode), language, href), 'utf8');
}

for (const [language, privacy, snowLabel] of [
  ['es', 'privacidad', 'Copos de nieve'],
  ['en', 'privacy', 'Falling snow'],
  ['ca', 'privacitat', 'Flocs de neu'],
]) {
  test(`${language}: CSP allows the exact theme initializer emitted by Hugo`, () => {
    for (const mode of [true, false]) {
      const html = page(mode, language);
      const script = html.match(/<script data-cfasync="false">([\s\S]*?)<\/script>/)?.[1];
      assert.match(script, /wcTheme/);
      const hash = createHash('sha256').update(script).digest('base64');
      const headers = page(mode, language, '_headers');
      const policy = headers.match(/^\s*Content-Security-Policy: .*?\bscript-src ([^;\n]+)/m)?.[1];
      assert.ok(policy?.split(' ').includes(`'sha256-${hash}'`), `Theme blocked in build ${mode}`);
    }
  });

  test(`${language}: Christmas decorations are enabled on home and inner pages`, () => {
    const home = page(true, language);
    for (const html of [home, page(true, language, `${privacy}/index.html`)]) {
      assert.match(html, /<html\b[^>]*class="seasonal-christmas"/);
      assert.match(html, /class="christmas-garland" aria-hidden="true"/);
      assert.match(html, /class="christmas-garland-lights"/);
      assert.match(html, /id="christmas-snow-toggle"/);
      assert.ok(html.includes(`aria-label="${snowLabel}"`));
      assert.match(html, /src="\/js\/christmas-snow\.[^"]+\.js"/);
      assert.doesNotMatch(html, /seasonal-halloween|\/js\/jsbat\./);
    }
    assert.match(home, /data-src="\/media\/lottie\/home-navidad\.tgs"/);
    assert.match(home, /family=Mountains\+of\+Christmas/);
    const css = stylesheet(true, language, home);
    assert.match(css, /h1,h2,h3,h4,h5,h6\{font-family:mountains of christmas,/i);
    assert.match(css, /--christmas-bows:\s*url\(['"]?\/media\/christmas\/garland-bows-light\.svg/);
    assert.match(css, /--christmas-lights:\s*url\(['"]?\/media\/christmas\/garland-light\.svg/);
    assert.match(css, /--christmas-lights-animated:\s*url\(['"]?\/media\/christmas\/garland-lights-light\.svg/);
    assert.match(css, /\.seasonal-christmas\[data-theme=dark\]\{[^}]*--christmas-bows:\s*url\(['"]?\/media\/christmas\/garland-bows\.svg[^}]*--christmas-lights:\s*url\(['"]?\/media\/christmas\/garland\.svg[^}]*--christmas-lights-animated:\s*url\(['"]?\/media\/christmas\/garland-lights\.svg/);
    assert.match(css, /@media\s*\(prefers-color-scheme:\s*dark\)\s*\{\s*\.seasonal-christmas:not\(\[data-theme\]\)\{[^}]*--christmas-bows:\s*url\(['"]?\/media\/christmas\/garland-bows\.svg/);
    assert.match(css, /\.christmas-garland::?before\{[^}]*background-color:var\(--page-text\)[^}]*\/media\/christmas\/garland-wire\.svg/);
    assert.match(css, /\.christmas-garland-lights::?after\{[^}]*var\(--christmas-bows\)[^}]*repeat-x/);
    assert.match(css, /@media\s*\(prefers-reduced-motion:\s*no-preference\)\s*\{\s*\.christmas-garland-lights\{[^}]*var\(--christmas-lights-animated\)/);
    const garland = readFileSync(join(output, 'true', language, 'media/christmas/garland.svg'), 'utf8');
    assert.doesNotMatch(garland, /<animate|animation\s*:/);
    readFileSync(join(output, 'true', language, 'media/christmas/garland-wire.svg'));
    const bows = readFileSync(join(output, 'true', language, 'media/christmas/garland-bows.svg'), 'utf8');
    assert.match(bows, /viewBox="0 0 64 29"/);
    assert.match(bows, /<use href="#bow" x="64"\/>/);
    assert.doesNotMatch(bows, /<animate|animation\s*:/);
    const lights = readFileSync(join(output, 'true', language, 'media/christmas/garland-lights.svg'), 'utf8');
    assert.equal((lights.match(/<animate\b[^>]*dur="1\.4s"/g) || []).length, 8);
    assert.match(lights, /<animateTransform\b[^>]*type="rotate"[^>]*values="-10 32 6; 10 32 6; -10 32 6"[^>]*repeatCount="indefinite"/);
    for (const [name, original] of [['garland', garland], ['garland-lights', lights], ['garland-bows', bows]]) {
      const light = readFileSync(join(output, 'true', language, `media/christmas/${name}-light.svg`), 'utf8');
      assert.match(light, /stroke="#2e3440" class="garland-theme-stroke"/);
      if (name !== 'garland-bows') assert.match(light, /fill="#2e3440" class="garland-theme-fill"/);
      assert.equal(light.replaceAll('stroke="#2e3440" class="garland-theme-stroke"', 'stroke="#fff" class="garland-theme-stroke"')
        .replaceAll('fill="#2e3440" class="garland-theme-fill"', 'fill="#e2e8f0" class="garland-theme-fill"'), original);
    }
  });

  test(`${language}: disabling Christmas restores the normal site`, () => {
    const home = page(false, language);
    for (const html of [home, page(false, language, `${privacy}/index.html`)]) {
      assert.doesNotMatch(html, /seasonal-christmas|christmas-garland|christmas-snow|seasonal-halloween|\/js\/jsbat\./);
    }
    assert.match(home, /data-src="\/media\/lottie\/home\.tgs"/);
    assert.match(home, /data-src-dark="\/media\/lottie\/home-dark\.tgs"/);
    assert.doesNotMatch(home, /home-navidad|Mountains\+of\+Christmas/);
    assert.match(stylesheet(false, language, home), /h1,h2,h3,h4,h5,h6\{font-family:cabin sketch,/i);
  });

  test(`${language}: Halloween takes precedence when both seasonal themes are enabled`, () => {
    const home = page('halloween', language);
    for (const html of [home, page('halloween', language, `${privacy}/index.html`)]) {
      assert.match(html, /<html\b[^>]*class="seasonal-halloween"/);
      assert.match(html, /family=Eater/);
      assert.equal([...html.matchAll(/src="\/js\/jsbat\.min\.[^"]+\.js"/g)].length, 1);
      assert.doesNotMatch(html, /seasonal-christmas|christmas-garland|christmas-snow|Mountains\+of\+Christmas/);
    }
    assert.match(home, /data-src="\/media\/lottie\/home\.tgs"/);
    assert.match(stylesheet('halloween', language, home), /h1,h2,h3,h4,h5,h6\{font-family:eater,/i);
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
  assert.match(animated, /<g transform="translate\(29 8\.4\)">\s*<g transform="translate\(-4\.36 2\.6\) scale\(\.23\)">/);
  assert.doesNotMatch(animated, /<circle cx="3" cy="9"[^>]*fill="#fbbf24"/);
  assert.equal(animated.replace(/^[ \t]*<animateTransform\b[^>]*\/>\n/gm, '')
    .replace(/<animate\b[^>]*\/>/g, '').replace(/><\/(?:circle|path)>/g, '/>'), still);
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
    assert.match(rule, /--navbar-scroll-offset:\s*calc\([^;]*var\(--navbar-height\)[^;]*var\(--christmas-garland-height,\s*0px\)/);
    assert.match(rule, /scroll-padding-top:var\(--navbar-scroll-offset\)/);
  }
});
