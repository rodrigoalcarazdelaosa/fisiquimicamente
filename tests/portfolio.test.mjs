import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';

const source = readFileSync(new URL('../assets/js/wowchemy.js', import.meta.url), 'utf8');
const portfolio = source.slice(source.indexOf('function initPortfolio('), source.indexOf('function initPage()'));

function setup(categoryParam, search = '') {
  const location = new URL(`https://example.com/resources/${search}`);
  const listeners = {};
  const history = {
    state: null,
    pushState(_state, _title, url) { location.href = url.href; },
  };
  const filters = ['', 'physics', 'chemistry'].map(category => {
    const attributes = new Map([['data-category', category]]);
    return {
      dataset: { category, filter: category ? `.${category}` : '*' },
      classList: { toggle() {}, remove() {} },
      hasAttribute: name => attributes.has(name),
      setAttribute: (name, value) => attributes.set(name, value),
      removeAttribute: name => attributes.delete(name),
      getAttribute: name => attributes.get(name),
      addEventListener(name, callback) { this[name] = callback; },
    };
  });
  const items = ['physics', 'chemistry'].map(category => ({
    classList: { toggle(_name, hidden) { this.hidden = hidden; } },
    matches: selector => selector === '*' || selector === `.${category}`,
  }));
  const section = {
    querySelector(selector) {
      if (selector === '.project-filters') return { dataset: { categoryParam } };
      return null;
    },
    querySelectorAll: () => filters,
  };
  const container = {
    closest: () => section,
    children: items,
    dispatchEvent() {},
  };
  const window = { addEventListener(name, callback) { listeners[name] = callback; } };
  runInNewContext(`${portfolio}\ninitPortfolio(container);`, {
    container, location, history, window, URL, URLSearchParams, Event,
  });
  const click = index => filters[index].click({ button: 0, preventDefault() {} });
  return { location, filters, items, listeners, click };
}

test('English filters accept old links and generate localized URLs', () => {
  const site = setup('category', '?categoria=physics&other=1#section');
  assert.equal(site.filters[1].getAttribute('aria-current'), 'true');
  assert.deepEqual(site.items.map(item => item.classList.hidden), [false, true]);
  assert.equal(site.filters[2].href, 'https://example.com/resources/?other=1&category=chemistry#section');

  site.click(2);
  assert.equal(site.location.href, 'https://example.com/resources/?other=1&category=chemistry#section');
  assert.deepEqual(site.items.map(item => item.classList.hidden), [true, false]);
  site.click(0);
  assert.equal(site.location.href, 'https://example.com/resources/?other=1#section');

  site.location.search = '?category=physics&categoria=chemistry';
  site.listeners.popstate();
  assert.equal(site.filters[1].getAttribute('aria-current'), 'true');
  site.click(0);
  assert.equal(site.location.search, '');
});

test('Spanish and Catalan filters keep using categoria', () => {
  const site = setup('categoria', '?categoria=physics');
  assert.equal(site.filters[1].getAttribute('aria-current'), 'true');
  site.click(2);
  assert.equal(site.location.search, '?categoria=chemistry');
  site.click(0);
  assert.equal(site.location.search, '');
});
