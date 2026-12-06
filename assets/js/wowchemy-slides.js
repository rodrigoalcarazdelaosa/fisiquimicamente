/* Reveal.js integration, adapted from Hugo Blox Builder (MIT). */
import {slides} from '@params';

// Reveal and its plugins expect camelCase, including in nested option objects.
function revealOptions(value) {
  if (Array.isArray(value)) return value.map(revealOptions);
  if (!value || typeof value !== 'object') return value;
  return Object.fromEntries(Object.entries(value).map(([key, option]) => [
    key.replace(/[-_]([a-z])/gi, (_, letter) => letter.toUpperCase()),
    revealOptions(option)
  ]));
}

const options = revealOptions(slides?.reveal_options || {});
const presentation = document.querySelector('.slides-deck');
const readingHeader = document.querySelector('.slides-reading-header');

const query = new URLSearchParams(location.search);
const printView = query.get('view') === 'print' || query.has('print-pdf');

function prepareMedia() {
  for (const frame of presentation.querySelectorAll('iframe[data-slide-embed]')) {
    if (printView) {
      frame.loading = 'eager';
      frame.src = frame.dataset.src;
      frame.removeAttribute('data-src');
      continue;
    }

    function keepLoaded() {
      if (!frame.hasAttribute('src')) return;
      // Keep simulations and video playback positions when revisiting a slide.
      frame.removeAttribute('data-src');
      frame.removeAttribute('data-lazy-loaded');
      frame.removeEventListener('load', keepLoaded);
    }
    frame.addEventListener('load', keepLoaded);
  }
}

function scrollToReadingSlide() {
  const hash = location.hash.replace(/^#\/?/, '');
  const indices = hash.match(/^(\d+)(?:\/(\d+))?(?:\/-?\d+)?$/);
  if (indices) {
    const base = options.hashOneBasedIndex ? 1 : 0;
    const h = Math.max(0, Number(indices[1]) - base);
    const v = Math.max(0, Number(indices[2] ?? base) - base);
    const horizontal = presentation.querySelectorAll(':scope > .slides > section')[h];
    const target = horizontal?.querySelectorAll(':scope > section')[v] ?? horizontal;
    target?.scrollIntoView();
  } else if (location.hash.startsWith('#/')) {
    try {
      const id = decodeURIComponent(hash.replace(/\/-?\d+$/, ''));
      document.getElementById(id)?.scrollIntoView();
    } catch (error) {
      if (!(error instanceof URIError)) throw error;
    }
  }
}

function showReadingView() {
  window.Reveal = undefined;
  presentation.classList.remove('reveal');
  readingHeader.hidden = false;
  scrollToReadingSlide();
  window.addEventListener('hashchange', scrollToReadingSlide);
}

function revealStylesAvailable() {
  const style = document.querySelector('link[data-reveal-style]');
  try {
    return style?.sheet?.cssRules.length > 0;
  } catch {
    // A stylesheet that failed to load may still have an inaccessible CSSOM object.
    return false;
  }
}

async function initializePresentation() {
  const deck = window.Reveal;
  if (!deck?.initialize || !revealStylesAvailable()) {
    showReadingView();
    return;
  }

  presentation.classList.add('reveal');
  readingHeader.hidden = true;
  prepareMedia();
  try {
    await deck.initialize(options);
  } catch (error) {
    console.warn('Could not initialize Reveal', error);
    try {
      deck.destroy?.();
    } catch (cleanupError) {
      console.warn('Could not clean up Reveal', cleanupError);
    }
    showReadingView();
  }
}

if (presentation) initializePresentation();
