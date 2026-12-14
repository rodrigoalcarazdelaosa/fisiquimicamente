const ID_REFERENCES = new Set([
  'aria-activedescendant', 'aria-controls', 'aria-describedby', 'aria-details',
  'aria-errormessage', 'aria-flowto', 'aria-labelledby', 'aria-owns',
  'commandfor', 'for', 'form', 'headers', 'itemref', 'list', 'popovertarget',
]);
const URL_REFERENCES = new Set([
  'clip-path', 'fill', 'filter', 'marker', 'marker-end', 'marker-mid', 'marker-start',
  'mask', 'stroke', 'style',
]);

function fragmentId(hash) {
  const fragment = hash.slice(1);
  try {
    return decodeURIComponent(fragment);
  } catch {
    return fragment;
  }
}

function isPlainClick(event) {
  return !event.defaultPrevented && event.button === 0
    && !event.metaKey && !event.ctrlKey && !event.altKey && !event.shiftKey;
}

function remapReferences(copy, targets) {
  for (const element of copy.querySelectorAll('*')) {
    for (const attribute of element.attributes) {
      const {name, localName, value} = attribute;
      if (ID_REFERENCES.has(name)) {
        attribute.value = value.replace(/\S+/g, id => targets.get(id)?.id ?? id);
      } else if (localName === 'href' && element.localName !== 'a' && value.startsWith('#')) {
        const target = targets.get(fragmentId(value));
        if (target) attribute.value = '#' + target.id;
      } else if (URL_REFERENCES.has(name)) {
        attribute.value = value.replace(/url\(\s*(['"]?)(#[^\s'")]+)\1\s*\)/g, (url, quote, fragment) => {
          const target = targets.get(fragmentId(fragment));
          return target ? `url(${quote}#${target.id}${quote})` : url;
        });
      }
    }
  }
}

export function initFootnotes({footnote, close}) {
  if (typeof HTMLElement.prototype.showPopover !== 'function') return;
  const references = document.querySelectorAll('a.footnote-ref');
  if (!references.length) return;

  const popup = document.createElement('div');
  popup.id = 'bottom-panel';
  popup.className = 'bottom-panel';
  popup.setAttribute('popover', 'auto');
  popup.setAttribute('role', 'dialog');
  popup.setAttribute('aria-label', footnote);
  popup.innerHTML = `
    <div class="popup-wrapper">
      <div id="popup-content" tabindex="-1" autofocus></div>
      <button class="popup-close" type="button" tabindex="0" popovertarget="bottom-panel" popovertargetaction="hide">×</button>
    </div>`;
  const content = popup.querySelector('#popup-content');
  popup.querySelector('.popup-close').setAttribute('aria-label', close);
  document.body.append(popup);
  let nextId = 0;
  const targets = new Map();

  function populate(note) {
    const copy = note.cloneNode(true);
    // Keep the popover's links reachable with Tab when WebKit skips implicit stops.
    for (const link of copy.querySelectorAll('a[href]:not([tabindex])')) link.tabIndex = 0;
    targets.clear();
    for (const element of copy.querySelectorAll('[id]')) {
      const originalId = element.id;
      if (!targets.has(originalId)) targets.set(originalId, element);
      do {
        element.id = `${popup.id}-note-${++nextId}`;
      } while (document.getElementById(element.id));
    }
    if (targets.size) remapReferences(copy, targets);
    content.replaceChildren(...copy.childNodes);
  }

  function clearContent() {
    content.replaceChildren();
    targets.clear();
  }

  for (const link of references) {
    link.setAttribute('aria-haspopup', 'dialog');
    link.addEventListener('click', event => {
      if (!isPlainClick(event)) return;
      const note = document.getElementById(fragmentId(link.hash));
      if (!note) return;
      try {
        popup.hidePopover();
        link.focus({preventScroll: true});
        populate(note);
        popup.showPopover({source: link});
      } catch {
        clearContent();
        return;
      }
      if (popup.matches(':popover-open')) event.preventDefault();
      else clearContent();
    });
  }
  popup.addEventListener('toggle', () => {
    // Let the browser restore focus before removing the previously focused clone.
    if (!popup.matches(':popover-open')) clearContent();
  });
  popup.addEventListener('click', event => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || !isPlainClick(event) || (anchor.target && anchor.target !== '_self')) return;
    if (anchor.classList.contains('footnote-backref')) {
      popup.hidePopover();
      const wrapper = document.getElementById(fragmentId(anchor.hash));
      const reference = wrapper?.matches('a.footnote-ref') ? wrapper : wrapper?.querySelector('a.footnote-ref');
      if (reference) {
        event.preventDefault();
        location.hash = anchor.hash;
        reference.focus({preventScroll: true});
      }
      return;
    }
    const target = targets.get(fragmentId(anchor.getAttribute('href')));
    if (!target) return;

    // Follow local links inside the copy while keeping the shared fragment canonical.
    event.preventDefault();
    target.focus({preventScroll: true});
    if (document.activeElement !== target) {
      target.setAttribute('tabindex', '-1');
      target.focus({preventScroll: true});
    }
    target.scrollIntoView({block: 'nearest'});
  });
  window.addEventListener('scroll', () => popup.hidePopover(), {passive: true});
}
