const openingDuration = 430;

document.addEventListener("click", (event) => {
  const link = event.target.closest(".post-card a[href]");
  if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  if (link.target === "_blank" || link.hasAttribute("download")) return;

  const destination = new URL(link.href, location.href);
  if (destination.origin !== location.origin) return;

  const card = link.closest(".post-card");
  if (!card || card.classList.contains("is-opening")) return;

  event.preventDefault();
  card.classList.add("is-opening");
  card.setAttribute("aria-busy", "true");
  window.setTimeout(() => { window.siteNavigate ? siteNavigate(link.href) : location.assign(link.href); }, openingDuration);
});
