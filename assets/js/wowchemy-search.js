const RESULTS_PER_PAGE = 20;

function normalizeSearchText(text) {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/\s+/g, ' ').trim();
}

export function initSearch({search_config, i18n, content_type, libraries}) {
  const dialog = document.querySelector('#search');
  if (!dialog) return;
  const input = dialog.querySelector('#search-query');
  const hits = dialog.querySelector('#search-hits');
  const suggestions = dialog.querySelector('#search-common-queries');
  const resultStatus = dialog.querySelector('#search-result-status');
  const errorStatus = dialog.querySelector('#search-error');
  const retry = dialog.querySelector('#search-retry');
  const more = dialog.querySelector('#search-more');
  const template = document.querySelector('#search-hit-fuse-template');
  if (!input || !hits || !resultStatus || !errorStatus || !retry || !more || !template) return;

  const scriptLoads = new Map();
  let engine;
  let reloadIndex = false;
  let fuse;
  let fuseRetries = 0;
  let timer;
  let generation = 0;
  let showMore;

  function loadScript({url, integrity}) {
    if (scriptLoads.has(url)) return scriptLoads.get(url);
    const loading = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = url;
      script.integrity = integrity;
      script.crossOrigin = 'anonymous';
      script.onload = resolve;
      script.onerror = () => {
        script.remove();
        scriptLoads.delete(url);
        reject(new Error('Could not load ' + url));
      };
      document.head.append(script);
    });
    scriptLoads.set(url, loading);
    return loading;
  }

  async function loadIndex() {
    try {
      const response = await fetch(search_config.indexURI, {cache: reloadIndex ? 'reload' : 'default'});
      if (!response.ok) throw new Error('Search index: ' + response.status);
      const index = await response.json();
      if (!Array.isArray(index)) throw new Error('Invalid search index');
      reloadIndex = false;
      return index;
    } catch (error) {
      reloadIndex = true;
      throw error;
    }
  }

  async function importFuse() {
    const {url, integrity} = libraries.fuse;
    const source = new URL(url, location.href);
    // A failed module load can remain cached for its URL.
    if (fuseRetries) source.searchParams.set('retry', fuseRetries);
    const link = document.createElement('link');
    if (link.relList.supports('modulepreload')) {
      link.rel = 'modulepreload';
      link.href = source.href;
      link.integrity = integrity;
      link.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = () => {
          link.remove();
          reject(new Error('Could not load Fuse'));
        };
        document.head.append(link);
      });
    }
    return (await import(source.href)).default;
  }

  function loadEngine() {
    if (!engine) {
      fuse ??= importFuse().catch(error => {
        fuse = null;
        fuseRetries++;
        throw error;
      });
      engine = Promise.all([loadIndex(), fuse]).then(([index, Fuse]) => {
        const options = {
          ignoreDiacritics: true,
          threshold: search_config.threshold,
          minMatchCharLength: search_config.minLength,
          keys: [
            {name: 'title', weight: 0.99}, {name: 'headings', weight: 0.85}, {name: 'summary', weight: 0.6},
            {name: 'authors', weight: 0.5},
            // Keep fuzzy matching on long documents bounded.
            {name: 'content', weight: 0.2, getFn: item => item.content?.slice(0, 5000)},
            {name: 'tags', weight: 0.5}, {name: 'categories', weight: 0.5},
          ],
        };
        const phrases = new Fuse(index, options);
        const bodies = index.map(({content}) => normalizeSearchText(content ?? ''));
        let words;
        return query => {
          const matches = phrases.search(query);
          const literal = normalizeSearchText(query);
          if (literal) {
            const found = new Set(matches.map(({refIndex}) => refIndex));
            bodies.forEach((text, refIndex) => {
              if (!found.has(refIndex) && text.includes(literal)) {
                matches.push({item: index[refIndex], refIndex});
              }
            });
          }
          if (matches.length || !/\s/.test(query)) return matches;
          words ??= new Fuse(index, {...options, useTokenSearch: true});
          return words.search(query);
        };
      }).catch(error => { engine = null; throw error; });
    }
    return engine;
  }

  function loadHighlighter() {
    return loadScript(libraries.mark).then(() => window.Mark).catch(console.warn);
  }

  function clearError() {
    errorStatus.textContent = '';
    retry.hidden = true;
  }

  function renderResults(results, query, isCurrent) {
    const header = document.createElement(results.length ? 'h3' : 'div');
    header.className = results.length ? 'mt-0' : 'search-no-results';
    header.textContent = results.length ? results.length + ' ' + i18n.results : i18n.no_results;
    hits.replaceChildren(header);
    resultStatus.textContent = header.textContent;
    if (!results.length) return;

    let rendered = 0;
    function appendPage(focus) {
      if (!isCurrent()) return;
      const fragment = document.createDocumentFragment();
      const page = results.slice(rendered, rendered + RESULTS_PER_PAGE);
      page.forEach(({item}, index) => {
        const hit = template.content.firstElementChild.cloneNode(true);
        hit.id = 'summary-' + (rendered + index);
        const link = hit.querySelector('a');
        link.href = item.relpermalink;
        link.textContent = item.title;
        hit.querySelector('.search-hit-type').textContent = content_type[item.section] ?? item.section;
        hit.querySelector('.search-hit-description').textContent = item.summary;
        fragment.append(hit);
      });
      const firstLink = fragment.querySelector('a');
      const entries = fragment.querySelectorAll('.search-hit');
      hits.append(fragment);
      rendered += page.length;
      if (focus && firstLink) {
        firstLink.focus({preventScroll: true});
        firstLink.scrollIntoView({block: 'center'});
      }
      more.hidden = rendered >= results.length;

      // Give the browser a frame to show the results before highlighting their text.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!isCurrent()) return;
        loadHighlighter().then(Mark => {
          if (Mark && isCurrent()) new Mark(entries).mark(query);
        }).catch(console.warn);
      }));
    }

    showMore = () => appendPage(true);
    appendPage(false);
  }

  async function search(force = false) {
    const current = ++generation;
    const isCurrent = () => current === generation && dialog.open;
    const query = input.value.trim();
    const url = new URL(location.href);
    if (query) url.searchParams.set('q', query);
    else url.searchParams.delete('q');
    history.replaceState(history.state, '', url);
    hits.replaceChildren();
    resultStatus.textContent = '';
    more.hidden = true;
    showMore = undefined;
    clearError();
    if (suggestions) suggestions.hidden = !!query;
    if (!query || (!force && query.length < search_config.minLength)) return;
    try {
      const find = await loadEngine();
      if (!isCurrent()) return;
      const results = find(query);
      renderResults(results, query, isCurrent);
    } catch (error) {
      console.error('Search unavailable', error);
      if (!isCurrent()) return;
      errorStatus.textContent = i18n.error;
      retry.hidden = false;
    }
  }

  input.addEventListener('focus', () => {
    loadEngine().catch(console.error);
  });
  input.addEventListener('input', () => {
    ++generation;
    more.hidden = true;
    clearError();
    clearTimeout(timer);
    timer = setTimeout(() => search(), 250);
  });
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter') return;
    clearTimeout(timer);
    search(true);
  });
  input.addEventListener('blur', () => clearTimeout(timer));
  more.addEventListener('click', () => showMore?.());
  retry.addEventListener('click', () => {
    input.focus();
    search(true);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    ++generation;
    clearTimeout(timer);
    resultStatus.textContent = '';
    clearError();
  });

  const initial = new URLSearchParams(location.search).get('q');
  if (initial) input.value = initial;
  return () => {
    if (input.value.trim()) search(true);
  };
}
