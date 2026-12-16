import { animationTiming } from "@/shared/animation-timing.js";
import { createAnimatedProp, prepareAnimatedProp } from "@/scene/animated-prop-webgl.js";
import { createCoverTexture, readBookColor } from "@/books/book-appearance.js";
import { warmWhere } from "@/shared/when-idle.js";
import { applyCamera, cameraAt } from "@/scene/camera-shots.js";

warmWhere(".article-page", () => prepareAnimatedProp("book").catch(() => {}));

// The same authored cover hinge is played forwards for opening and backwards
// for closing. Only its placement is retargeted to the actual reader bounds.
export async function animateReaderBook(article, { opening = true, signal, duration = animationTiming.expand } = {}) {
  const pages = article.querySelector(".reader-pages");
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  if (!pages || signal?.aborted || motion.matches || document.hidden) return;

  const active = pages.querySelector(".reader-spread.is-active") || pages;
  const leaves = [...active.querySelectorAll(".reader-page")].filter(page => page.getBoundingClientRect().width > 0);
  if (!leaves.length) return;

  const color = readBookColor(article);
  const root = document.createElement("div");
  root.className = "reader-book-motion";
  root.setAttribute("aria-hidden", "true");
  (document.fullscreenElement || document.webkitFullscreenElement || document.body).append(root);

  const prop = createAnimatedProp(root, {
    color,
    cover: createCoverTexture(
      article.dataset.bookTitle || article.querySelector("h1")?.textContent || document.title,
      article.dataset.bookAuthor || "",
      color,
    ),
    pageContent: { left: leaves[0], right: leaves.at(-1) },
  });

  let frame;
  let cancelled = false;
  let resolveDone;
  const done = new Promise(resolve => { resolveDone = resolve; });

  function cleanup() {
    if (cancelled) return;
    cancelled = true;
    cancelAnimationFrame(frame);
    prop.destroy();
    root.remove();
    pages.style.removeProperty("visibility");
    signal?.removeEventListener("abort", cleanup);
    window.removeEventListener("resize", cleanup);
    motion.removeEventListener("change", cleanup);
    resolveDone();
  }

  signal?.addEventListener("abort", cleanup, { once: true });
  window.addEventListener("resize", cleanup);
  motion.addEventListener("change", cleanup);

  if (!await prop.ready || cancelled) { cleanup(); return; }

  const area = leaves.at(-1).getBoundingClientRect();
  const rect = { left: area.left, top: area.top, width: area.width, height: area.height };
  const started = performance.now();

  function tick(now) {
    if (cancelled) return;
    if (!article.isConnected || signal?.aborted) { cleanup(); return; }
    const progress = Math.min(1, (now - started) / duration);
    // The book rises toward the reader as it opens and sinks back as it closes; both meet the page at rest.
    applyCamera(root, cameraAt("reader", opening ? "expand" : "collapse", progress));
    prop.render(.75 + (opening ? progress : 1 - progress) * .25, rect);
    pages.style.visibility = "hidden";
    if (progress >= 1) cleanup();
    else frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
  return done;
}
