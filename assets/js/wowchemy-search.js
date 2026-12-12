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
    more.hidden = true;
    errorStatus.textContent = i18n.error;
    retry.hidden = false;
  }

  function renderResults({total, results}, query, isCurrent) {
    const header = document.createElement(total ? 'h3' : 'div');
    header.className = total ? 'mt-0' : 'search-no-results';
    header.textContent = total ? total + ' ' + i18n.results : i18n.no_results;
    hits.replaceChildren(header);
    resultStatus.textContent = header.textContent;
    if (!total) return;

    let rendered = 0;
    let loadingMore = false;
    function appendPage(page, focus) {
      const fragment = document.createDocumentFragment();
      page.forEach(({hits: [result]}, index) => {
        const entry = template.content.firstElementChild.cloneNode(true);
        entry.id = 'summary-' + (rendered + index);
        const link = entry.querySelector('a');
        link.href = result.url;
        link.textContent = result.anchor ? result.pageCrumbs.at(-1) || result.title : result.title;
        const context = [...result.pageCrumbs.slice(0, -1), ...result.localCrumbs];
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
          if (Mark && isCurrent()) new Mark(entries).mark(query);
        }).catch(console.warn);
      }));
    }

    showMore = async () => {
      if (!isCurrent() || loadingMore) return;
      loadingMore = true;
      try {
        const next = await findResults(query, rendered);
        if (isCurrent()) appendPage(next.results, true);
      } catch (error) {
        showError(error, isCurrent);
      } finally {
        loadingMore = false;
      }
    };
    appendPage(results, false);
  }

  async function search() {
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
    if (!query) return;
    try {
      const results = await findResults(query);
      if (!isCurrent()) return;
      renderResults(results, query, isCurrent);
    } catch (error) {
      showError(error, isCurrent);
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
    search();
  });
  input.addEventListener('blur', () => clearTimeout(timer));
  more.addEventListener('click', () => showMore?.());
  retry.addEventListener('click', () => {
    input.focus();
    search();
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
    if (input.value.trim()) search();
  };
}
