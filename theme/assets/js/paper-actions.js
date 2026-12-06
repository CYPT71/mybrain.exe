document.addEventListener("click", event => {
  const control = event.target.closest("[data-paper-back], [data-paper-discard]");
  if (!control) return;
  const page = control.closest(".article-page");
  if (!page) return;
  event.preventDefault();
  if (control.matches("[data-paper-back]")) {
    if (page.classList.contains("is-folding")) return;
    page.classList.add("is-folding");
    window.setTimeout(() => history.length > 1 ? history.back() : window.siteNavigate?.("/r/"), 360);
    return;
  }
  if (page.classList.contains("is-discarded")) return;
  page.classList.add("is-discarded");
  window.setTimeout(() => window.siteNavigate?.(control.dataset.rootUrl), 900);
});
