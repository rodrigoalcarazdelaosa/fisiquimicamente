// Run against a built multihost site with Playwright available to Node:
// HUGO_SEARCH_OUTPUT=/path/to/output node --test tests/search.browser.cjs
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { resolve, sep } = require('node:path');
const { test } = require('node:test');
const { chromium, firefox, webkit } = require('playwright');

const output = process.env.HUGO_SEARCH_OUTPUT;
assert.ok(output, 'Set HUGO_SEARCH_OUTPUT to the generated multihost directory.');

const editions = {
  es: ['https://fisiquimicamente.com', 'fotoel', 'química'],
  en: ['https://physichemically.com', 'projectile motion', 'physics'],
  ca: ['https://fisiquimicament.com', 'efecte fotoelèctric', 'química'],
};

const missingTerm = 'zxqxsinresultados1234567';
const countCases = {
  es: [
    [missingTerm, 0, 'No se encontraron resultados'],
    ['sagitario', 1, '1 resultado encontrado'],
    ['antimateria', 2, '2 resultados encontrados'],
    ['cobre', 21, '21 resultados encontrados'],
  ],
  en: [
    [missingTerm, 0, 'No results found'],
    ['Newton', 1, '1 result found'],
    ['projectile motion', 2, '2 results found'],
    ['to', 21, '21 results found'],
  ],
  ca: [
    [missingTerm, 0, 'No es van trobar resultats'],
    ['galàxia', 1, '1 resultat trobat'],
    ['efecte fotoelèctric', 2, '2 resultats trobats'],
    ['experiment', 21, '21 resultats trobats'],
  ],
};

async function openSite(browser, lang) {
  const [origin, term, broadTerm] = editions[lang];
  const directory = resolve(output, lang);
  const csp = [...readFileSync(resolve(directory, '_headers'), 'utf8')
    .matchAll(/^\s*Content-Security-Policy: (.+)$/gm)].map(([, policy]) => policy).join(', ');
  const page = await browser.newPage({
    viewport: lang === 'en' ? { width: 1440, height: 900 } : { width: 390, height: 844 },
    colorScheme: lang === 'ca' ? 'dark' : 'light',
    reducedMotion: 'reduce',
  });
  page.setDefaultTimeout(6000);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  let intercept;
  await page.route('**/*', async route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const pathname = decodeURIComponent(url.pathname);
    const path = resolve(directory, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (!path.startsWith(directory + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile()) return route.abort();
    if (await intercept?.(route, pathname)) return;
    return route.fulfill({ path, headers: path.endsWith('.html') && csp ? { 'content-security-policy': csp } : {} });
  });
  return {
    page, lang, origin, term, broadTerm, directory, errors,
    intercept(handler) { intercept = handler; },
    goto(path = '/') { return page.goto(origin + path, { waitUntil: 'domcontentloaded' }); },
  };
}

const focus = locator => locator.evaluate(element => element === document.activeElement);
const urlQuery = page => page.evaluate(() => new URLSearchParams(location.search).get('q'));
const resultLinks = page => page.locator('#search-hits a');
const links = page => resultLinks(page).evaluateAll(elements => elements.map(element => element.href));
const announcedResults = page => page.waitForFunction(() => {
  const status = document.querySelector('#search-result-status');
  return status.textContent && status.textContent === document.querySelector('#search-hits > :first-child')?.textContent;
});

async function observeAnnouncements(page) {
  await page.evaluate(() => {
    const status = document.querySelector('#search-result-status');
    window.searchAnnouncements = [];
    new MutationObserver(() => {
      if (status.textContent) window.searchAnnouncements.push(status.textContent);
    }).observe(status, { childList: true });
  });
  return () => page.evaluate(() => window.searchAnnouncements);
}

async function submit(page, query) {
  const input = page.locator('#search-query');
  await input.fill(query);
  await input.press('Enter');
  await announcedResults(page);
  assert.equal(await urlQuery(page), query);
}

async function keyboard(site) {
  const { page, origin, term } = site;
  const input = page.locator('#search-query');
  const close = page.locator('.search-dismiss');
  const status = page.locator('#search-result-status');
  const suggestions = page.locator('#search-common-queries a');
  const opener = page.locator('.js-search:visible').first();

  await page.clock.install();
  await site.goto('/404.html');
  await opener.focus();
  await page.keyboard.press('Control+k');
  assert.ok(await focus(input));
  await submit(page, term);
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => !new URLSearchParams(location.search).has('q'));
  assert.ok(await focus(opener));
  assert.equal(await urlQuery(page), null);
  await page.keyboard.press('Meta+k');
  await page.locator('dialog[open]#search').waitFor();
  await close.click();
  await page.locator('#search').waitFor({ state: 'hidden' });

  const notFound = page.locator('#not-found-search');
  await notFound.fill(term);
  await Promise.all([
    page.waitForURL(url => url.searchParams.get('q') === term),
    notFound.press('Enter'),
  ]);
  await announcedResults(page);
  assert.ok((await resultLinks(page).count()) > 0);

  await site.goto(`/?keep=1&q=${encodeURIComponent(term)}#top`);
  await announcedResults(page);
  await page.waitForLoadState('load');
  await page.waitForFunction(() => document.activeElement.id === 'search-query');
  assert.equal(await status.getAttribute('role'), 'status');
  assert.equal(await status.getAttribute('aria-atomic'), 'true');
  const previous = await links(page);
  const historyLength = await page.evaluate(() => history.length);
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 500));
  await input.fill('Newton');
  assert.equal(await page.evaluate(() => location.href), `${origin}/?keep=1#top`);
  assert.equal(await resultLinks(page).count(), 0);
  assert.equal(await status.textContent(), '');
  await page.keyboard.press('Tab');
  assert.ok(await focus(close), 'Tab during a pending search must reach the close button');
  await page.clock.resume();
  await announcedResults(page);
  assert.equal(await page.evaluate(() => location.href), `${origin}/?keep=1&q=Newton#top`);
  assert.ok(await focus(close), 'Results must leave focus on the control reached by Tab');
  assert.match(await page.locator('#search-hits').textContent(), /Newton/i);
  assert.notDeepEqual(await links(page), previous);
  assert.equal(await page.evaluate(() => history.length), historyLength);

  await page.keyboard.press('Tab');
  assert.ok(await focus(input));
  await page.keyboard.press('Tab');
  assert.ok(await focus(resultLinks(page).first()), 'Tab must reach the first current result');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await focus(input));

  const staleLink = await resultLinks(page).first().boundingBox();
  await page.clock.pauseAt(new Date(await page.evaluate(() => Date.now()) + 500));
  await input.fill(term);
  await page.mouse.click(staleLink.x + staleLink.width / 2, staleLink.y + staleLink.height / 2);
  assert.equal(await page.evaluate(() => location.href), `${origin}/?keep=1#top`,
    'An immediate click at the previous result position must not navigate');
  await input.focus();
  await page.keyboard.press('Shift+Tab');
  assert.ok(await focus(close));
  await page.clock.resume();
  await announcedResults(page);
  assert.deepEqual(await links(page), previous);
  assert.ok(await focus(close));

  await input.fill('');
  await page.keyboard.press('Tab');
  assert.ok(await focus(suggestions.first()));
  assert.equal(await urlQuery(page), null);
  assert.equal(await resultLinks(page).count(), 0);
  assert.equal(await status.textContent(), '');
  await suggestions.last().focus();
  await page.keyboard.press('Tab');
  assert.ok(await focus(close));
  await page.keyboard.press('Shift+Tab');
  assert.ok(await focus(suggestions.last()));

  await input.fill('Isaac Newton');
  await page.keyboard.press('Escape');
  await page.locator('#search').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => !new URLSearchParams(location.search).has('q'));
  assert.equal(await page.evaluate(() => location.href), `${origin}/?keep=1#top`);
  assert.equal(await status.textContent(), '');

  await opener.focus();
  await page.keyboard.press('Control+k');
  await submit(page, 'Newton');
  const first = (await links(page))[0];
  await page.keyboard.press('Tab');
  assert.ok(await focus(resultLinks(page).first()));
  await Promise.all([page.waitForURL(first), page.keyboard.press('Enter')]);
  await page.goBack({ waitUntil: 'domcontentloaded' });
  await announcedResults(page);
  assert.equal(await urlQuery(page), 'Newton');
  assert.equal((await links(page))[0], first);
}

async function sections({ page, lang, goto }) {
  const [query, title, labels] = {
    es: ['disoluciones', 'Disoluciones', ['Apuntes', 'Diapositivas', 'Prácticas de laboratorio']],
    ca: ['estructura de la matèria', 'Estructura de la matèria', ['Apunts', 'Diapositives']],
    en: ['projectile motion', 'Projectile Motion', ['Notes']],
  }[lang];
  await goto('/?q=' + encodeURIComponent(query));
  await announcedResults(page);
  const hits = page.locator('.search-hit').filter({ has: page.locator('.search-hit-title', { hasText: title }) });
  for (const label of labels) {
    const hit = hits.filter({ has: page.locator('.search-hit-section', { hasText: label }) }).first();
    assert.ok(await hit.locator('.search-hit-section').isVisible(), label);
    assert.match(await hit.locator('.search-hit-type').textContent(), /Bach|Batx|year-olds/);
  }
  await submit(page, '"' + query + '"');
  assert.ok(await resultLinks(page).first().isVisible());
}

async function pagination(site) {
  const { page, broadTerm, origin } = site;
  await site.goto();
  await page.locator('.js-search:visible').first().click();
  await submit(page, missingTerm);
  assert.equal(await resultLinks(page).count(), 0);
  assert.ok(await page.locator('.search-no-results').isVisible());
  if (origin === editions.es[0]) {
    await submit(page, 'Isaac Newton');
    assert.ok((await links(page)).some(url => url.includes('/historia-ciencia/')));
  }
  await submit(page, broadTerm);
  const firstPage = await links(page);
  assert.equal(firstPage.length, 20);
  await page.locator('#search-more').focus();
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#search-hits a').length > 20);
  assert.ok(await focus(resultLinks(page).nth(20)));
  const urls = await links(page);
  assert.deepEqual(urls.slice(0, 20), firstPage);
  assert.equal(new Set(urls.map(url => url.split('#')[0])).size, urls.length);

  for (let index = 19; index >= 0; index--) {
    await page.keyboard.press('Shift+Tab');
    const visibleFocus = await resultLinks(page).nth(index).evaluate(element => {
      const header = document.querySelector('.search-header').getBoundingClientRect();
      return element === document.activeElement && element.getBoundingClientRect().top >= header.bottom;
    });
    assert.ok(visibleFocus, `Result ${index + 1} must be focused below the sticky header`);
  }
}

async function resultCounts({ page, lang, goto }) {
  await goto();
  await page.locator('.js-search:visible').first().click();
  const announcements = await observeAnnouncements(page);
  const header = page.locator('#search-hits > :first-child');
  const status = page.locator('#search-result-status');
  const more = page.locator('#search-more');
  const expected = [];

  for (const [query, total, message] of countCases[lang]) {
    await submit(page, query);
    expected.push(message);
    assert.equal(await header.textContent(), message, query);
    assert.equal(await status.textContent(), message, query);
    assert.equal(await resultLinks(page).count(), Math.min(total, 20), query);
    assert.deepEqual(await announcements(), expected);
    assert.equal(await more.isVisible(), total > 20, query);
  }

  await more.press('Enter');
  await page.waitForFunction(() => document.querySelectorAll('#search-hits a').length === 21);
  assert.ok(await more.isHidden());
  assert.equal(await header.textContent(), expected.at(-1));
  assert.equal(await status.textContent(), expected.at(-1));
  assert.deepEqual(await announcements(), expected);
}

async function recovery(site) {
  const { page, term } = site;
  const retry = page.locator('#search-retry');
  for (const [pattern, invalid] of [
    [/\/_search\/client\./, false], [/\/_search\/meta\.json$/, false],
    [/\/_search\/m_/, false], [/\/_search\/c_/, false], [/\/_search\/meta\.json$/, true],
  ]) {
    site.intercept(async (route, path) => {
      if (!pattern.test(path)) return false;
      if (invalid) await route.fulfill({ contentType: 'application/json', body: 'invalid json' });
      else await route.abort();
      return true;
    });
    await site.goto(`/?q=${encodeURIComponent(term)}`);
    await retry.waitFor();
    assert.notEqual(await page.locator('#search-error').textContent(), '');
    assert.equal(await resultLinks(page).count(), 0);
    site.intercept(undefined);
    await retry.focus();
    await page.keyboard.press('Enter');
    await announcedResults(page);
    assert.ok(await focus(page.locator('#search-query')));
    assert.ok(await retry.isHidden());
  }
  site.intercept(async (route, path) => {
    if (!/\/mark\./.test(path)) return false;
    await route.abort();
    return true;
  });
  const markFailed = page.waitForEvent('requestfailed', { predicate: request => /\/mark\./.test(request.url()) });
  await site.goto(`/?q=${encodeURIComponent(term)}`);
  await announcedResults(page);
  await markFailed;
  assert.ok(await resultLinks(page).first().isVisible());
  assert.ok(await retry.isHidden());
}

async function delayedSearch(site) {
  const { page, directory } = site;
  const { chunks } = JSON.parse(readFileSync(resolve(directory, '_search/meta.json'), 'utf8'));
  const [, , chunk] = chunks.find(([first, last]) => first <= 'fotoel' && 'fotoel' <= last);
  const arrived = Promise.withResolvers();
  const release = Promise.withResolvers();
  site.intercept(async (route, path) => {
    if (!path.endsWith('/' + chunk)) return false;
    arrived.resolve();
    await release.promise;
    return false;
  });
  try {
    await site.goto('/?q=fotoel');
    const announcements = await observeAnnouncements(page);
    const oldResponse = page.waitForResponse(response => response.url().endsWith('/' + chunk));
    await arrived.promise;
    await submit(page, 'Newton');
    const currentLinks = await links(page);
    const currentAnnouncement = await page.locator('#search-result-status').textContent();
    release.resolve();
    await (await oldResponse).finished();
    await page.waitForLoadState('networkidle');
    assert.equal(await urlQuery(page), 'Newton');
    assert.deepEqual(await links(page), currentLinks);
    assert.equal(await page.locator('#search-result-status').textContent(), currentAnnouncement);
    assert.deepEqual(await announcements(), [currentAnnouncement]);
  } finally {
    release.resolve();
  }
}

async function composition(site) {
  const { page } = site;
  const input = page.locator('#search-query');
  await site.goto('/?q=Newton');
  await announcedResults(page);
  await input.evaluate(element => {
    element.dispatchEvent(new CompositionEvent('compositionstart'));
    element.value = 'fotoel';
    element.dispatchEvent(new InputEvent('input', { bubbles: true, isComposing: true }));
    element.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, isComposing: true }));
  });
  await page.waitForTimeout(300);
  assert.equal(await resultLinks(page).count(), 0);
  assert.equal(await page.locator('#search-result-status').textContent(), '');
  await input.dispatchEvent('compositionend');
  await announcedResults(page);
  assert.equal(await urlQuery(page), 'fotoel');
  assert.ok(await focus(input));
}

async function rapidTyping(site) {
  const { page } = site;
  const input = page.locator('#search-query');
  await site.goto('/?q=fotoel');
  await announcedResults(page);
  await input.fill('');
  const query = 'a'.repeat(125);
  await input.pressSequentially(query);
  await announcedResults(page);
  assert.equal(await urlQuery(page), query);
  assert.ok(await page.locator('.search-no-results').isVisible());
}

for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
  test(name, { timeout: 180_000 }, async t => {
    const browser = await type.launch(name === 'chromium' && process.env.SEARCH_CHROMIUM_CHANNEL
      ? { channel: process.env.SEARCH_CHROMIUM_CHANNEL } : {});
    t.after(() => browser.close());
    for (const lang of Object.keys(editions)) {
      const scenarios = [keyboard, sections, pagination, resultCounts];
      if (lang === 'es') scenarios.push(recovery, delayedSearch, composition, rapidTyping);
      for (const scenario of scenarios) {
        await t.test(`${lang} ${scenario.name}`, { timeout: 20_000 }, async () => {
          const site = await openSite(browser, lang);
          try {
            await scenario(site);
            assert.deepEqual(site.errors, []);
          } finally {
            await site.page.close();
          }
        });
      }
    }
  });
}
