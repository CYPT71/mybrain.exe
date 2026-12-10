const delay = ms => new Promise(resolve => setTimeout(resolve, ms));
function check(condition, message) { if (!condition) throw new Error(message); }
async function until(predicate, message) {
  for (let attempt = 0; attempt < 200; attempt++) {
    if (predicate()) return;
    await delay(20);
  }
  throw new Error(message);
}
function addDiagram(parent, source) {
  const figure = document.createElement('figure');
  figure.className = 'mermaid-diagram';
  figure.dataset.renderState = 'pending';
  const pre = document.createElement('pre');
  pre.className = 'mermaid';
  pre.textContent = source;
  figure.append(pre);
  parent.append(figure);
  return figure;
}
function checkNeutralSvg(svg, label) {
  check(svg && svg.getBoundingClientRect().width > 0 && svg.getBoundingClientRect().height > 0, `${label}: SVG has no visible dimensions`);
  for (const element of [svg, ...svg.querySelectorAll('*')]) {
    const style = getComputedStyle(element);
    check(style.filter === 'none' && style.mixBlendMode === 'normal', `${label}: ${element.localName}.${element.getAttribute("class")} filter=${style.filter} blend=${style.mixBlendMode}`);
  }
}
function checkClonedReferences(original, clone) {
  const allIds = [...document.querySelectorAll('[id]')].map(node => node.id);
  check(new Set(allIds).size === allIds.length, 'Opening Mermaid duplicated document IDs');
  for (const element of [clone, ...clone.querySelectorAll('*')]) {
    for (const attribute of element.attributes) {
      if (['aria-labelledby', 'aria-describedby'].includes(attribute.name)) {
        for (const id of attribute.value.split(/\s+/)) check(clone.querySelector('#' + CSS.escape(id)), 'Broken cloned accessibility reference');
      }
      for (const match of attribute.value.matchAll(/url\(["']?#([^)'"\s]+)/g)) {
        check(clone.querySelector('#' + CSS.escape(match[1])), 'Broken cloned SVG paint reference');
      }
    }
  }
  const originalNode = original.querySelector('.node rect');
  const clonedNode = clone.querySelector('.node rect');
  check(originalNode && clonedNode && getComputedStyle(originalNode).fill === getComputedStyle(clonedNode).fill,
    'Cloned Mermaid scoped styles changed node colors');
}
async function openDiagram(figure) {
  figure.focus({ preventScroll: true });
  figure.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  const dialog = document.querySelector('.mermaid-lightbox');
  check(dialog?.open, 'Keyboard activation did not open Mermaid');
  await delay(200);
  const svg = dialog.querySelector('svg');
  checkNeutralSvg(svg, 'Modal');
  check(getComputedStyle(dialog).filter === 'none', 'Dialog filters the diagram');
  checkClonedReferences(figure.querySelector('svg'), svg);
  check(getComputedStyle(document.body).overflow === 'hidden', 'Mermaid did not lock background scrolling');
  const before = parseInt(dialog.querySelector('output').value, 10);
  dialog.querySelector('[data-mermaid-zoom-in]').click();
  check(parseInt(dialog.querySelector('output').value, 10) > before, 'Mermaid zoom control did not work');
  return dialog;
}
async function closeByBackdrop(dialog, figure) {
  dialog.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  await until(() => !dialog.open, 'Backdrop click did not close Mermaid');
  check(document.activeElement === figure, 'Mermaid did not restore focus to the diagram');
  check(!document.body.classList.contains('is-mermaid-open'), 'Mermaid left its scroll lock');
  check(!dialog.querySelector('svg'), 'Closed Mermaid retained the cloned SVG');
}

export async function runMermaidChecks() {
  const article = document.querySelector('.article-page');
  const content = article.querySelector('.article-content');
  const normal = document.createElement('section');
  normal.className = 'prose';
  normal.style.cssText = 'max-width:900px;margin:20px auto';
  document.querySelector('main').prepend(normal);
  const normalFigure = addDiagram(normal, 'flowchart LR\n A[Article] --> B[Lecture]');
  // Exercise raw Markdown fences as well as the component figure markup.
  const pre = document.createElement('pre');
  const code = document.createElement('code');
  code.className = 'language-mermaid';
  code.textContent = 'flowchart LR\n C[Livre] --> D[Schéma]';
  pre.append(code);
  content.append(pre);
  for (let index = 0; index < 3; index++) {
    const p = document.createElement('p');
    p.textContent = 'Le schéma conserve sa netteté dans le livre. '.repeat(15);
    content.append(p);
  }
  const invalid = addDiagram(normal, 'not-a-diagram');
  const { renderMermaidDiagrams } = await import('/theme/assets/js/mermaid.js');
  await renderMermaidDiagrams();
  check(normalFigure.dataset.renderState === 'ready', 'Real Mermaid did not render the article diagram: ' + normalFigure.textContent);
  check(invalid.dataset.renderState === 'error', 'Invalid Mermaid did not expose a source fallback');
  check(invalid.querySelector('details pre').textContent === 'not-a-diagram', 'Invalid Mermaid lost its original source');
  check(!invalid.hasAttribute('aria-haspopup'), 'Invalid Mermaid advertises an unusable modal');
  checkNeutralSvg(normalFigure.querySelector('svg'), 'Article');

  await import('/theme/assets/js/mermaid-viewer.js');
  await import('/theme/assets/js/reader-experience.js');
  await delay(350);
  const readerFigure = content.querySelector('.mermaid-diagram');
  check(readerFigure?.dataset.renderState === 'ready', 'Markdown Mermaid was not preserved by pagination');
  checkNeutralSvg(readerFigure.querySelector('svg'), 'Reader');
  let dialog = await openDiagram(normalFigure);
  await closeByBackdrop(dialog, normalFigure);

  article.querySelector('[data-reader-expand]').click();
  await until(() => article.classList.contains('is-reader-expanded') && !article.classList.contains('is-reader-opening'), 'Reader did not expand');
  await delay(350);
  checkNeutralSvg(readerFigure.querySelector('svg'), 'Expanded reader');
  article.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
  check(article.classList.contains('is-reader-expanded') && !content.querySelector('.reader-turn-leaf'),
    'Clicking outside the pages changed the reader unexpectedly');
  dialog = await openDiagram(readerFigure);
  const pages = content.querySelector('.reader-pages');
  const initialSpread = pages.querySelector('.reader-spread.is-active');
  dialog.querySelector('svg').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }));
  check(!content.querySelector('.reader-turn-leaf') && pages.querySelector('.reader-spread.is-active') === initialSpread,
    'Keyboard interaction inside Mermaid turned the book');
  document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
  check(article.classList.contains('is-reader-expanded'), 'Escape closed the book behind the modal');
  dialog.dispatchEvent(new Event('cancel', { cancelable: true }));
  await until(() => !dialog.open, 'Native dialog cancellation did not close Mermaid');
  check(article.classList.contains('is-reader-expanded') && document.activeElement === readerFigure,
    'Closing Mermaid changed the expanded reader or lost focus');

  document.documentElement.dataset.shadersActive = 'false';
  checkNeutralSvg(readerFigure.querySelector('svg'), 'Shaders disabled');
  dialog = await openDiagram(readerFigure);
  dialog.querySelector('[data-mermaid-close]').click();
  readerFigure.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  await delay(300);
  check(dialog.open && !dialog.classList.contains('is-closing'), 'Old Mermaid close timer closed the reopened dialog');
  article.remove();
  document.dispatchEvent(new Event('site:navigation'));
  check(!dialog.open && !dialog.querySelector('svg') && !document.body.classList.contains('is-mermaid-open'),
    'Soft navigation did not dispose the modal immediately');
  delete document.documentElement.dataset.shadersActive;

  invalid.querySelector('details pre').textContent = 'flowchart LR\n E[Source corrigée] --> F[Schéma]';
  invalid.querySelector('button').click();
  await until(() => invalid.dataset.renderState === 'ready', 'Mermaid retry did not render corrected source');
  checkNeutralSvg(invalid.querySelector('svg'), 'Retry');
  return { status: 'passed', realMermaid: true, article: true, paginatedReader: true, modal: true,
    shadersDisabled: true, uniqueSvgIds: true, sourceFallbackAndRetry: true, focusAndBackdrop: true, navigationCleanup: true };
}

export async function runMermaidUnavailableChecks() {
  const article = document.querySelector('.article-page');
  const content = article.querySelector('.article-content');
  const source = 'flowchart LR\n A[Disponible] --> B[Sans CDN]';
  const figure = addDiagram(content, source);
  const { renderMermaidDiagrams } = await import('/theme/assets/js/mermaid.js');
  await renderMermaidDiagrams();
  await import('/theme/assets/js/reader-experience.js');
  check(figure.dataset.renderState === 'error' && figure.querySelector('details pre').textContent === source,
    'CDN failure lost the accessible diagram source');
  check(content.querySelector('.reader-pages'), 'CDN failure prevented pagination');
  check(!figure.hasAttribute('aria-haspopup'), 'Failed CDN leaves an unusable modal trigger');
  return { status: 'passed', mermaidCdnUnavailable: true, sourcePreserved: true, readerAvailable: true };
}

export function runMermaidReducedMotionChecks() {
  check(matchMedia('(prefers-reduced-motion: reduce)').matches, 'Reduced motion emulation missing for Mermaid');
  const figure = document.querySelector('.mermaid-diagram[data-render-state="ready"]');
  figure.focus({ preventScroll: true });
  figure.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true }));
  const dialog = document.querySelector('.mermaid-lightbox');
  check(dialog.open && getComputedStyle(dialog).animationName === 'none', 'Reduced motion Mermaid still animates its opening');
  dialog.querySelector('[data-mermaid-close]').click();
  check(!dialog.open && !document.body.classList.contains('is-mermaid-open') && document.activeElement === figure,
    'Reduced motion Mermaid did not close and restore focus immediately');
  return { status: 'passed', mermaidReducedMotion: true, immediateClose: true };
}
