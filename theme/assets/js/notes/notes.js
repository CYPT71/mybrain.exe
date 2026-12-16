import { readNotes, saveNote, deleteNote, mergeNotes, onNotesChange } from "@/notes/notes-store.js";
import { bookContent, anchorOf, paint, noteAt, boxOf, highlightsSupported } from "@/notes/notes-highlights.js";

const drawer = document.getElementById("notes-drawer");
if (drawer) {
  const form = drawer.querySelector("[data-notes-form]");
  const input = form.elements.text;
  const list = drawer.querySelector("[data-notes-list]");
  const empty = drawer.querySelector("[data-notes-empty]");
  const context = drawer.querySelector("[data-notes-context]");
  const statusBox = drawer.querySelector("[data-notes-status]");
  const dateFormat = new Intl.DateTimeFormat("fr-FR", { day: "numeric", month: "short", year: "numeric" });
  const fullFailure = "Impossible d'enregistrer : le stockage du navigateur est plein ou bloqué.";
  let draft = {};

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }
  const status = (text) => { statusBox.textContent = text; };
  // Each note keeps the same slight tilt, as if it had been stuck by hand.
  const tilt = (id) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return ((Math.abs(h) % 5) - 2) * 0.6; };

  function currentArticle() {
    const article = document.querySelector(".article-page");
    if (!article) return null;
    return { url: location.pathname, title: article.querySelector("h1")?.textContent.trim() || document.title };
  }

  // Pages keep document order, so the chapter is the last heading before the selection.
  function chapterAt(node) {
    let chapter;
    for (const heading of document.querySelectorAll(".article-page .article-content :is(h2, h3)[id]")) {
      if (heading.contains(node) || heading.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) chapter = heading;
      else break;
    }
    return chapter ? { chapterId: chapter.id, chapterTitle: chapter.textContent.trim() } : {};
  }

  async function updateCount(count) {
    count ??= (await readNotes()).length;
    document.querySelectorAll("[data-notes-count]").forEach((badge) => { badge.textContent = count; badge.hidden = !count; });
  }

  function card(note) {
    const node = el("article", { className: "note-card" },
      note.quote && el("blockquote", { className: "note-quote", textContent: `« ${note.quote} »` }),
      note.text && el("p", { className: "note-text", textContent: note.text }),
      el("footer", { className: "note-meta" },
        el("a", { className: "note-jump", href: note.url + (note.chapterId ? `#${encodeURIComponent(note.chapterId)}` : ""), textContent: note.chapterTitle || "Ouvrir le livre" }),
        el("time", { dateTime: note.updatedAt, textContent: dateFormat.format(new Date(note.updatedAt)) }),
        el("button", { type: "button", className: "note-action", textContent: "Modifier", onclick: () => edit(node, note) }),
        el("button", { type: "button", className: "note-action", textContent: "Supprimer", onclick: () => remove(note) })));
    node.style.setProperty("--note-tilt", `${tilt(note.id)}deg`);
    node.querySelector(".note-jump").dataset.noteQuote = note.quote || "";
    return node;
  }

  async function render() {
    const notes = (await readNotes()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    const here = currentArticle()?.url;
    const groups = new Map();
    for (const note of notes) {
      if (!groups.has(note.url)) groups.set(note.url, { title: note.title, notes: [] });
      groups.get(note.url).notes.push(note);
    }
    // The open book comes first, then the most recently annotated ones.
    const urls = [...groups.keys()].sort((a, b) => (b === here) - (a === here));
    list.replaceChildren(...urls.map((url) => el("section", { className: "notes-group" },
      el("h3", { className: "notes-group-title" }, el("a", { href: url, textContent: groups.get(url).title })),
      ...groups.get(url).notes.map(card))));
    empty.hidden = notes.length > 0;
    updateCount(notes.length);
  }

  function edit(node, note) {
    const area = el("textarea", { className: "notes-input", value: note.text, rows: 4, maxLength: 2000 });
    area.setAttribute("aria-label", "Modifier la note");
    const save = async () => {
      try { await saveNote({ ...note, text: area.value.trim() }); render(); } catch { status(fullFailure); }
    };
    (node.querySelector(".note-text") || node.querySelector(".note-meta")).before(area, el("div", { className: "notes-actions" },
      el("button", { type: "button", className: "notes-button", textContent: "Enregistrer", onclick: save }),
      el("button", { type: "button", className: "notes-button notes-button--ghost", textContent: "Annuler", onclick: render })));
    node.querySelector(".note-text")?.remove();
    area.focus();
  }

  async function remove(note) {
    if (!confirm("Supprimer cette note ?")) return;
    await deleteNote(note.id);
    render();
    status("Note supprimée.");
  }

  function open() {
    const here = currentArticle();
    form.hidden = !here;
    status("");
    if (here) {
      draft = { ...here };
      context.textContent = here.title;
    }
    render();
    if (!drawer.open) drawer.showModal();
    (here ? input : drawer.querySelector("[data-notes-close]")).focus();
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    const text = input.value.trim();
    if (!text) return;
    try { await saveNote({ ...draft, text }); } catch { return status(fullFailure); }
    input.value = "";
    render();
    status("Note collée dans le carnet.");
  });

  document.addEventListener("click", (event) => {
    if (event.target instanceof Element && event.target.closest("[data-notes-open]")) open();
  });

  drawer.addEventListener("click", (event) => {
    if (event.target === drawer || event.target.closest("[data-notes-close]")) return drawer.close();
    const link = event.target.closest(".note-jump, .notes-group-title a");
    if (!link) return;
    drawer.close();
    // Same book: ask the reader to turn to the passage instead of reloading the page.
    if (link.pathname === location.pathname && event.button === 0 && !event.metaKey && !event.ctrlKey && !event.shiftKey) {
      event.preventDefault();
      window.dispatchEvent(new CustomEvent("mybrain:reader-jump", { detail: { hash: link.hash, quote: link.dataset.noteQuote } }));
    }
  });

  drawer.querySelector("[data-notes-export]").addEventListener("click", async () => {
    const blob = new Blob([JSON.stringify(await readNotes(), null, 2)], { type: "application/json" });
    const link = el("a", { href: URL.createObjectURL(blob), download: `mybrain-notes-${new Date().toISOString().slice(0, 10)}.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  });

  drawer.querySelector("[data-notes-import]").addEventListener("change", async (event) => {
    const file = event.target.files[0];
    event.target.value = "";
    if (!file) return;
    try { const added = await mergeNotes(JSON.parse(await file.text())); render(); status(`${added} note(s) importée(s).`); }
    catch { status("Ce fichier n'est pas un export de notes MyBrain."); }
  });

  // In the book: highlighting a passage creates its note at once, and a handwritten card opens beside it.
  const pop = el("div", { className: "note-pop", hidden: true });
  pop.setAttribute("role", "dialog");
  pop.setAttribute("aria-label", "Note dans la marge");
  const popInput = el("textarea", { className: "note-pop-input", rows: 3, maxLength: 2000, placeholder: "Écrire dans la marge…" });
  popInput.setAttribute("aria-label", "Texte de la note");
  const popRemove = el("button", { type: "button", className: "note-pop-button", textContent: "Retirer" });
  const popClose = el("button", { type: "button", className: "note-pop-button note-pop-button--done", textContent: "Fermer" });
  pop.append(popInput, el("div", { className: "note-pop-actions" }, popRemove, popClose));
  let popNote = null;
  let typing;

  async function repaint() { if (bookContent()) paint(await readNotes()); }

  function placePop(box) {
    (document.fullscreenElement || document.body).append(pop);
    pop.hidden = false;
    const width = pop.offsetWidth;
    const height = pop.offsetHeight;
    const below = box.bottom + 10 + height <= innerHeight;
    pop.style.left = `${Math.min(Math.max(8, box.left), innerWidth - width - 8)}px`;
    pop.style.top = `${below ? box.bottom + 10 : Math.max(8, box.top - height - 10)}px`;
  }

  function showPop(note, box) {
    popNote = note;
    popInput.value = note.text || "";
    placePop(box);
    popInput.focus({ preventScroll: true });
  }

  async function savePop() {
    clearTimeout(typing);
    if (!popNote) return;
    try { popNote = await saveNote({ ...popNote, text: popInput.value.trim() }); } catch { status(fullFailure); }
  }

  async function closePop() {
    await savePop();
    popNote = null;
    pop.hidden = true;
  }

  popInput.addEventListener("input", () => { clearTimeout(typing); typing = setTimeout(savePop, 400); });
  popClose.addEventListener("click", closePop);
  popRemove.addEventListener("click", async () => {
    clearTimeout(typing);
    if (popNote) await deleteNote(popNote.id);
    popNote = null;
    pop.hidden = true;
  });
  pop.addEventListener("keydown", (event) => { if (event.key === "Escape") closePop(); });

  // A selection counts once it has settled, so dragging the handles on a phone does not create one note per step.
  let settle;
  let pressing = false;
  document.addEventListener("pointerdown", (event) => { if (!pop.contains(event.target)) pressing = true; }, true);
  document.addEventListener("pointerup", () => { pressing = false; queueHighlight(); }, true);
  document.addEventListener("selectionchange", queueHighlight);
  function queueHighlight() {
    clearTimeout(settle);
    settle = setTimeout(highlightSelection, 600);
  }

  async function highlightSelection() {
    if (pressing || !highlightsSupported) return;
    const selection = getSelection();
    const range = selection?.rangeCount && !selection.isCollapsed ? selection.getRangeAt(0) : null;
    if (!range || !bookContent()?.contains(range.commonAncestorContainer)) return;
    const anchor = anchorOf(range);
    if (!anchor || anchor.quote.length < 2) return;
    // Still adjusting a fresh, empty highlight: move it rather than stacking a second one.
    const base = popNote && !popInput.value.trim() ? popNote : { ...currentArticle() };
    try {
      const note = await saveNote({ ...base, ...anchor, ...chapterAt(range.startContainer), text: base.text || "" });
      selection.removeAllRanges();
      await repaint();
      showPop(note, boxOf(note.id) || range.getBoundingClientRect());
    } catch { status(fullFailure); }
  }

  // Tapping a highlight reopens its note; tapping elsewhere closes the card.
  document.addEventListener("click", async (event) => {
    if (pop.contains(event.target)) return;
    if (!getSelection()?.isCollapsed) return;
    const hit = bookContent()?.contains(event.target) ? noteAt(event.clientX, event.clientY) : null;
    if (!hit) { if (!pop.hidden) closePop(); return; }
    event.preventDefault();
    event.stopPropagation();
    if (popNote?.id === hit.id && !pop.hidden) return;
    await savePop();
    const note = (await readNotes()).find((n) => n.id === hit.id);
    if (note) showPop(note, hit.box);
  }, true);

  // Pagination rebuilds the pages often (resize, text size, continuous reading): redraw after it settles.
  let observed;
  let redraw;
  const watcher = new MutationObserver(() => { clearTimeout(redraw); redraw = setTimeout(repaint, 150); });
  function watchBook() {
    const content = bookContent();
    if (content === observed) return;
    watcher.disconnect();
    observed = content;
    if (content) watcher.observe(content, { childList: true, subtree: true });
    repaint();
  }

  onNotesChange(() => { drawer.open ? render() : updateCount(); repaint(); });
  document.addEventListener("site:before-navigation", () => { if (!pop.hidden) closePop(); });
  document.addEventListener("site:navigation", () => { updateCount(); watchBook(); });
  updateCount();
  watchBook();
}
