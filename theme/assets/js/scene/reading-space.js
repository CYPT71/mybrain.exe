(() => {
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;
// Editorial nodes remain readable immediately, including below the desktop reset.
const revealSelector = ".post-card:not(.book-spine)";
let revealObserver;

function updateReadingPosition() {
  const height = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  root.style.setProperty("--reading-progress", (scrollY / height).toFixed(4));
}

function initializeReveals() {
  if (reducedMotion) return;
  document.body.classList.add("reading-ready");
  document.querySelectorAll(revealSelector).forEach((item, index) => {
    if (item.closest(".three-shader-card")) return;
    item.dataset.roomReveal = "";
    // Keep the entrance rhythmic without making a long page wait for its last item.
    item.style.setProperty("--scene-index", String(index % 8));
  });
  revealObserver ??= new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) target.classList.add("is-in-view");
  }), { rootMargin: "0px 0px -5%", threshold: .08 });
  revealObserver.disconnect();
  document.querySelectorAll("[data-room-reveal]").forEach(item => revealObserver.observe(item));
}

let scheduled = false;
addEventListener("scroll", () => {
  if (!scheduled) requestAnimationFrame(() => { updateReadingPosition(); scheduled = false; });
  scheduled = true;
}, { passive: true });
addEventListener("resize", updateReadingPosition, { passive: true });
document.addEventListener("site:navigation", () => {
  initializeReveals();
  updateReadingPosition();
});
initializeReveals();
updateReadingPosition();
})();;
