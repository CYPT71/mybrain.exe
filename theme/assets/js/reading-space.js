const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)").matches;
const root = document.documentElement;

function updateReadingPosition() {
  const height = Math.max(1, document.documentElement.scrollHeight - innerHeight);
  root.style.setProperty("--reading-progress", (scrollY / height).toFixed(4));
}

if (!reducedMotion) {
  document.body.classList.add("reading-ready");
  document.querySelectorAll(".article-cover, .post-card, .prose h2, .prose h3, .prose blockquote, .prose table, .prose pre, .course-playlist, .mermaid-diagram")
    .forEach(item => item.dataset.roomReveal = "");
  const observer = new IntersectionObserver(entries => entries.forEach(({ target, isIntersecting }) => {
    if (isIntersecting) target.classList.add("is-in-view");
  }), { rootMargin: "0px 0px -5%", threshold: .08 });
  document.querySelectorAll("[data-room-reveal]").forEach(item => observer.observe(item));
}

let scheduled = false;
addEventListener("scroll", () => {
  if (!scheduled) requestAnimationFrame(() => { updateReadingPosition(); scheduled = false; });
  scheduled = true;
}, { passive: true });
addEventListener("resize", updateReadingPosition, { passive: true });
updateReadingPosition();
