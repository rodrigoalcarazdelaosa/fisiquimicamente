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
      // Videos in the PDF use links instead of depending on an embedded player.
      if (frame.dataset.src.startsWith('https://player.vimeo.com/')) {
        frame.removeAttribute('data-src');
        continue;
      }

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

function loadPrintImages() {
  const images = [...presentation.querySelectorAll('img')];
  for (const image of images) {
    if (image.loading === 'lazy') image.loading = 'eager';
  }
  // A failed external image must not prevent the rest of the deck from printing.
  return Promise.allSettled(images.map(image => image.decode()));
}

function fitPrintSlide(slide) {
  const pageHeight = slide.parentElement.clientHeight;
  const {offsetWidth, offsetTop, scrollWidth, scrollHeight} = slide;
  if (scrollWidth <= offsetWidth && offsetTop + scrollHeight <= pageHeight) {
    slide.style.removeProperty('--print-slide-scale');
    slide.style.removeProperty('--print-slide-offset');
    return;
  }

  // Measure the unscaled content, including anything that loaded after Reveal's first layout.
  const scale = Math.min(1, offsetWidth / scrollWidth, pageHeight / scrollHeight);
  const left = (offsetWidth - scrollWidth * scale) / 2;
  const top = (pageHeight - scrollHeight * scale) / 2 - offsetTop;
  slide.style.setProperty('--print-slide-scale', scale);
  slide.style.setProperty('--print-slide-offset', `${left}px ${top}px`);
}

function watchPrintLayout(deck) {
  const slides = () => presentation.querySelectorAll('.pdf-page > section');
  const resizing = new ResizeObserver(entries => {
    for (const {target} of entries) fitPrintSlide(target);
  });

  deck.on('pdf-ready', () => {
    for (const slide of slides()) {
      fitPrintSlide(slide);
      resizing.observe(slide);
    }
  });
  window.addEventListener('beforeprint', () => slides().forEach(fitPrintSlide));
}

function omitEmptyFragmentPages() {
  for (const slide of presentation.querySelectorAll('.pdf-page > section:has(.fragment)')) {
    const page = slide.parentElement;
    const next = page.nextElementSibling?.querySelector(':scope > section');
    // Reveal puts each fragment step directly after the initial state of the same slide.
    if (!next?.querySelector('.current-fragment') || next.textContent !== slide.textContent) continue;
    if (slide.querySelector('.fragment.visible') ||
        page.querySelector('.speaker-notes-pdf, .slide-background-content[style], .slide-background-content > *')) continue;
    if (Object.keys(slide.dataset).some(key => key.startsWith('background'))) continue;

    const fragments = [...slide.querySelectorAll('.fragment')];
    if (fragments.some(fragment => {
      const {visibility, opacity} = getComputedStyle(fragment);
      return visibility === 'visible' && opacity !== '0';
    })) continue;

    const remainder = slide.cloneNode(true);
    remainder.querySelectorAll('.fragment').forEach(fragment => fragment.remove());
    const decoration = remainder.querySelector('[class], [style], :not(h1, h2, h3, h4, h5, h6, p, div, span, ul, ol, li, dl, dt, dd)');
    if (!remainder.textContent.trim() && !decoration) {
      page.remove();
    }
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
    if (printView) {
      options.pdfMaxPagesPerSlide ??= 1;
      options.plugins = [...(options.plugins ?? []), {id: 'print-images', init: loadPrintImages}];
      deck.on('pdf-ready', omitEmptyFragmentPages);
      if (options.pdfMaxPagesPerSlide === 1) watchPrintLayout(deck);
    }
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
