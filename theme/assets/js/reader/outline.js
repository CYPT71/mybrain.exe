function makeHeadingId(heading, usedIds) {
  if (heading.id) {
    usedIds.add(heading.id);
    return heading.id;
  }

  const base = heading.textContent
    .trim()
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "") || "section";
  let id = base;
  let suffix = 2;
  while (usedIds.has(id)) {
    id = `${base}-${suffix}`;
    suffix += 1;
  }
  heading.id = id;
  usedIds.add(id);
  return id;
}

export function buildOutline(article) {
  const outline = article.querySelector("[data-reader-outline]");
  const list = article.querySelector("[data-reader-toc]");
  const content = article.querySelector(".article-content");
  if (!outline || !list || !content) return;

  const headings = [...content.querySelectorAll("h2, h3")];
  list.replaceChildren();
  outline.hidden = headings.length < 2;
  if (outline.hidden) return;

  const usedIds = new Set([...document.querySelectorAll("[id]")].map((element) => element.id));
  let lastSection;
  let subsectionList;

  headings.forEach((heading) => {
    const id = makeHeadingId(heading, usedIds);
    const item = document.createElement("li");
    const link = document.createElement("a");
    link.href = `#${id}`;
    link.textContent = heading.textContent.trim();
    item.append(link);

    if (heading.tagName === "H3" && lastSection) {
      subsectionList ??= document.createElement("ol");
      lastSection.append(subsectionList);
      subsectionList.append(item);
      return;
    }

    list.append(item);
    lastSection = item;
    subsectionList = undefined;
  });
}


export function createReaderOutline({ getArticle, getContent, turns }) {
function jumpToReaderHeading(hash, { instant = false } = {}) {
  const activeArticle=getArticle(), activeContent=getContent();
  let id;
  try { id = decodeURIComponent(hash.replace(/^#/, "")); } catch { return; }
  const heading = [...(activeContent?.querySelectorAll("h2[id], h3[id]") || [])].find(node => node.id === id);
  const target = heading?.closest(".reader-spread");
  if (!target) {
    if (heading && activeContent.hasAttribute('data-reader-continuous')) {
      heading.setAttribute('tabindex', '-1'); heading.focus(); heading.scrollIntoView({ block: 'start' });
      history.replaceState(history.state, '', `#${encodeURIComponent(id)}`);
      if (activeArticle.querySelector('[data-reader-outline]')) activeArticle.querySelector('[data-reader-outline]').open = false;
    }
    return;
  }
  const spreads = [...target.parentElement.querySelectorAll(":scope > .reader-spread")];
  const outline = activeArticle.querySelector("[data-reader-outline]");
  if (outline) outline.open = false;
  turns.jump(spreads.indexOf(target), { instant, onComplete() {
    if (!heading.isConnected) return;
    history.replaceState(history.state, "", `#${encodeURIComponent(id)}`);
    requestAnimationFrame(() => {
      if (!heading.isConnected || !target.classList.contains("is-active")) return;
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
      const content = heading.closest(".reader-page-content");
      if (content && content.scrollHeight > content.clientHeight) content.scrollTop += heading.getBoundingClientRect().top - content.getBoundingClientRect().top;
      activeArticle.querySelectorAll("[data-reader-toc] a").forEach(link => {
        if (link.hash === hash) link.setAttribute("aria-current", "location");
        else link.removeAttribute("aria-current");
      });
    });
  } });
}

return { jump: jumpToReaderHeading };
}
