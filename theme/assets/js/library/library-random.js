// « Un livre au hasard »: picks one of the books on screen (after search, colour and page),
// brings it forward with the keyboard focus (the shelf's own focus pose), then opens it with the
// usual book journey (library/post-card-envelope.js). Reduced motion opens it at once.
const motion = matchMedia("(prefers-reduced-motion: reduce)");
let pending = 0;

document.addEventListener("click", (event) => {
  const button = event.target instanceof Element && event.target.closest("[data-library-random]");
  if (!button) return;
  const links = [...document.querySelectorAll(".post-grid.bookcase[data-paginated] .book-spine:not([hidden]) a[href]")];
  if (!links.length) return;
  const link = links[Math.floor(Math.random() * links.length)];
  clearTimeout(pending);
  link.focus({ preventScroll: true });
  if (motion.matches) { link.click(); return; }
  pending = setTimeout(() => { if (link.isConnected && document.activeElement === link) link.click(); }, 420);
});
document.addEventListener("site:navigation", () => clearTimeout(pending));
