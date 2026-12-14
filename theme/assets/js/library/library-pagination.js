(() => {
  const storageKey = 'mybrain:library-navigation';
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(storageKey)); } catch { /* Storage is optional. */ }
  const states = new Map();
  for (const entry of Array.isArray(saved?.states) ? saved.states : []) {
    if (!Array.isArray(entry) || typeof entry[0] !== 'string') continue;
    const state = entry[1];
    if (!state || !Number.isSafeInteger(state.page) || state.page < 0 || typeof state.query !== 'string') continue;
    states.set(entry[0], { page: state.page, query: state.query, focus: typeof state.focus === 'string' ? state.focus : null, color: typeof state.color === 'string' ? state.color : '', sort: state.sort === 'color' ? 'color' : 'date' });
  }
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  let teardown;
  let lastLibrary;
  try { if (saved?.lastLibrary && new URL(saved.lastLibrary).origin === location.origin) lastLibrary = saved.lastLibrary; } catch { /* Ignore stale state. */ }
  function save() {
    try { sessionStorage.setItem(storageKey, JSON.stringify({ states: [...states], lastLibrary })); } catch { /* In-memory state remains usable. */ }
  }
  function initialize() {
    teardown?.();
    const shelf = document.querySelector('.bookcase');
    if (!shelf) {
      if (lastLibrary) {
        document.querySelectorAll('.reader-return, [data-reader-close]').forEach(link => { link.href = lastLibrary; });
        const article = document.querySelector('.article-page');
        if (article) { const destination = new URL(lastLibrary); article.dataset.journalRoot = destination.pathname + destination.search; }
      }
      return;
    }
    lastLibrary = location.href;
    const key = location.pathname;
    const state = states.get(key) || { page: 0, query: '', focus: null };
    states.set(key, state);
    let stage = shelf.closest('.library-stage');
    if (!stage) {
      stage = document.createElement('div'); stage.className = 'library-stage';
      shelf.before(stage); stage.append(shelf);
    }
    const items = [...shelf.querySelectorAll('.book-spine')];
    const searchText = new Map(items.map(item => [item, item.textContent.toLocaleLowerCase('fr')]));
    const compareColors = new Intl.Collator('fr').compare;
    const byColor = [...items].sort((a,b) => compareColors(a.dataset.colorLabel || 'Non classé', b.dataset.colorLabel || 'Non classé'));
    const input = document.querySelector('[data-library-search]');
    input.value = state.query;
    const colorControl = document.querySelector('[data-library-color]');
    const sortControl = document.querySelector('[data-library-sort]');
    const palette = new Map(items.filter(item => item.dataset.bookColor).map(item => [item.dataset.bookColor, item.dataset.colorLabel]));
    if (colorControl) {
      colorControl.options.length = 1;
      for (const [value, label] of [...palette].sort((a, b) => a[1].localeCompare(b[1], 'fr'))) {
        const option = new Option(label, value); colorControl.add(option);
      }
      if (!palette.has(state.color)) state.color = '';
      colorControl.value = state.color || '';
      colorControl.onchange = () => { state.color = colorControl.value; state.page = 0; update(true); save(); };
    }
    if (sortControl) {
      sortControl.value = state.sort || 'date';
      sortControl.onchange = () => { state.sort = sortControl.value; state.page = 0; update(true); save(); };
    }
    const controls = document.createElement('nav');
    controls.className = 'library-pagination';
    controls.setAttribute('aria-label', 'Pages de la bibliothèque');
    const previous = document.createElement('button');
    previous.textContent = '← Précédente';
    previous.type = 'button';
    const output = document.createElement('output');
    output.setAttribute('aria-live', 'polite');
    const next = document.createElement('button');
    next.textContent = 'Suivante →';
    next.type = 'button';
    controls.append(previous, output, next);
    stage.after(controls);
    shelf.dataset.paginated = '';
    let capacity = 1;
    let displayed = [];
    function draw(preserveAnchor) {
      const anchor = preserveAnchor ? items.find(item => item.contains(document.activeElement)) || displayed[0] : null;
      const query = state.query.trim().toLocaleLowerCase('fr');
      const ordered = state.sort === 'color' ? byColor : items;
      const filtered = ordered.filter(item => searchText.get(item).includes(query) && (!state.color || item.dataset.bookColor === state.color));
      // Searching only changes visibility. Reorder volumes when classification
      // changes, rather than detaching the whole catalogue on every keystroke.
      if (ordered.some((item, index) => shelf.children[index] !== item)) {
        const focused = document.activeElement;
        shelf.append(...ordered);
        if (shelf.contains(focused)) focused.focus({ preventScroll: true });
      }
      shelf.style.setProperty('--cabinet-scale', 1);
      shelf.style.setProperty('--camera-x', '0deg');
      shelf.style.setProperty('--camera-y', '0deg');
      shelf.style.setProperty('--library-book-width', 108);
      shelf.style.setProperty('--library-author-size', '13px');
      const style = getComputedStyle(shelf);
      const available = shelf.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      const gap = parseFloat(style.columnGap) || 0;
      const bookWidth = parseFloat(style.getPropertyValue('--library-book-width')) || 80;
      capacity = Math.max(1, Math.floor((available + gap) / (bookWidth + gap)));
      const anchorIndex = anchor ? filtered.indexOf(anchor) : -1;
      if (anchorIndex >= 0) state.page = Math.floor(anchorIndex / capacity);
      const pages = Math.max(1, Math.ceil(filtered.length / capacity));
      state.page = Math.max(0, Math.min(state.page, pages - 1));
      displayed = filtered.slice(state.page * capacity, (state.page + 1) * capacity);
      const visible = new Set(displayed);
      items.forEach(item => { const hidden = !visible.has(item); if (item.hidden !== hidden) item.hidden = hidden; });
      previous.disabled = state.page === 0;
      next.disabled = state.page >= pages - 1;
      output.textContent = `${state.page + 1} / ${pages} · ${filtered.length} livre${filtered.length === 1 ? '' : 's'}`;

    }
    // One animation per volume, cancelled before another page or filter is applied.
    let animations = [];
    function update(animate = false, preserveAnchor = false) {
      animations.forEach(entry => entry.cancel());
      animations = [];
      draw(preserveAnchor);
      save();
      if (animate && !motion.matches) animations = items.filter(item => !item.hidden).map(item => item.animate(
        [{ opacity: .5 }, { opacity: 1 }], { duration: 100, easing: 'ease-out' }));
    }
    previous.onclick = () => { state.page--; update(true); if (previous.disabled) next.focus({ preventScroll: true }); };
    next.onclick = () => { state.page++; update(true); if (next.disabled) previous.focus({ preventScroll: true }); };
    input.oninput = () => { state.query = input.value; state.page = 0; update(true); };
    input.onkeydown = event => { if (event.key === 'Escape') { input.value = ''; input.oninput(); } };
    const stopMotion = () => { if (motion.matches) animations.forEach(entry => entry.cancel()); };
    motion.addEventListener('change', stopMotion);
    const observer = new ResizeObserver(() => update(false, true));
    observer.observe(stage);
    update();
    if (state.focus) items.find(item => item.querySelector('a').href === state.focus && !item.hidden)?.querySelector('a').focus({ preventScroll: true });
    teardown = () => {
      const selected = document.activeElement?.closest('.book-spine')?.querySelector('a');
      if (selected) state.focus = selected.href;
      observer.disconnect();
      motion.removeEventListener('change', stopMotion);
      animations.forEach(entry => entry.cancel());
      controls.remove();
      teardown = undefined;
    };
  }
  document.addEventListener('site:before-navigation', () => {
    const link = document.activeElement?.closest('.book-spine')?.querySelector('a');
    const state = states.get(location.pathname);
    if (link && state) state.focus = link.href;
    save();
  });
  // Safari does not necessarily focus a link activated with the pointer.
  document.addEventListener('click', event => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('.book-spine a[href]');
    const state = states.get(location.pathname);
    if (!link || !state || link.target || link.hasAttribute('download')) return;
    link.focus({ preventScroll: true });
    state.focus = link.href;
    save();
  }, { capture: true });
  document.addEventListener('site:navigation', initialize);
  addEventListener('pageshow', event => { if (event.persisted) initialize(); });
  addEventListener('pagehide', save);
  initialize();
})();
