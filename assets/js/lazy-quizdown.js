import {url, integrity, options, mode, messages} from '@params';

let library;
let failures = 0;

function loadQuizdown() {
  return library ??= new Promise((resolve, reject) => {
    const script = document.createElement('script');
    const source = new URL(url, location.href);
    if (failures) source.searchParams.set('retry', failures);
    script.src = source.href;
    script.integrity = integrity;
    script.crossOrigin = 'anonymous';
    const fail = () => {
      script.remove();
      reject(new Error('Could not load Quizdown'));
    };
    script.onload = () => {
      if (typeof window.quizdown?.createApp === 'function') resolve(window.quizdown);
      else fail();
    };
    script.onerror = fail;
    document.head.append(script);
  }).catch(error => {
    library = undefined;
    failures++;
    throw error;
  });
}

function prepareQuiz(quiz) {
  const source = quiz.querySelector('.quizdown-source');
  const status = quiz.parentElement.querySelector('.quizdown-status');
  const retry = quiz.parentElement.querySelector('.quizdown-retry');
  const markdown = source.innerHTML;
  source.hidden = true;
  retry.textContent = messages.retry;
  let loading = false;
  let rendered = false;

  async function render() {
    if (loading || rendered) return;
    loading = true;
    if (!retry.hidden) {
      status.textContent = messages.retrying;
      retry.setAttribute('aria-disabled', 'true');
    }

    try {
      const quizdown = await loadQuizdown();
      const app = quizdown.createApp(markdown, quiz, options);
      if (!app) throw new Error('Could not render Quizdown');
      rendered = true;
      if (document.activeElement === retry) quiz.focus({preventScroll: true});
      retry.hidden = true;
      status.textContent = '';
    } catch (error) {
      console.warn('Quizdown unavailable', error);
      quiz.shadowRoot?.replaceChildren();
      status.textContent = messages.error;
      retry.hidden = false;
    } finally {
      loading = false;
      retry.removeAttribute('aria-disabled');
      quiz.removeAttribute('data-quizdown-pending');
    }
  }

  retry.addEventListener('click', render);
  return render;
}

const quizzes = new Map([...document.querySelectorAll('[data-quizdown-pending]')]
  .map(quiz => [quiz, prepareQuiz(quiz)]));
if (mode === 'eager-first' && quizzes.size) {
  const [quiz, render] = quizzes.entries().next().value;
  quizzes.delete(quiz);
  render();
}

if (mode !== 'eager' && 'IntersectionObserver' in window) {
  const observer = new IntersectionObserver(entries => {
    for (const {target, isIntersecting} of entries) {
      if (!isIntersecting) continue;
      observer.unobserve(target);
      quizzes.get(target)();
      quizzes.delete(target);
    }
  }, {rootMargin: '300px 0px'});
  for (const quiz of quizzes.keys()) observer.observe(quiz);
} else {
  for (const render of quizzes.values()) render();
  quizzes.clear();
}
