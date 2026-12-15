(() => {
let selected = -1;
const cards = () => [...document.querySelectorAll(".book-spine:not([hidden])")];
document.addEventListener("site:navigation", () => { selected = -1; });

function select(index) {
  const items = cards();
  if (!items.length) return;
  selected = (index + items.length) % items.length;
  items.forEach((card, position) => card.classList.toggle("is-selected", position === selected));
  items[selected].querySelector(".book-spine-link")?.focus({ preventScroll: true });
  items[selected].scrollIntoView({ block: "nearest", behavior: matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth" });
}
document.addEventListener("keydown", event => {
  const target = event.target instanceof Element ? event.target : null;
  if (!target || target.closest("dialog, [role=dialog]")) return;
  if (target.closest("a, button, summary") && !target.closest(".book-spine")) return;
  if (event.key === "Enter" && target.closest("a[href]")) return;
  if (event.metaKey || event.ctrlKey || event.altKey || event.target.matches("input, textarea, select, [contenteditable]")) return;
  const items = cards();
  if (!items.length) return;
  const columns = innerWidth > 860 ? 3 : innerWidth > 620 ? 2 : 1;
  const moves = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: columns, ArrowUp: -columns };
  if (event.key in moves) { event.preventDefault(); select(selected < 0 ? 0 : selected + moves[event.key]); }
  if ((event.key === "Enter" || event.key === " ") && selected >= 0) { event.preventDefault(); items[selected].querySelector(".book-spine-link")?.click(); }
});
document.addEventListener("pointerover", event => {
  const item = event.target.closest(".book-spine");
  if (item) selected = cards().indexOf(item);
});
})();
