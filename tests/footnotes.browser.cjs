// Run against a built multihost site with Playwright available to Node:
// HUGO_FOOTNOTES_OUTPUT=/path/to/output node --test tests/footnotes.browser.cjs
const assert = require('node:assert/strict');
const { readFileSync, statSync } = require('node:fs');
const { resolve, sep } = require('node:path');
const { test } = require('node:test');
const { chromium, firefox, webkit } = require('playwright');

const output = process.env.HUGO_FOOTNOTES_OUTPUT;
assert.ok(output, 'Set HUGO_FOOTNOTES_OUTPUT to the generated multihost directory.');

const hosts = { es: 'fisiquimicamente.com', en: 'physichemically.com', ca: 'fisiquimicament.com' };
const music = '/blog/2023/02/01/musica-y-fisica/';
const organic = '/recursos-fisica-quimica/apunts/2batx/quimica/quimica-organica/';
const samples = [
  ['es', music, [1, 3]],
  ['es', '/blog/2022/02/13/como-se-forma-el-arcoiris/', [2]],
  ['es', '/recursos-fisica-quimica/apuntes/2bach/quimica/quimica-organica/', [3]],
  ['es', '/recursos-fisica-quimica/apuntes/2bach/quimica/termodinamica-quimica/', [2, 3]],
  ['es', '/recursos-fisica-quimica/apuntes/2bach/fisica/interaccion-gravitatoria/', [4]],
  ['es', '/recursos-fisica-quimica/apuntes/2bach/fisica/campo-magnetico/', [1]],
  ['es', '/recursos-fisica-quimica/apuntes/1bach/termodinamica/', [1]],
  ['ca', organic, [3]],
];

const popup = '#bottom-panel';
const content = '#popup-content';
const focus = locator => locator.evaluate(element => element === document.activeElement);
const fragment = page => page.evaluate(() => decodeURIComponent(location.hash));
const assertUniqueIds = async page => {
  const duplicates = await page.evaluate(() => {
    const ids = [...document.querySelectorAll('[id]')].map(element => element.id);
    return ids.filter((id, index) => ids.indexOf(id) !== index);
  });
  assert.deepEqual(duplicates, []);
};

async function openSite(browser, lang, options = {}) {
  const origin = `https://${hosts[lang]}`;
  const root = resolve(output, lang);
  const csp = [...readFileSync(resolve(root, '_headers'), 'utf8')
    .matchAll(/^\s*Content-Security-Policy: (.+)$/gm)].map(([, policy]) => policy).join(', ');
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, colorScheme: lang === 'ca' ? 'dark' : 'light',
    reducedMotion: 'reduce', ...options,
  });
  page.setDefaultTimeout(7500);
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', message => {
    if (message.type() === 'error' && message.text().startsWith('Could not load footnotes')) {
      errors.push(message.text());
    }
  });
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    const pathname = decodeURIComponent(url.pathname);
    const path = resolve(root, '.' + pathname + (pathname.endsWith('/') ? 'index.html' : ''));
    if (!path.startsWith(root + sep) || !statSync(path, { throwIfNoEntry: false })?.isFile()) return route.abort();
    return route.fulfill({ path, headers: path.endsWith('.html') && csp ? { 'content-security-policy': csp } : {} });
  });
  return { page, errors, goto: path => page.goto(origin + path, { waitUntil: 'domcontentloaded' }) };
}

const reference = (page, number) => page.locator(`.footnote-ref[href="#fn:${number}"]`).first();
const original = (page, number) => page.locator(`[id="fn:${number}"]`);

async function openNote(page, number) {
  const link = reference(page, number);
  await page.locator(`.footnote-ref[href="#fn:${number}"][aria-haspopup="dialog"]`).first().waitFor();
  await link.evaluate(link => link.scrollIntoView({block: 'center'}));
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  await link.press('Enter');
  await page.locator(popup + ':popover-open').waitFor();
  assert.ok(await focus(page.locator(content)), 'The note content must receive focus');
  return link;
}

async function closedAndEmpty(page) {
  await page.locator(popup).waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.getElementById('popup-content').childNodes.length === 0);
  await assertUniqueIds(page);
}

async function noteLifecycle({ page, goto }, path, number) {
  await goto(path);
  await assertUniqueIds(page);
  const note = original(page, number);
  const html = await note.innerHTML();
  const sourceIds = await note.locator('[id]').evaluateAll(nodes => nodes.map(node => node.id));
  assert.ok(sourceIds.length > 0);
  const link = await openNote(page, number);
  await assertUniqueIds(page);
  const renamed = await page.locator(`${content} [id]`).evaluateAll(nodes => nodes.map(node => node.id));
  assert.equal(renamed.length, sourceIds.length);
  for (const id of renamed) assert.ok(!sourceIds.includes(id));
  assert.equal(await page.locator(popup).getAttribute('role'), 'dialog');
  assert.ok(await page.locator(popup).getAttribute('aria-label'));
  assert.equal(await note.innerHTML(), html);
  assert.equal(await fragment(page), '');
  await page.keyboard.press('Escape');
  await closedAndEmpty(page);
  assert.ok(await focus(link), 'Escape must return focus to the reference');
  assert.equal(await note.innerHTML(), html);
}

async function closeMethods({ page, goto }) {
  await goto(music);
  const first = await openNote(page, 1);
  const firstID = await page.locator(`${content} [id]`).first().getAttribute('id');
  const next = reference(page, 3);
  await next.evaluate(link => link.click());
  await page.waitForFunction(id => {
    const note = document.querySelector('#popup-content [id]');
    return note && note.id !== id && document.getElementById('bottom-panel').matches(':popover-open');
  }, firstID);
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  assert.ok(await page.locator(`${content} .footnote-backref[href="#fnref:3"]`).isVisible());
  assert.equal(await page.locator(`[id="${firstID}"]`).count(), 0);
  await assertUniqueIds(page);
  const close = page.locator(`${popup} .popup-close`);
  assert.ok(await close.getAttribute('aria-label'));
  await page.keyboard.press('Tab');
  assert.ok(await page.evaluate(() => document.getElementById('bottom-panel').contains(document.activeElement)));
  await close.press('Enter');
  await closedAndEmpty(page);
  assert.ok(await focus(next));

  await openNote(page, 1);
  const scrollY = await page.evaluate(() => window.scrollY);
  await page.evaluate(() => window.scrollBy(0, 40));
  await closedAndEmpty(page);
  assert.ok(await focus(first));
  assert.notEqual(await page.evaluate(() => window.scrollY), scrollY);

  await openNote(page, 1);
  const backref = page.locator(`${content} .footnote-backref`);
  assert.equal(await backref.getAttribute('href'), '#fnref:1');
  await backref.press('Enter');
  await page.waitForFunction(() => decodeURIComponent(location.hash) === '#fnref:1');
  await closedAndEmpty(page);
  assert.ok(await focus(first), 'The return link must focus the original reference');
  await page.reload({waitUntil: 'domcontentloaded'});
  assert.equal(await fragment(page), '#fnref:1');
  assert.ok(await page.locator('[id="fnref:1"]').evaluate(node => {
    const rect = node.getBoundingClientRect();
    return rect.bottom > 0 && rect.top < innerHeight;
  }));
}

async function localReferences({ page, goto }) {
  await goto(music);
  const note = original(page, 1);
  await note.evaluate(note => {
    const outside = document.createElement('span');
    outside.id = 'bottom-panel-note-1';
    outside.textContent = 'Outside the note';
    note.before(outside);
    note.insertAdjacentHTML('afterbegin', `
      <a href="#t%C3%ADtulo:nota">Go to the heading</a>
      <section aria-labelledby="título:nota" aria-describedby="note-description bottom-panel-note-1">
        <p id="note-description">A local description</p>
        <h3 id="título:nota" lang="es">Título de prueba</h3>
        <label for="note-input">Label</label><input id="note-input" type="text">
        <svg width="30" height="30" viewBox="0 0 30 30">
          <defs><clipPath id="note-clip"><rect width="20" height="20" /></clipPath>
          <circle id="note-symbol" cx="15" cy="15" r="10" /></defs>
          <use href="#note-symbol" clip-path="url(#note-clip)" />
        </svg>
      </section>`);
  });
  const html = await note.innerHTML();
  const opener = await openNote(page, 1);
  await assertUniqueIds(page);
  const section = page.locator(`${content} section[aria-labelledby]`);
  const ids = await section.evaluate(section => {
    const [description, outside] = section.getAttribute('aria-describedby').split(' ');
    const heading = section.querySelector('h3').id;
    const input = section.querySelector('input').id;
    const symbol = section.querySelector('circle').id;
    const clip = section.querySelector('clipPath').id;
    return {
      heading: section.getAttribute('aria-labelledby') === heading,
      description: section.querySelector('p').id === description,
      outside: outside === 'bottom-panel-note-1',
      label: section.querySelector('label').control.id === input,
      svg: section.querySelector('use').getAttribute('href') === '#' + symbol
        && section.querySelector('use').getAttribute('clip-path') === `url(#${clip})`,
    };
  });
  assert.deepEqual(ids, { heading: true, description: true, outside: true, label: true, svg: true });
  const link = page.locator(`${content} a[href="#t%C3%ADtulo:nota"]`);
  await link.press('Enter');
  assert.ok(await focus(section.locator('h3')));
  assert.equal(await fragment(page), '');
  await page.keyboard.press('Escape');
  await closedAndEmpty(page);
  assert.ok(await focus(opener));
  assert.equal(await note.innerHTML(), html);
}

async function nativeNavigation({ page, goto }, path, number) {
  await goto(path);
  const link = reference(page, number);
  const hash = `#fn:${number}`;
  await Promise.all([page.waitForURL(url => decodeURIComponent(url.hash) === hash), link.press('Enter')]);
  const note = original(page, number);
  assert.ok((await note.textContent()).trim());
  await page.reload({waitUntil: 'domcontentloaded'});
  assert.equal(await fragment(page), hash);
  assert.ok(await note.evaluate(note => note.getBoundingClientRect().bottom > 0));
  const backref = note.locator('.footnote-backref').first();
  const returnHash = await backref.getAttribute('href');
  await Promise.all([page.waitForURL(url => decodeURIComponent(url.hash) === returnHash), backref.press('Enter')]);
}

for (const [name, type] of Object.entries({ chromium, firefox, webkit })) {
  test(name, { timeout: 240_000 }, async t => {
    const browser = await type.launch(name === 'chromium' && process.env.FOOTNOTES_CHROMIUM_CHANNEL
      ? { channel: process.env.FOOTNOTES_CHROMIUM_CHANNEL } : {});
    t.after(() => browser.close());
    async function inPage(title, lang, run, options) {
      await t.test(title, { timeout: 20_000 }, async () => {
        const site = await openSite(browser, lang, options);
        try {
          await run(site);
          assert.deepEqual(site.errors, []);
        } finally { await site.page.close(); }
      });
    }

    for (const [lang, path, notes] of samples) {
      for (const number of notes) {
        await inPage(`${lang} ${path} fn:${number}`, lang, site => noteLifecycle(site, path, number));
      }
    }
    await inPage('alternating notes, close button, scroll and return link', 'es', closeMethods);
    await inPage('local references and canonical fragments', 'es', localReferences);
    for (const [lang, path, number] of [['es', music, 1], ['en', '/donations/', 1], ['ca', organic, 3]]) {
      await inPage(`${lang} without JavaScript`, lang, site => nativeNavigation(site, path, number), { javaScriptEnabled: false });
      await inPage(`${lang} without Popover`, lang, async site => {
        await site.page.addInitScript(() => { delete HTMLElement.prototype.showPopover; });
        await nativeNavigation(site, path, number);
        assert.equal(await site.page.locator(popup).count(), 0);
      });
    }
    for (const mode of ['canceled', 'failed']) {
      await inPage(`native links when popover opening is ${mode}`, 'es', async ({page, goto}) => {
        await page.addInitScript(mode => {
          if (mode === 'failed') {
            HTMLElement.prototype.showPopover = () => {
              window.footnoteOpenAttempted = true;
              throw new DOMException('Cannot open this popover', 'InvalidStateError');
            };
          } else {
            document.addEventListener('beforetoggle', event => {
              if (event.target.id !== 'bottom-panel' || event.newState !== 'open') return;
              window.footnoteOpenAttempted = true;
              event.preventDefault();
            }, true);
          }
        }, mode);
        await goto(music);
        const link = page.locator('.footnote-ref[href="#fn:1"][aria-haspopup="dialog"]').first();
        await Promise.all([page.waitForURL(url => decodeURIComponent(url.hash) === '#fn:1'), link.press('Enter')]);
        assert.ok(await page.evaluate(() => window.footnoteOpenAttempted));
        await closedAndEmpty(page);
      });
    }
  });
}
