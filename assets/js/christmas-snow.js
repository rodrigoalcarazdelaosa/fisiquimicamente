// Magic Snowflakes 7.1.0, https://github.com/hcodes/snowflakes (MIT).
import Snowflakes from './vendor/magic-snowflakes.esm.js';

const toggle = document.getElementById('christmas-snow-toggle');
const motion = matchMedia('(prefers-reduced-motion: reduce)');
const storageKey = 'christmasSnowPaused';
let snow;
let paused = null;

function restorePreference() {
  try {
    const savedPreference = localStorage.getItem(storageKey);
    paused = savedPreference === null ? null : savedPreference === 'true';
  } catch {
    // The control still works on this page when storage is blocked.
  }
  updateSnow();
}

function showInitialFlakes() {
  // Spread the first fall across the viewport without changing subsequent falls.
  const flakes = snow.container.querySelectorAll('.snowflake');
  flakes.forEach((flake, index) => {
    const [fall] = flake.getAnimations?.() ?? [];
    if (!fall) return;
    const { delay, duration } = fall.effect.getComputedTiming();
    fall.currentTime = delay + duration * (index + 0.5) / flakes.length;
  });
}

function updateSnow() {
  const enabled = !(paused ?? motion.matches);
  toggle.hidden = false;
  toggle.setAttribute('aria-pressed', String(enabled));

  if (!enabled || document.hidden) {
    snow?.stop();
    snow?.hide();
    return;
  }

  if (!snow) {
    snow = new Snowflakes({ color: '#88c0d0', zIndex: 9 });
    snow.container.setAttribute('aria-hidden', 'true');
    showInitialFlakes();
  }
  snow.show();
  snow.start();
}

toggle.addEventListener('click', () => {
  paused = toggle.getAttribute('aria-pressed') === 'true';
  try {
    localStorage.setItem(storageKey, String(paused));
  } catch {
    // Keep the new setting in memory.
  }
  updateSnow();
});

motion.addEventListener('change', updateSnow);
document.addEventListener('visibilitychange', updateSnow);
window.addEventListener('pageshow', restorePreference);
restorePreference();
