import { readNotes, readAllRecords, saveNote, deleteNote, mergeNotes, onNotesChange } from "@/notes/notes-store.js";
import { bookContent, anchorOf, paint, noteAt, boxOf, rangeOf, highlightsSupported } from "@/notes/notes-highlights.js";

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
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const LANDING = "mybrain:note-landing";

  function el(tag, props = {}, ...children) {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children.filter(Boolean));
    return node;
  }
  const status = (text) => { statusBox.textContent = text; };
  // Each note keeps the same tilt and sticky-note colour, as if it had been stuck by hand.
  const hash = (id) => { let h = 0; for (const c of id) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };
  const tilt = (id) => ((hash(id) % 5) - 2) * 0.6;

  function currentArticle() {
    const article = document.querySelector(".article-page");
    if (!article) return null;
    // Colour and author let a note bring its own book back, even from another page.
    return {
      url: location.pathname,
      title: article.dataset.bookTitle || article.querySelector("h1")?.textContent.trim() || document.title,
      author: article.dataset.bookAuthor || "",
      color: getComputedStyle(article).getPropertyValue("--book-cover").trim(),
    };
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
    node.dataset.tone = String(hash(note.id) % 6);
    node.dataset.noteId = note.id;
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
    const id = link.closest(".note-card")?.dataset.noteId;
    if (!id || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return drawer.close();
    event.preventDefault();
    openNote(link, id).catch((error) => {
      console.warn("Ouverture animée indisponible.", error);
      drawer.close();
      location.assign(link.href);
    });
  });

  // The reader turns to the passage; the promise settles once it is on screen (or after a grace delay).
  function jumpTo(note, hash, instant) {
    return new Promise((done) => {
      const timer = setTimeout(done, 2500);
      const onArrive = () => { clearTimeout(timer); done(); };
      window.dispatchEvent(new CustomEvent("mybrain:reader-jump", { detail: { hash, quote: note.quote, instant, onArrive } }));
    });
  }

  // From the notebook: the book leaves the sticky note, swings across the desk and opens on the passage.
  async function openNote(link, id) {
    const note = (await readNotes()).find((n) => n.id === id);
    if (!note) { drawer.close(); return location.assign(link.href); }
    if (link.pathname === location.pathname) {
      drawer.close();
      await jumpTo(note, link.hash, motion.matches);
      return land(note.id);
    }
    if (motion.matches || !window.siteNavigate) {
      sessionStorage.setItem(LANDING, JSON.stringify({ id: note.id, url: link.pathname, hash: link.hash }));
      drawer.close();
      return window.siteNavigate ? window.siteNavigate(link.pathname) : location.assign(link.href);
    }
    const postIt = link.closest(".note-card");
    postIt.style.setProperty("--book-cover", /^#[0-9a-f]{6}$/i.test(note.color || "") ? note.color : "#78412e");
    Object.assign(postIt.dataset, { bookTitle: note.title || "", bookAuthor: note.author || "" });
    const { createBookJourney } = await import(new URL("../books/book-journey.js", import.meta.url).href);
    const journey = createBookJourney(postIt, {
      navigate: () => window.siteNavigate(link.pathname, { viewTransition: false }),
      reducedMotion: motion,
      camera: "note",
      beforeReveal: () => jumpTo(note, link.hash, true),
    });
    drawer.close(); // after the journey has measured the sticky note
    await journey.run();
    if (location.pathname === link.pathname) await land(note.id);
  }

  // Landing: the camera leans in on the passage, a highlighter stroke sweeps each line, then the card opens.
  // Only transform and opacity move, so the compositor (GPU) does the work.
  async function land(id) {
    await repaint();
    const range = rangeOf(id);
    if (!range) return;
    const visible = () => [...range.getClientRects()].filter((r) => r.width && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth);
    if (!visible().length) range.startContainer.parentElement?.scrollIntoView({ block: "center" });
    const rects = visible();
    const stage = document.querySelector(".reader-pages:not([hidden])") || bookContent();
    if (!motion.matches && rects.length && stage) {
      const area = stage.getBoundingClientRect();
      if (getComputedStyle(stage).position === "static") stage.style.position = "relative";
      const middle = rects[Math.floor(rects.length / 2)];
      stage.style.transformOrigin = `${middle.left + middle.width / 2 - area.left}px ${middle.top + middle.height / 2 - area.top}px`;
      stage.style.willChange = "transform";
      const sweeps = rects.map((box, i) => {
        const mark = el("span", { className: "note-sweep" });
        mark.setAttribute("aria-hidden", "true");
        Object.assign(mark.style, { left: `${box.left - area.left}px`, top: `${box.top - area.top}px`, width: `${box.width}px`, height: `${box.height}px` });
        stage.append(mark);
        mark.animate([{ transform: "scaleX(0)", opacity: 1 }, { transform: "scaleX(1)", opacity: 1 }],
          { duration: 260, delay: 420 + i * 110, easing: "ease-out", fill: "both" });
        return mark;
      });
      const zoom = stage.animate([
        { transform: "scale(1)" },
        { transform: "scale(1.14)", offset: 0.4 },
        { transform: "scale(1.14)", offset: 0.7 },
        { transform: "scale(1)" },
      ], { duration: 1500 + rects.length * 110, easing: "cubic-bezier(.3,.7,.2,1)" });
      await zoom.finished.catch(() => {});
      await Promise.all(sweeps.map((mark) => mark.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 220, fill: "forwards" }).finished.catch(() => {})));
      sweeps.forEach((mark) => mark.remove());
      stage.style.removeProperty("transform-origin");
      stage.style.removeProperty("will-change");
    }
    const note = (await readNotes()).find((n) => n.id === id);
    if (note) showPop(note, boxOf(id) || rects.at(-1) || range.getBoundingClientRect());
  }

  // A landing left pending by a plain navigation (reduced motion, or a full page load) plays once the reader is ready.
  async function resumeLanding() {
    let pending;
    try { pending = JSON.parse(sessionStorage.getItem(LANDING) || "null"); } catch { /* ignore */ }
    if (!pending || pending.url !== location.pathname) return;
    sessionStorage.removeItem(LANDING);
    const deadline = performance.now() + 2500;
    while (!document.querySelector(".reader-spread, .article-content[data-reader-continuous]") && performance.now() < deadline) {
      await new Promise((resolve) => requestAnimationFrame(resolve));
    }
    const note = (await readNotes()).find((n) => n.id === pending.id);
    if (!note) return;
    await jumpTo(note, pending.hash, true);
    land(note.id);
  }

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
    if (!anchor) return;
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
  document.addEventListener("site:navigation", () => { updateCount(); watchBook(); resumeLanding(); });
  // Pairing another device (QR code, like a passkey): loaded only when asked for.
  const syncBox = drawer.querySelector("[data-notes-sync]");
  const qrBox = drawer.querySelector("[data-notes-qr]");
  const store = { readAllRecords, mergeNotes, onNotesChange };
  const loadSync = () => import(new URL("./notes-sync.js", import.meta.url).href);
  let sync = null;
  const syncText = {
    waiting: () => "En attente de l'autre appareil…",
    connecting: () => "Connexion au carnet de l'autre appareil…",
    linked: (n) => `Appareils reliés${n ? ` · ${n} note(s) reçue(s)` : ""}. Les notes se suivent tant que les deux pages restent ouvertes.`,
    expired: () => "Le code a expiré : relancez « Relier un appareil ».",
    closed: () => "Liaison coupée.",
    error: () => "Liaison impossible : réseau ou relais indisponible.",
  };
  function report({ state, added }) {
    syncBox.dataset.state = state;
    status(syncText[state](added));
    if (state === "linked") qrBox.replaceChildren();
    if (["expired", "closed", "error"].includes(state)) { sync = null; syncBox.hidden = true; }
  }
  drawer.querySelector("[data-notes-sync-start]").addEventListener("click", async () => {
    sync?.stop();
    qrBox.replaceChildren();
    syncBox.hidden = false;
    status("Préparation du code…");
    try { sync = (await loadSync()).hostPairing({ store, report, show: (svg) => { qrBox.innerHTML = svg; } }); }
    catch { report({ state: "error" }); }
  });
  drawer.querySelector("[data-notes-sync-stop]").addEventListener("click", () => { sync?.stop(); report({ state: "closed" }); });
  // Arriving from a scanned code (or the link pasted into an open tab): open the notebook and connect at once.
  function joinFromAddress() {
    if (!location.hash.startsWith("#notes-sync=")) return;
    sync?.stop();
    open();
    syncBox.hidden = false;
    loadSync().then((module) => { sync = module.joinPairing({ store, report }); }).catch(() => report({ state: "error" }));
  }
  window.addEventListener("hashchange", joinFromAddress);
  joinFromAddress();

  updateCount();
  watchBook();
  resumeLanding();
}
