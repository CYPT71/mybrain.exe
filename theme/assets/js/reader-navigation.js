export function getReaderNavigationDirection(event) {
  if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) return 1;
  if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) return -1;
  return event.key === " " ? (event.shiftKey ? -1 : 1) : 0;
}

export function readerNavigationIsAvailable(event, readerPages) {
  if (document.querySelector("dialog[open]")) return false;
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false;
  if (window.matchMedia("(max-width: 820px)").matches) return false;
  const bounds = readerPages.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return false;
  const target = event.target instanceof Element ? event.target : undefined;
  if (target?.closest("button, input, textarea, select, summary, [contenteditable='true'], [role='button'], [role='slider']")) return false;
  if (target?.closest(".reader-page-content table, .mermaid-diagram, pre")) return false;
  if (target?.closest("a[href]") && !readerPages.contains(target)) return false;
  return window.getSelection()?.isCollapsed !== false;
}

