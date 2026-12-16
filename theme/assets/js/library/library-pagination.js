import { readLibrarySession, saveLibrarySession } from "@/library/session.js";
(() => {
  const session = readLibrarySession();
  const states = session.states;
  let lastLibrary = session.lastLibrary;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  let teardown;
  const save = () => saveLibrarySession(states, lastLibrary);
  function initialize() {
    teardown?.();
    const shelf = document.querySelector(".bookcase");
    if (!shelf) {
      if (lastLibrary) {
        document.querySelectorAll(".reader-return, [data-reader-close]").forEach((link) => { link.href = lastLibrary; });
        const article = document.querySelector(".article-page");
        if (article) {
          const destination = new URL(lastLibrary);
          article.dataset.journalRoot = destination.pathname + destination.search;
        }
      }
      return;
    }
    lastLibrary = location.href;
    const key = location.pathname;
    const state = states.get(key) || { page: 0, query: "", focus: null };
    states.set(key, state);
    let stage = shelf.closest(".library-stage");
    if (!stage) {
      stage = document.createElement("div");
      stage.className = "library-stage";
      shelf.before(stage);
      stage.append(shelf);
    }
    const items = [...shelf.querySelectorAll(".book-spine")];
    const searchText = new Map(items.map((item) => [item, item.textContent.toLocaleLowerCase("fr")]));
    const compareColors = new Intl.Collator("fr").compare;
    const byColor = [...items].sort((a, b) => compareColors(a.dataset.colorLabel || "Non classé", b.dataset.colorLabel || "Non classé"));
    const input = document.querySelector("[data-library-search]");
    input.value = state.query;
    const palette = new Map(items.filter((item) => item.dataset.bookColor).map((item) => [item.dataset.bookColor, item.dataset.colorLabel]));
    const colorChipsRoot = document.querySelector("[data-library-color-chips]");
    const sortChipsRoot = document.querySelector("[data-library-sort-chips]");
    if (colorChipsRoot) {
      colorChipsRoot.innerHTML = "";
      if (!palette.has(state.color)) state.color = "";
      // Color filters are stickers: a dot named by its tooltip, pressed again to show every color.
      const sticker = (value, label, index) => {
        const button = document.createElement("button");
        button.type = "button";
        button.className = "lib-sticker";
        button.dataset.color = value;
        button.title = label;
        button.setAttribute("aria-label", label);
        button.setAttribute("aria-pressed", state.color === value ? "true" : "false");
        button.style.setProperty("--sticker-tilt", `${(index % 2 ? 1 : -1) * (4 + (index * 7) % 9)}deg`);
        button.onclick = () => { state.color = value && state.color === value ? "" : value; state.page = 0; syncColorChips(); update(true); save(); };
        return button;
      };
      const colors = [...palette].sort((a, b) => a[1].localeCompare(b[1], "fr"));
      const all = sticker("", "Toutes les couleurs", 0);
      all.classList.add("lib-sticker--all");
      all.style.setProperty("--sticker-color", `conic-gradient(${colors.map(([value]) => value).concat(colors[0]?.[0] || "#78412e").join(", ")})`);
      colorChipsRoot.append(all);
      colors.forEach(([value, label], index) => {
        const button = sticker(value, label, index + 1);
        button.style.setProperty("--sticker-color", value);
        colorChipsRoot.append(button);
      });
    }
    function syncColorChips() {
      colorChipsRoot?.querySelectorAll("[data-color]").forEach((chip) => chip.setAttribute("aria-pressed", chip.dataset.color === state.color ? "true" : "false"));
      sortChipsRoot?.querySelectorAll("[data-sort]").forEach((chip) => chip.setAttribute("aria-pressed", chip.dataset.sort === (state.sort || "date") ? "true" : "false"));
    }
    if (sortChipsRoot) {
      sortChipsRoot.querySelectorAll("[data-sort]").forEach((chip) => {
        chip.setAttribute("aria-pressed", chip.dataset.sort === (state.sort || "date") ? "true" : "false");
        chip.onclick = () => { state.sort = chip.dataset.sort; state.page = 0; syncColorChips(); update(true); save(); };
      });
    }
    const controls = document.createElement("nav");
    controls.className = "library-pagination";
    controls.setAttribute("aria-label", "Pages de la bibliothèque");
    const previous = document.createElement("button");
    previous.textContent = "← Précédente";
    previous.type = "button";
    const output = document.createElement("output");
    output.setAttribute("aria-live", "polite");
    const next = document.createElement("button");
    next.textContent = "Suivante →";
    next.type = "button";
    controls.append(previous, output, next);
    stage.after(controls);
    shelf.dataset.paginated = "";
    let capacity = 1;
    let displayed = [];
    function draw(preserveAnchor) {
      const anchor = preserveAnchor ? items.find((item) => item.contains(document.activeElement)) || displayed[0] : null;
      const query = state.query.trim().toLocaleLowerCase("fr");
      const ordered = state.sort === "color" ? byColor : items;
      const filtered = ordered.filter((item) => searchText.get(item).includes(query) && (!state.color || item.dataset.bookColor === state.color));
      // Searching only changes visibility. Reorder volumes when classification
      // changes, rather than detaching the whole catalogue on every keystroke.
      // Bindings only: the 3D shelf canvas (library/library-shelf-webgl.js) stays first.
      const placed = [...shelf.children].filter((node) => node.classList.contains("book-spine"));
      if (ordered.some((item, index) => placed[index] !== item)) {
        const focused = document.activeElement;
        shelf.append(...ordered);
        if (shelf.contains(focused)) focused.focus({ preventScroll: true });
      }
      shelf.style.setProperty("--cabinet-scale", 1);
      shelf.style.setProperty("--camera-x", "0deg");
      shelf.style.setProperty("--library-book-width", 108);
      shelf.style.setProperty("--library-author-size", "13px");
      const style = getComputedStyle(shelf);
      const available = shelf.clientWidth - (parseFloat(style.paddingLeft) || 0) - (parseFloat(style.paddingRight) || 0);
      const gap = parseFloat(style.columnGap) || 0;
      const bookWidth = parseFloat(style.getPropertyValue("--library-book-width")) || 80;
      capacity = Math.max(1, Math.floor((available + gap) / (bookWidth + gap)));
      const anchorIndex = anchor ? filtered.indexOf(anchor) : -1;
      if (anchorIndex >= 0) state.page = Math.floor(anchorIndex / capacity);
      const pages = Math.max(1, Math.ceil(filtered.length / capacity));
      state.page = Math.max(0, Math.min(state.page, pages - 1));
      displayed = filtered.slice(state.page * capacity, (state.page + 1) * capacity);
      const visible = new Set(displayed);
      items.forEach((item) => { const hidden = !visible.has(item); if (item.hidden !== hidden) item.hidden = hidden; });
      previous.disabled = state.page === 0;
      next.disabled = state.page >= pages - 1;
      // One page only: no arrows to nowhere, the count stays.
      previous.hidden = next.hidden = pages <= 1;
      output.textContent = `${state.page + 1} / ${pages} · ${filtered.length} livre${filtered.length === 1 ? "" : "s"}`;
    }
    // One animation per volume, cancelled before another page or filter is applied.
    let animations = [];
    function update(animate = false, preserveAnchor = false) {
      animations.forEach((entry) => entry.cancel());
      animations = [];
      draw(preserveAnchor);
      save();
      if (animate && !motion.matches) {
        animations = items.filter((item) => !item.hidden).map((item) => item.animate(
          [{ opacity: .5 }, { opacity: 1 }], { duration: 100, easing: "ease-out" }
        ));
      }
    }
    previous.onclick = () => { state.page--; update(true); if (previous.disabled) next.focus({ preventScroll: true }); };
    next.onclick = () => { state.page++; update(true); if (next.disabled) previous.focus({ preventScroll: true }); };
    input.oninput = () => { state.query = input.value; state.page = 0; update(true); };
    input.onkeydown = (event) => { if (event.key === "Escape") { input.value = ""; input.oninput(); } };
    const stopMotion = () => { if (motion.matches) animations.forEach((entry) => entry.cancel()); };
    motion.addEventListener("change", stopMotion);
    const observer = new ResizeObserver(() => update(false, true));
    observer.observe(stage);
    update();
    if (state.focus) items.find((item) => item.querySelector("a").href === state.focus && !item.hidden)?.querySelector("a").focus({ preventScroll: true });
    teardown = () => {
      const selected = document.activeElement?.closest(".book-spine")?.querySelector("a");
      if (selected) state.focus = selected.href;
      observer.disconnect();
      motion.removeEventListener("change", stopMotion);
      animations.forEach((entry) => entry.cancel());
      controls.remove();
      teardown = undefined;
    };
  }
  document.addEventListener("site:before-navigation", () => {
    const link = document.activeElement?.closest(".book-spine")?.querySelector("a");
    const state = states.get(location.pathname);
    if (link && state) state.focus = link.href;
    save();
  });
  // Safari does not necessarily focus a link activated with the pointer.
  document.addEventListener("click", (event) => {
    if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest(".book-spine a[href]");
    const state = states.get(location.pathname);
    if (!link || !state || link.target || link.hasAttribute("download")) return;
    link.focus({ preventScroll: true });
    state.focus = link.href;
    save();
  }, { capture: true });
  document.addEventListener("site:navigation", initialize);
  window.addEventListener("pageshow", (event) => { if (event.persisted) initialize(); });
  window.addEventListener("pagehide", save);
  initialize();
})();
