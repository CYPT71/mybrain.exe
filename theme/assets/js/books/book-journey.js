import { animationTiming, smoothstep } from "@/shared/animation-timing.js";
import { createGlbPageContent } from "@/editorial/glb-page-content.js";
import { createAnimatedProp, prepareAnimatedProp } from "@/scene/animated-prop-webgl.js";
import { rememberBookCover, createCoverTexture, readBookColor } from "@/books/book-appearance.js";
import { hexToRgb } from "@/books/book-identity.js";
import { applyCamera, cameraAt, clearCamera } from "@/scene/camera-shots.js";
export const prepareBookJourney = () => prepareAnimatedProp("book");

// Owns only the travelling volume. Navigation and pagination keep their own
// lifecycles; cancellation never leaves an invisible source or an overlay behind.
// camera: a shot of scene/camera-shots.js — "library" orbits the volume, "note" swings wider out of the notebook.
// beforeReveal: runs once the reader exists, before its pages are photographed (to open elsewhere than page one).
export function createBookJourney(card, { navigate, reducedMotion, camera = "library", beforeReveal }) {
  const origin = card.getBoundingClientRect();
  const title = card.querySelector(".book-spine-title")?.textContent || card.dataset.bookTitle || "";
  const author = card.querySelector(".book-spine-author")?.textContent || card.dataset.bookAuthor || "";
  const shot = camera === "note" ? "note" : "library";
  const film = (stage, progress) => applyCamera(overlay, cameraAt(shot, stage, progress));
  const overlay = document.createElement("div");
  overlay.className = "book-journey";
  overlay.setAttribute("aria-hidden", "true");
  overlay.dataset.stage = "pull";
  const color = readBookColor(card);
  const [cr, cg, cb] = hexToRgb(color).map((c) => Math.floor(c * 255 * 0.28));
  const bookTint = (alpha) => `rgba(${cr},${cg},${cb},${alpha})`;
  rememberBookCover(card.querySelector("a").href, color);
  document.body.append(overlay);
  const animations = new Set();
  let cancelled = false;
  let navigating = false;
  let navigationStarted = false;
  let prop;
  let animationFrame;
  let finishTween;
  let destinationPages;
  card.setAttribute("aria-busy", "true");
  function clean() {
    if (cancelled) return;
    cancelled = true;
    animations.forEach((animation) => animation.cancel());
    animations.clear();
    cancelAnimationFrame(animationFrame);
    finishTween?.();
    prop?.destroy();
    destinationPages?.style.removeProperty("visibility");
    overlay.remove();
    card.style.removeProperty("visibility");
    card.removeAttribute("aria-busy");
    document.removeEventListener("site:before-navigation", onNavigation);
    addEventListenerCleanup();
  }
  function onNavigation() { if (!navigating) clean(); }
  function onResize() { clean(); if (!navigationStarted) { navigationStarted = true; navigate(); } }
  function onMotion() { if (reducedMotion.matches) onResize(); }
  function addEventListenerCleanup() {
    window.removeEventListener("pagehide", clean);
    window.removeEventListener("resize", onResize);
    reducedMotion.removeEventListener("change", onMotion);
  }
  document.addEventListener("site:before-navigation", onNavigation);
  window.addEventListener("pagehide", clean);
  window.addEventListener("resize", onResize);
  reducedMotion.addEventListener("change", onMotion);
  async function animate(element, frames, duration, easing = "cubic-bezier(.22,.7,.2,1)") {
    if (cancelled) return;
    const animation = element.animate(frames, { duration, easing, fill: "forwards" });
    animations.add(animation);
    try { await animation.finished; } catch { /* Cancellation owns cleanup. */ }
  }
  const width = Math.min(280, innerWidth * .42);
  const height = Math.min(390, innerHeight * .65);
  function tween(duration, render) {
    return new Promise((resolve) => {
      finishTween = resolve;
      const started = performance.now();
      function tick(now) {
        if (cancelled) { resolve(); return; }
        const progress = Math.min(1, (now - started) / duration);
        render(progress);
        if (progress === 1) { finishTween = undefined; resolve(); }
        else animationFrame = requestAnimationFrame(tick);
      }
      animationFrame = requestAnimationFrame(tick);
    });
  }
  const interpolate = (a, b, t) => Object.fromEntries(["left", "top", "width", "height"].map((key) => [key, a[key] + (b[key] - a[key]) * t]));
  async function run() {
    prop = createAnimatedProp(overlay, { color, cover: createCoverTexture(title, author, color) });
    const available = await prop.ready;
    if (cancelled) return;
    if (!available) {
      navigating = true;
      navigationStarted = true;
      const navigation = navigate();
      navigating = false;
      await navigation;
      clean();
      return;
    }
    const bounds = prop.bounds;
    const source = { width: origin.width / (bounds[0][1] - bounds[0][0]), height: origin.height / (bounds[1][1] - bounds[1][0]) };
    source.left = origin.left - bounds[0][0] * source.width;
    source.top = origin.top + (bounds[1][1] - .5) * source.height;
    const carried = { left: (innerWidth - width) / 2, top: (innerHeight - height) / 2, width, height };
    prop.render(0, source);
    card.style.visibility = "hidden";
    await tween(animationTiming.pull, (progress) => {
      film("pull", progress);
      prop.render(progress * .25, source);
    });
    if (cancelled) return;
    overlay.dataset.stage = "carry";
    await tween(animationTiming.carry, (progress) => {
      const eased = smoothstep(progress);
      overlay.style.backgroundColor = bookTint(eased);
      film("carry", progress);
      prop.render(.25 + progress * .25, interpolate(source, carried, eased));
    });
    if (cancelled) return;
    // While the reader loads, the CSS "load" breathing takes over from the carry's end pose.
    clearCamera(overlay);
    overlay.dataset.stage = "load";
    navigating = true;
    navigationStarted = true;
    const navigation = navigate();
    // site:before-navigation is synchronous; any subsequent navigation cancels us.
    navigating = false;
    const navigated = await navigation;
    if (navigated === false) { clean(); return; }
    if (cancelled) return;
    const deadline = performance.now() + 2500;
    let pages;
    do {
      await new Promise((resolve) => requestAnimationFrame(resolve));
      if (cancelled) return;
      pages = document.querySelector(".reader-pages");
    } while (!pages && performance.now() < deadline);
    if (!pages) { await animate(overlay, [{ opacity: 1 }, { opacity: 0 }], animationTiming.fade); clean(); return; }
    if (beforeReveal) await beforeReveal();
    await new Promise((resolve) => requestAnimationFrame(resolve));
    if (cancelled) return;
    const ratio = Math.min(2, devicePixelRatio || 1);
    const pageNodes = [...pages.querySelectorAll(".reader-page")].filter((page) => page.getBoundingClientRect().width > 0);
    // Text is sampled from the destination itself, after its real pagination.
    const leftCanvas = pageNodes[0] ? createGlbPageContent(pageNodes[0], { ratio }) : null;
    const rightCanvas = pageNodes[Math.min(1, pageNodes.length - 1)] ? createGlbPageContent(pageNodes[Math.min(1, pageNodes.length - 1)], { ratio }) : null;
    const area = pages.getBoundingClientRect();
    const single = pages.dataset.layout === "single" || pageNodes.length < 2;
    const targetWidth = single ? area.width : area.width / 2;
    const targetX = single ? area.left : area.left + area.width / 2;
    prop.setTextures({ cover: createCoverTexture(title, author, color) });
    await prop.setPageContent({ left: leftCanvas, right: rightCanvas });
    if (cancelled) return;
    const pageBounds = (single ? pageNodes[0] : pageNodes[1])?.getBoundingClientRect();
    const destination = pageBounds
      ? { left: pageBounds.left, top: pageBounds.top, width: pageBounds.width, height: pageBounds.height }
      : { left: targetX, top: area.top, width: targetWidth, height: area.height };
    destinationPages = pages;
    pages.style.visibility = "hidden";
    overlay.dataset.stage = "place";
    await tween(animationTiming.place, (progress) => {
      const eased = smoothstep(progress);
      film("place", progress);
      prop.render(.5 + progress * .25, interpolate(carried, destination, eased));
    });
    if (cancelled) return;
    overlay.dataset.stage = "open";
    await tween(animationTiming.open, (progress) => {
      const eased = smoothstep(progress);
      overlay.style.backgroundColor = bookTint(1 - eased);
      film("open", progress);
      prop.render(.75 + progress * .25, destination);
    });
    if (cancelled) return;
    overlay.dataset.stage = "land";
    // Hand the fully printed resting pose back to the DOM in the same frame.
    clean();
  }
  return { run: () => run().catch((error) => { clean(); throw error; }), cancel: clean };
}
