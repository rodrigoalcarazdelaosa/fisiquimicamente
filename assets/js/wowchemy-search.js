const RESULTS_PER_PAGE = 20;

export function initSearch({i18n, highlighter}) {
  const dialog = document.querySelector('#search');
  if (!dialog) return;
  const input = dialog.querySelector('#search-query');
  const hits = dialog.querySelector('#search-hits');
  const suggestions = dialog.querySelector('#search-common-queries');
  const resultStatus = dialog.querySelector('#search-result-status');
  const errorStatus = dialog.querySelector('#search-error');
  const retry = dialog.querySelector('#search-retry');
  const more = dialog.querySelector('#search-more');
  const template = dialog.querySelector('#search-hit-template');
  if (!input?.dataset.searchClient || !hits || !resultStatus || !errorStatus || !retry || !more || !template) return;

  let mark;
  let clientModule;
  let engine;
  let clientRetries = 0;
  let timer;
  let generation = 0;
  let showMore;
  let composing = false;

  function loadHighlighter() {
    mark ??= new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = highlighter.url;
      script.integrity = highlighter.integrity;
      script.crossOrigin = 'anonymous';
      script.onload = () => resolve(window.Mark);
      script.onerror = () => {
        script.remove();
        mark = undefined;
        reject(new Error('Could not load ' + highlighter.url));
      };
      document.head.append(script);
    });
    return mark;
  }

  async function importClient() {
    const source = new URL(input.dataset.searchClient, location.href);
    // A failed module load can remain cached for its URL.
    if (clientRetries) source.searchParams.set('retry', clientRetries);
    const link = document.createElement('link');
    if (link.relList.supports('modulepreload')) {
      link.rel = 'modulepreload';
      link.href = source.href;
      link.integrity = input.dataset.searchIntegrity;
      link.crossOrigin = 'anonymous';
      await new Promise((resolve, reject) => {
        link.onload = resolve;
        link.onerror = () => {
          link.remove();
          reject(new Error('Could not load the Hugo search client'));
        };
        document.head.append(link);
      });
    }
    return import(source.href);
  }

  function loadEngine() {
    clientModule ??= importClient().catch(error => {
      clientModule = undefined;
      clientRetries++;
      throw error;
    });
    engine ??= clientModule.then(async ({createSearch}) => {
      const client = createSearch();
      await client.init();
      return client;
    }).catch(error => {
      engine = undefined;
      throw error;
    });
    return engine;
  }

  async function findResults(query, offset = 0) {
    const loading = loadEngine();
    const client = await loading;
    try {
      return await client.search(query, {limit: RESULTS_PER_PAGE, offset, groupByPage: true});
    } catch (error) {
      // Hugo caches failed fetches within a client instance.
      if (engine === loading) engine = undefined;
      throw error;
    }
  }

  function clearError() {
    errorStatus.textContent = '';
    retry.hidden = true;
  }

  function showError(error, isCurrent) {
    console.error('Search unavailable', error);
    if (!isCurrent()) return;
    errorStatus.textContent = i18n.error;
    retry.hidden = false;
    if (document.activeElement === more) retry.focus();
    more.hidden = true;
  }

  function renderResults({total, results}, query, isCurrent) {
    const header = document.createElement(total ? 'h3' : 'div');
    header.className = total ? 'mt-0' : 'search-no-results';
    const resultLabel = total === 1 ? i18n.result : i18n.results;
    header.textContent = total ? total + ' ' + resultLabel : i18n.no_results;
    hits.replaceChildren(header);
    resultStatus.textContent = header.textContent;
    if (!total) return;

    let rendered = 0;
    let loadingMore = false;
    function appendPage(page, focus) {
      const fragment = document.createDocumentFragment();
      page.forEach(({hits: [result], meta}, index) => {
        const entry = template.content.firstElementChild.cloneNode(true);
        entry.id = 'summary-' + (rendered + index);
        const link = entry.querySelector('a');
        link.href = result.url;
        const section = link.querySelector('.search-hit-section');
        if (meta?.section) {
          section.textContent = meta.section;
          section.hidden = false;
        }
        const title = result.anchor ? result.pageCrumbs.at(-1) || result.title : result.title;
        link.querySelector('.search-hit-title').textContent = title;
        const trail = meta?.trail ?? result.pageCrumbs.slice(0, -1);
        const local = result.localCrumbs;
        const context = [...trail, ...(local[0] === title ? local.slice(1) : local)];
        entry.querySelector('.search-hit-type').textContent = context.join(' › ');
        entry.querySelector('.search-hit-description').textContent = result.snippet;
        fragment.append(entry);
      });
      const firstLink = fragment.querySelector('a');
      const entries = fragment.querySelectorAll('.search-hit');
      hits.append(fragment);
      rendered += page.length;
      if (focus && firstLink) {
        firstLink.focus({preventScroll: true});
        firstLink.scrollIntoView({block: 'center'});
      }
      more.hidden = !page.length || rendered >= total;

      // Give the browser a frame to show the results before highlighting their text.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!isCurrent()) return;
        loadHighlighter().then(Mark => {
          if (Mark && isCurrent()) new Mark(entries).mark(query.replaceAll('"', ''), {exclude: ['.search-hit-section']});
        }).catch(console.warn);
      }));
    }

    showMore = async () => {
      if (!isCurrent() || loadingMore) return;
      const focused = document.activeElement;
      loadingMore = true;
      try {
        const next = await findResults(query, rendered);
        if (isCurrent()) appendPage(next.results, document.activeElement === focused);
      } catch (error) {
        showError(error, isCurrent);
      } finally {
        loadingMore = false;
      }
    };
    appendPage(results, false);
  }

  function updateQueryURL(query) {
    const url = new URL(location.href);
    if (query) url.searchParams.set('q', query);
    else if (url.searchParams.has('q')) url.searchParams.delete('q');
    else return;
    if (url.href !== location.href) history.replaceState(history.state, '', url);
  }

  function updateSearch(immediate = false) {
    clearTimeout(timer);
    const current = ++generation;
    const isCurrent = () => current === generation && dialog.open;
    const query = input.value.trim();
    hits.replaceChildren();
    resultStatus.textContent = '';
    more.hidden = true;
    showMore = undefined;
    clearError();
    if (suggestions) suggestions.hidden = !!query;
    const ready = query && !composing;
    // Drop the previous shareable query while edits are pending. WebKit limits history writes.
    if (!immediate || !ready) updateQueryURL('');
    if (!ready) return;

    async function run() {
      if (!isCurrent()) return;
      updateQueryURL(query);
      try {
        const results = await findResults(query);
        if (isCurrent()) renderResults(results, query, isCurrent);
      } catch (error) {
        showError(error, isCurrent);
      }
    }

    if (immediate) run();
    else timer = setTimeout(run, 250);
  }

  input.addEventListener('focus', () => {
    loadEngine().catch(console.error);
  });
  input.addEventListener('compositionstart', () => {
    composing = true;
    clearTimeout(timer);
  });
  input.addEventListener('compositionend', () => {
    composing = false;
    updateSearch();
  });
  input.addEventListener('input', () => updateSearch());
  input.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || composing || event.isComposing) return;
    updateSearch(true);
  });
  more.addEventListener('click', () => showMore?.());
  retry.addEventListener('click', () => {
    input.focus();
    updateSearch(true);
  });
  dialog.addEventListener('close', () => {
    if (dialog.open) return;
    ++generation;
    clearTimeout(timer);
    composing = false;
    resultStatus.textContent = '';
    clearError();
  });

  const initial = new URLSearchParams(location.search).get('q');
  if (initial) input.value = initial;
  return () => updateSearch(true);
}
