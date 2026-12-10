let selected = -1;

const cards = () => [...document.querySelectorAll(".book-spine")];
const visibleCards = () => cards().filter((card) => !card.hidden);
const normalise = (value) => value.normalize("NFKD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase();

function select(index, focus = false) {
  const items = visibleCards();
  if (!items.length) return;
  selected = (index + items.length) % items.length;
  cards().forEach((card) => card.classList.remove("is-selected"));
  const card = items[selected];
  card.classList.add("is-selected");
  card.scrollIntoView({ block: "nearest", inline: "nearest", behavior: "smooth" });
  if (focus) card.querySelector(".book-spine-link")?.focus({ preventScroll: true });
}

function updateSearch(query) {
  const needle = normalise(query.trim());
  const allCards = cards();
  allCards.forEach((card) => {
    const matches = !needle || normalise(card.textContent || "").includes(needle);
    card.hidden = !matches;
    card.setAttribute("aria-hidden", String(!matches));
    const link = card.querySelector(".book-spine-link");
    if (link) link.tabIndex = matches ? 0 : -1;
  });
  selected = -1;
  const status = document.querySelector("[data-journal-search-status]");
  if (status) {
    const count = visibleCards().length;
    status.textContent = needle ? `${count} livre${count === 1 ? "" : "s"} trouvé${count === 1 ? "" : "s"}.` : "";
  }
}

function initializeSearch() {
  const input = document.querySelector("[data-journal-search]");
  if (!input || input.dataset.journalSearchReady) return;
  input.dataset.journalSearchReady = "true";
  input.addEventListener("input", () => updateSearch(input.value));
  input.addEventListener("keydown", (event) => {
    if (event.key !== "Escape" || !input.value) return;
    input.value = "";
    updateSearch("");
  });
}

document.addEventListener("site:navigation", () => { selected = -1; initializeSearch(); });
document.addEventListener("DOMContentLoaded", initializeSearch);
document.addEventListener("keydown", event => {
  if (event.metaKey || event.ctrlKey || event.altKey || event.target.matches("input, textarea, select, [contenteditable]")) return;
  const items = visibleCards();
  if (!items.length) return;
  const columns = innerWidth > 860 ? 3 : innerWidth > 620 ? 2 : 1;
  const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  if (event.key in moves) { event.preventDefault(); select(selected < 0 ? 0 : selected + moves[event.key], true); }
  if ((event.key === "Enter" || event.key === " ") && selected >= 0) { event.preventDefault(); items[selected]?.querySelector(".book-spine-link")?.click(); }
});
document.addEventListener("pointerover", event => {
  const item = event.target.closest(".book-spine");
  if (item && !item.hidden) selected = visibleCards().indexOf(item);
});

document.addEventListener("click", (event) => {
  const link = event.target.closest(".book-spine-link");
  if (!link || link.target === "_blank" || event.defaultPrevented || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
  const book = link.closest(".book-spine");
  if (!book || book.classList.contains("is-opening")) return;
  event.preventDefault();
  book.classList.add("is-opening");
  window.setTimeout(() => { window.location.assign(link.href); }, 460);
});
