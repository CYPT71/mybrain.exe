import { animationTiming } from "@/shared/animation-timing.js";
import { createGlbPageContent } from '@/editorial/glb-page-content.js';
import { createAnimatedProp, prepareAnimatedProp } from '@/scene/animated-prop-webgl.js';
import { rememberBookCover, createCoverTexture } from '@/books/book-appearance.js';
export const prepareBookJourney = () => prepareAnimatedProp('book');

// Owns only the travelling volume. Navigation and pagination keep their own
// lifecycles; cancellation never leaves an invisible source or an overlay behind.
export function createBookJourney(card, { navigate, reducedMotion }) {
  const origin = card.getBoundingClientRect();
  const title = card.querySelector('.book-spine-title')?.textContent || '';
  const author = card.querySelector('.book-spine-author')?.textContent || '';
  const year = card.querySelector('.book-spine-date')?.textContent || '';
  const overlay = document.createElement('div');
  overlay.className = 'book-journey';
  overlay.setAttribute('aria-hidden', 'true');
  overlay.dataset.stage = 'pull';
  const camera = document.createElement('div'); camera.className = 'book-journey-camera';
  const book = document.createElement('div'); book.className = 'book-journey-volume';
  const color = getComputedStyle(card).getPropertyValue('--book-cover').trim() || '#78412e';
  const colorRgb = color.match(/[0-9a-f]{2}/gi)?.map(x => parseInt(x, 16)) ?? [36, 23, 14];
  const [cr, cg, cb] = colorRgb.map(c => Math.floor(c * 0.28));
  const bookTint = alpha => `rgba(${cr},${cg},${cb},${alpha})`;
  book.style.setProperty('--journey-cover', color);
  rememberBookCover(card.querySelector('a').href, color);
  const face = name => { const element = document.createElement('div'); element.className = `book-journey-${name}`; book.append(element); return element; };
  const back = face('back'); face('block'); face('edge');
  const backHeading = document.createElement('strong'); backHeading.textContent = title;
  const backByline = document.createElement('span'); backByline.textContent = author;
  if (year) { const backYear = document.createElement('time'); backYear.textContent = year; back.append(backHeading, backByline, backYear); }
  else back.append(backHeading, backByline);
  const leftPage = face('left-page'), rightPage = face('right-page');
  const cover = face('cover');
  const heading = document.createElement('strong'); heading.textContent = title;
  const byline = document.createElement('span'); byline.textContent = author;
  cover.append(heading, byline);
  camera.append(book); overlay.append(camera); document.body.append(overlay);
  const animations = new Set();
  let cancelled = false, navigating = false, navigationStarted = false, prop;
  let animationFrame, finishTween, destinationPages;
  card.setAttribute('aria-busy', 'true');
  function clean() {
    if (cancelled) return;
    cancelled = true;
    animations.forEach(animation => animation.cancel()); animations.clear();
    cancelAnimationFrame(animationFrame); finishTween?.(); prop?.destroy(); destinationPages?.style.removeProperty('visibility'); overlay.remove(); card.style.removeProperty('visibility'); card.removeAttribute('aria-busy');
    document.removeEventListener('site:before-navigation', onNavigation);
    addEventListenerCleanup();
  }
  function onNavigation() { if (!navigating) clean(); }
  function onResize() { clean(); if (!navigationStarted) { navigationStarted = true; navigate(); } }
  function onMotion() { if (reducedMotion.matches) onResize(); }
  function addEventListenerCleanup() {
    removeEventListener('pagehide', clean); removeEventListener('resize', onResize); reducedMotion.removeEventListener('change', onMotion);
  }
  document.addEventListener('site:before-navigation', onNavigation);
  addEventListener('pagehide', clean); addEventListener('resize', onResize); reducedMotion.addEventListener('change', onMotion);
  async function animate(element, frames, duration, easing = 'cubic-bezier(.22,.7,.2,1)') {
    if (cancelled) return;
    const animation = element.animate(frames, { duration, easing, fill: 'forwards' });
    animations.add(animation);
    try { await animation.finished; } catch { /* Cancellation owns cleanup. */ }
  }
  const width = Math.min(280, innerWidth * .42), height = Math.min(390, innerHeight * .65);
  function tween(duration, render) {
    return new Promise(resolve => {
      finishTween = resolve;
      const started = performance.now();
      function tick(now) {
        if (cancelled) { resolve(); return; }
        const progress = Math.min(1, (now-started)/duration);
        render(progress);
        if (progress === 1) {finishTween=undefined;resolve();}
        else animationFrame=requestAnimationFrame(tick);
      }
      animationFrame=requestAnimationFrame(tick);
    });
  }
  const interpolate = (a,b,t) => Object.fromEntries(['left','top','width','height'].map(key=>[key,a[key]+(b[key]-a[key])*t]));
  const ease = t => t*t*(3-2*t);
  async function run() {
    prop = createAnimatedProp(overlay, {color, cover:createCoverTexture(title,author,color)});
    const available = await prop.ready;
    if (cancelled) return;
    if (!available) {
      navigating=true;navigationStarted=true;
      const navigation=navigate();navigating=false;await navigation;clean();return;
    }
    const bounds=prop.bounds;
    const source={width:origin.width/(bounds[0][1]-bounds[0][0]),height:origin.height/(bounds[1][1]-bounds[1][0])};
    source.left=origin.left-bounds[0][0]*source.width;source.top=origin.top+(bounds[1][1]-.5)*source.height;
    const carried={left:(innerWidth-width)/2,top:(innerHeight-height)/2,width,height};
    prop.render(0,source);card.style.visibility='hidden';
    await tween(animationTiming.pull,progress=>prop.render(progress*.25,source));
    if (cancelled) return;
    overlay.dataset.stage='carry';
    await tween(animationTiming.carry,progress=>{
      const eased=ease(progress);
      overlay.style.backgroundColor=bookTint(eased);
      camera.style.transform=`rotateX(${eased*1.4}deg) rotateY(${eased*-0.7}deg)`;
      prop.render(.25+progress*.25,interpolate(source,carried,eased));
    });
    if (cancelled) return;
    camera.style.transform = '';
    overlay.dataset.stage = 'load';
    navigating = true; navigationStarted = true;
    const navigation = navigate();
    // site:before-navigation is synchronous; any subsequent navigation cancels us.
    navigating = false;
    const navigated = await navigation;
    if (navigated === false) { clean(); return; }
    if (cancelled) return;
    const deadline = performance.now() + 2500;
    let pages;
    do {
      await new Promise(resolve => requestAnimationFrame(resolve));
      if (cancelled) return;
      pages = document.querySelector('.reader-pages');
    } while (!pages && performance.now() < deadline);
    if (!pages) { await animate(overlay, [{ opacity: 1 }, { opacity: 0 }], animationTiming.fade); clean(); return; }
    await new Promise(resolve => requestAnimationFrame(resolve));
    if (cancelled) return;
    const pageNodes = [...pages.querySelectorAll('.reader-page')].filter(page => page.getBoundingClientRect().width > 0);
    // Text is sampled from the destination itself, after its real pagination.
    // These canvases travel with each leaf, never as a floating screen overlay.
    for (const [index, destination] of [[0, leftPage], [Math.min(1, pageNodes.length - 1), rightPage]]) {
      if (pageNodes[index]) destination.append(createGlbPageContent(pageNodes[index], {ratio:Math.min(2, devicePixelRatio || 1)}));
    }
    const area = pages.getBoundingClientRect();
    const single = pages.dataset.layout === 'single' || pageNodes.length < 2;
    book.classList.toggle('is-single', single);
    const targetWidth = single ? area.width : area.width / 2;
    const targetX = single ? area.left : area.left + area.width / 2;
    const coverCanvas=createCoverTexture(title,author,color);
    prop.setTextures({cover:coverCanvas});
    await prop.setPageContent({left:leftPage.querySelector('canvas'),right:rightPage.querySelector('canvas')});
    if(cancelled)return;
    const pageBounds=(single ? pageNodes[0] : pageNodes[1])?.getBoundingClientRect();
    const destination=pageBounds ? {left:pageBounds.left,top:pageBounds.top,width:pageBounds.width,height:pageBounds.height} : {left:targetX,top:area.top,width:targetWidth,height:area.height};
    destinationPages=pages;pages.style.visibility='hidden';
    overlay.dataset.stage='place';
    await tween(animationTiming.place,progress=>{
      const eased=ease(progress);
      camera.style.transform=`rotateX(${(1-eased)*1.4}deg) rotateY(${(1-eased)*-0.7}deg)`;
      prop.render(.5+progress*.25,interpolate(carried,destination,eased));
    });
    if(cancelled)return;
    overlay.dataset.stage='open';
    await tween(animationTiming.open,progress=>{
      const eased=ease(progress);
      overlay.style.backgroundColor=bookTint(1-eased);
      camera.style.transform=`rotateX(${(1-eased)*0.5}deg) rotateY(0deg)`;
      prop.render(.75+progress*.25,destination);
    });
    if(cancelled)return;
    overlay.dataset.stage = 'land';
    // Hand the fully printed resting pose back to the DOM in the same frame.
    clean();
  }
  return { run: () => run().catch(error => { clean(); throw error; }), cancel: clean };
}
