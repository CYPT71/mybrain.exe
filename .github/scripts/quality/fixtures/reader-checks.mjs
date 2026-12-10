const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function check(condition, message) { if (!condition) throw new Error(message); }
async function until(predicate, message) {
  for (let attempt = 0; attempt < 150; attempt++) {
    if (predicate()) return;
    await delay(20);
  }
  throw new Error(message + ' ' + JSON.stringify({
    active: [...document.querySelectorAll('.reader-spread')].findIndex(node => node.classList.contains('is-active')),
    leaf: !!document.querySelector('.reader-turn-leaf'), pages: document.querySelectorAll('.reader-pages').length,
  }));
}

export async function runReaderChecks() {
  const content = document.querySelector('.article-content');
  for (let index = 0; index < 12; index++) {
    const p = document.createElement('p');
    p.textContent = `Paragraphe ${index}. ` + 'Une lecture claire conserve son contenu lors du feuilletage. '.repeat(12);
    content.append(p);
  }
  const sourceText = content.textContent;
  await import('/theme/assets/js/reader-experience.js');
  const { webGlSceneDebugSnapshot: getWebGlStats } = await import('/theme/assets/js/webgl-registry.js');
  const { startReaderPageTurn } = await import('/theme/assets/js/reader-page-turn.js');
  const spreads = () => [...content.querySelectorAll('.reader-spread')];
  const active = () => spreads().findIndex(spread => spread.classList.contains('is-active'));
  const leaf = () => content.querySelector('.reader-turn-leaf');
  const previous = document.querySelector('[data-reader-previous]');
  const next = document.querySelector('[data-reader-next]');
  await until(() => spreads().length > 2, 'Content did not paginate');
  await delay(500); // Allow the initial ResizeObserver delivery to settle.
  check(active() === 0 && previous.disabled, 'First spread is not bounded');
  check([...content.querySelectorAll('.reader-page-content')].map(page => page.textContent).join('') === sourceText,
    'Pagination changed editorial text');

  let contexts = 0;
  let released = 0;
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const gl = nativeGetContext.call(this, type, ...args);
    if (type === 'webgl' && gl) {
      contexts++;
      this.addEventListener('webglcontextlost', () => released++, { once: true });
    }
    return gl;
  };
  for (let turn = 0; turn < 20; turn++) {
    const expected = turn % 2 === 0 ? 1 : 0;
    (expected ? next : previous).click();
    if (turn === 0) {
      check(leaf(), 'Turn overlay was not created');
      next.click(); next.click();
      check(content.querySelectorAll('.reader-turn-leaf').length === 1, 'Rapid navigation started concurrent turns');
    }
    await until(() => !leaf() && active() === expected, `Turn ${turn + 1} did not finish`);
  }
  check(contexts === 20, `Expected 20 WebGL contexts, got ${contexts}`);
  await until(() => released === contexts, 'Turn contexts were not released');
  check(getWebGlStats().registered === 0, 'Turn scenes remain registered');

  // Cancellation must retain a visible spread and must never commit later.
  next.click();
  check(leaf(), 'Cancellation fixture did not start');
  window.dispatchEvent(new Event('resize'));
  await until(() => !leaf(), 'Repagination did not cancel the turn');
  await delay(1100);
  check(active() === 0, 'Cancelled turn changed the page later');
  check(getWebGlStats().registered === 0, 'Cancellation leaked a scene');

  // Exercise cancellation before repagination can hide a missing active class.
  let committed = false;
  let finished = 0;
  const turn = startReaderPageTurn(content.querySelector('.reader-pages'), 1, 0, {
    reducedMotion: false, onCommit() { committed = true; }, onFinish() { finished++; },
  });
  turn.cancel(); turn.cancel();
  check(active() === 0 && !leaf() && !committed && finished === 1, 'Cancel must restore the departing spread exactly once');
  await until(() => released === contexts, 'Cancelled contexts were not released');

  window.__readerChecks = { contexts: () => contexts, active, spreads, leaf, getWebGlStats };
  HTMLCanvasElement.prototype.getContext = nativeGetContext;
  return { status: 'passed', turns: 20, contextsCreated: contexts, contextsReleased: released, spreads: spreads().length };
}

export async function runReducedMotionChecks() {
  const { active, spreads, leaf, getWebGlStats } = window.__readerChecks;
  check(matchMedia('(prefers-reduced-motion: reduce)').matches, 'Reduced motion emulation missing');
  const previous = document.querySelector('[data-reader-previous]');
  const next = document.querySelector('[data-reader-next]');
  const pages = document.querySelector('.reader-pages');
  pages.scrollIntoView();
  let creations = 0;
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(...args) { creations++; return nativeGetContext.apply(this, args); };
  try {
    next.click();
    check(active() === 1 && !leaf(), 'Reduced motion navigation is not immediate');
    pages.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    check(active() === 0, 'Keyboard navigation did not work');
    pages.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, bubbles: true, cancelable: true }));
    await until(() => active() === 1, 'Wheel navigation did not work');
    for (let index = 0; index < spreads().length + 2; index++) next.click();
    check(active() === spreads().length - 1 && next.disabled, 'Last spread is not bounded');
    for (let index = 0; index < spreads().length + 2; index++) previous.click();
    check(active() === 0 && previous.disabled, 'Previous crossed the first spread');
    for (const selector of ['pre', 'table', '.mermaid-diagram']) {
      const node = document.createElement(selector.startsWith('.') ? 'div' : selector);
      if (selector.startsWith('.')) node.className = selector.slice(1);
      document.querySelector('.reader-spread.is-active .reader-page-content').append(node);
      node.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      node.dispatchEvent(new WheelEvent('wheel', { deltaY: 200, bubbles: true, cancelable: true }));
      await delay(180);
      check(active() === 0, `Interaction in ${selector} turned the page`);
      node.remove();
    }
    document.querySelector('[data-reader-expand]').click();
    check(document.querySelector('.article-page').classList.contains('is-reader-expanded'), 'Reader did not expand');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    check(!document.querySelector('.article-page').classList.contains('is-reader-expanded'), 'Escape did not close reduced motion reader immediately');
    check(creations === 0 && getWebGlStats().registered === 0, 'Reduced motion created WebGL work');
    const { updateFullscreenControl } = await import('/theme/assets/js/reader-fullscreen.js');
    updateFullscreenControl(undefined);
    check(!document.documentElement.classList.contains('is-reader-fullscreen'), 'Missing article created a fullscreen state');
  } finally { HTMLCanvasElement.prototype.getContext = nativeGetContext; }
  return { status: 'passed', reducedMotion: true, boundaries: true, richContentInteraction: true, escape: true };
}

export async function runFallbackChecks() {
  const { active, leaf, getWebGlStats } = window.__readerChecks;
  const next = document.querySelector('[data-reader-next]');
  const previous = document.querySelector('[data-reader-previous]');
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  // Disabling shaders must skip context creation even when WebGL is available.
  document.documentElement.dataset.shadersActive = 'false';
  let attempts = 0;
  HTMLCanvasElement.prototype.getContext = function(...args) { attempts++; return nativeGetContext.apply(this, args); };
  try {
    next.click();
    check(leaf() && !leaf().querySelector('canvas'), 'Disabled shaders did not use the CSS turn');
    await until(() => !leaf() && active() === 1, 'Disabled shaders blocked navigation');
    previous.click();
    await until(() => !leaf() && active() === 0, 'Disabled shaders blocked reverse navigation');
    check(attempts === 0 && getWebGlStats().registered === 0, 'Disabled shaders allocated GPU work');
  } finally {
    HTMLCanvasElement.prototype.getContext = nativeGetContext;
    delete document.documentElement.dataset.shadersActive;
  }
  // An unavailable WebGL implementation is a separate failure from the toggle.
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    return type === 'webgl' ? null : nativeGetContext.call(this, type, ...args);
  };
  try {
    next.click();
    check(leaf() && !leaf().querySelector('canvas'), 'Unavailable WebGL did not use the CSS turn');
    await until(() => !leaf() && active() === 1, 'Unavailable WebGL blocked navigation');
    previous.click();
    await until(() => !leaf() && active() === 0, 'Unavailable WebGL blocked reverse navigation');
    check(getWebGlStats().registered === 0, 'CSS fallback registered a GPU scene');
  } finally { HTMLCanvasElement.prototype.getContext = nativeGetContext; }
  next.click();
  check(leaf()?.querySelector('canvas'), 'No live shader for mid-turn toggle check');
  document.documentElement.dataset.shadersActive = 'false';
  window.dispatchEvent(new CustomEvent('mybrain:shaders-change', { detail: { active: false } }));
  check(!leaf()?.querySelector('canvas') && getWebGlStats().registered === 0, 'Disabling shaders did not release the active curl');
  await until(() => !leaf() && active() === 1, 'Mid-turn shader toggle blocked CSS navigation');
  delete document.documentElement.dataset.shadersActive;
  previous.click();
  await until(() => !leaf() && active() === 0, 'Could not navigate after re-enabling shaders');
  let context;
  HTMLCanvasElement.prototype.getContext = function(type, ...args) {
    const result = nativeGetContext.call(this, type, ...args);
    if (type === 'webgl') context = result;
    return result;
  };
  try {
    next.click();
    check(context, 'Missing WebGL context for loss test');
    context.getExtension('WEBGL_lose_context').loseContext();
    await until(() => !leaf() && active() === 1, 'Context loss blocked navigation');
    previous.click();
    await until(() => !leaf() && active() === 0, 'Could not navigate after context loss');
    check(getWebGlStats().registered === 0, 'Context loss leaked a scene');
  } finally { HTMLCanvasElement.prototype.getContext = nativeGetContext; }
  return { status: 'passed', shadersDisabled: true, cssFallback: true, contextLoss: true };
}

export async function runExternalLinkChecks() {
  const controls = document.createElement('div');
  controls.style.cssText = 'position:fixed;top:10px;left:10px;z-index:100';
  controls.innerHTML = `<a id="external-test" href="https://example.test/article" rel="author">Une destination externe</a>
    <a id="internal-test" href="/article/">Article interne</a>
    <a id="mail-test" href="mailto:test@example.test">Contact</a>
    <pre><code><a id="code-link-test" href="https://example.test/code">Code</a></code></pre>
    <div class="mermaid-diagram"><a id="diagram-link-test" href="https://example.test/schema">Schéma</a></div>`;
  document.body.append(controls);
  const external = controls.querySelector('#external-test');
  const before = getComputedStyle(external);
  const baseline = { color: before.color, transform: before.transform, filter: before.filter };
  let contexts = 0;
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(...args) { contexts++; return nativeGetContext.apply(this, args); };
  try {
    await import('/theme/assets/js/external-link-shader.js');
    check(external.classList.contains('external-link'), 'External destination was not decorated');
    check(external.relList.contains('author') && external.relList.contains('noopener') && external.relList.contains('noreferrer'),
      'Link decoration lost existing rel tokens');
    for (const id of ['internal-test', 'mail-test', 'code-link-test', 'diagram-link-test']) {
      check(!controls.querySelector('#' + id).classList.contains('external-link'), `Unexpected decoration: ${id}`);
    }
    external.dispatchEvent(new PointerEvent('pointerenter'));
    external.focus({ preventScroll: true });
    await delay(250);
    const focused = getComputedStyle(external);
    check(focused.outlineStyle === 'solid' && parseFloat(focused.outlineWidth) >= 2, 'External link has no keyboard focus contour');
    check(focused.color === baseline.color && focused.transform === baseline.transform && focused.filter === baseline.filter,
      'Link effect altered the text instead of its contour');
    check(external.getAnimations({ subtree: true }).length === 0, 'External link runs an animation');
    for (const active of ['false', 'true']) {
      document.documentElement.dataset.shadersActive = active;
      window.dispatchEvent(new CustomEvent('mybrain:shaders-change', { detail: { active: active === 'true' } }));
      external.dispatchEvent(new PointerEvent('pointerenter'));
      external.dispatchEvent(new Event('focus'));
    }
    check(contexts === 0 && !controls.querySelector('canvas'), 'External links allocated GPU work');
    check(external.textContent === 'Une destination externe', 'Link text changed');
  } finally {
    HTMLCanvasElement.prototype.getContext = nativeGetContext;
    delete document.documentElement.dataset.shadersActive;
    controls.remove();
  }
  return { status: 'passed', externalLinks: true, staticContour: true, contextsCreated: contexts };
}

export async function runUnavailableShaderChecks(mode) {
  const content = document.querySelector('.article-content');
  for (let index = 0; index < 5; index++) {
    const p = document.createElement('p');
    p.textContent = 'Le lecteur reste utilisable même sans sa matière WebGL. '.repeat(12);
    content.append(p);
  }
  let contexts = 0;
  const nativeGetContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function(...args) { contexts++; return nativeGetContext.apply(this, args); };
  try {
    await Promise.race([
      import('/theme/assets/js/reader-experience.js'),
      delay(1500).then(() => { throw new Error('Reader initialization waits for shader sources'); }),
    ]);
    await until(() => content.querySelectorAll('.reader-spread').length > 1, 'Unavailable shader prevented pagination');
    const pages = content.querySelector('.reader-pages');
    const initial = pages.querySelector('.reader-spread.is-active');
    document.querySelector('[data-reader-next]').click();
    check(content.querySelector('.reader-turn-leaf'), 'Missing shader prevented the CSS transition');
    check(!content.querySelector('canvas'), 'Missing shader created a canvas');
    await until(() => !content.querySelector('.reader-turn-leaf'), 'CSS turn did not finish without shaders');
    check(pages.querySelector('.reader-spread.is-active') !== initial, 'Missing shader prevented navigation');
    check(contexts === 0, 'Missing shader allocated a context');
  } finally { HTMLCanvasElement.prototype.getContext = nativeGetContext; }
  return { status: 'passed', shader: mode, readerAvailable: true, contextsCreated: contexts };
}

export async function runReaderCloseChecks() {
  const article = document.querySelector('.article-page');
  const close = article.querySelector('[data-reader-close]');
  const expand = article.querySelector('[data-reader-expand]');
  const originalNavigate = window.siteNavigate;
  const visits = [];
  window.siteNavigate = href => visits.push(href);
  let claimed = 0;
  const claim = event => { event.preventDefault(); claimed++; };
  try {
    expand.click();
    const styles = getComputedStyle(close);
    check(styles.position === 'fixed' && styles.display !== 'none', 'Reader close is not fixed and visible');
    check(getComputedStyle(close.lastElementChild).display !== 'none', 'Reader close label is hidden');
    check(close.textContent.includes('Fermer le livre'), 'Reader close has no explicit label');
    check(close.getBoundingClientRect().bottom <= article.querySelector('.reader-pages').getBoundingClientRect().top,
      'Reader close covers the book instead of its reserved control area');
    close.click();
    check(visits.length === 1 && visits[0] === location.origin + '/mybrain.exe/r/', 'Reader did not return to its journal without the optional paper module');

    window.addEventListener('mybrain:discard-reader', claim);
    close.click();
    check(claimed === 1 && visits.length === 1, 'Claimed paper animation triggered a second navigation');
    window.removeEventListener('mybrain:discard-reader', claim);

    // Observe the state after the reader handler, then suppress native navigation.
    let respectedModifier = false;
    const preventNative = event => {
      respectedModifier = !event.defaultPrevented;
      event.preventDefault();
    };
    document.addEventListener('click', preventNative, { once: true });
    close.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0, metaKey: true }));
    check(respectedModifier && visits.length === 1, 'Reader intercepted the modified native link');

    const fullDescriptor = Object.getOwnPropertyDescriptor(document, 'fullscreenElement');
    const exitDescriptor = Object.getOwnPropertyDescriptor(document, 'exitFullscreen');
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, value: article });
    Object.defineProperty(document, 'exitFullscreen', { configurable: true, value: () => Promise.reject(new Error('Fullscreen exit denied')) });
    try {
      close.click();
      await until(() => visits.length === 2, 'Rejected fullscreen exit blocked the journal link');
    } finally {
      if (fullDescriptor) Object.defineProperty(document, 'fullscreenElement', fullDescriptor);
      else delete document.fullscreenElement;
      if (exitDescriptor) Object.defineProperty(document, 'exitFullscreen', exitDescriptor);
      else delete document.exitFullscreen;
    }
    expand.click();
  } finally {
    window.removeEventListener('mybrain:discard-reader', claim);
    if (originalNavigate) window.siteNavigate = originalNavigate;
    else delete window.siteNavigate;
  }
  return { status: 'passed', closeReader: true, journalFallback: true, nativeModifiedLink: true, rejectedFullscreenExit: true };
}
