export function getReaderNavigationDirection(event) {
  if (["ArrowDown", "ArrowRight", "PageDown"].includes(event.key)) return 1;
  if (["ArrowUp", "ArrowLeft", "PageUp"].includes(event.key)) return -1;
  return event.key === " " ? (event.shiftKey ? -1 : 1) : 0;
}

export function readerNavigationIsAvailable(event, readerPages) {
  if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return false;
  const bounds = readerPages.getBoundingClientRect();
  if (bounds.bottom <= 0 || bounds.top >= window.innerHeight) return false;
  const target = event.target instanceof Element ? event.target : undefined;
  if (target?.closest("input, textarea, select, [contenteditable='true'], [role='slider']")) return false;
  // Arrows mean nothing to a button: only Space must keep activating the focused control.
  if (event.key === " " && target?.closest("button, summary, [role='button']")) return false;
  if (target?.closest(".reader-page-content table, .mermaid-diagram, pre")) return false;
  if (target?.closest("a[href]") && !readerPages.contains(target)) return false;
  return window.getSelection()?.isCollapsed !== false;
}

export function createReaderNavigation({ turn, busy }) {
  let wheelGestureTimer;
  let wheelGestureDelta = 0;

  function handleReaderWheel(event) {
    if (event.ctrlKey) return;
    const target = event.target instanceof Element ? event.target : undefined;
    if (target?.closest(".reader-overflow-reveal, .mermaid-diagram, pre, table")) return;

    const table = target?.closest(".reader-page-content table");
    const horizontalTableDelta = event.deltaX || (event.shiftKey ? event.deltaY : 0);
    if (table && table.scrollWidth > table.clientWidth && horizontalTableDelta) {
      const maxScroll = table.scrollWidth - table.clientWidth;
      const nextScroll = Math.max(0, Math.min(maxScroll, table.scrollLeft + horizontalTableDelta));
      if (nextScroll !== table.scrollLeft) {
        table.scrollLeft = nextScroll;
        event.preventDefault();
        return;
      }
    }

    const delta = Math.abs(event.deltaY) >= Math.abs(event.deltaX) ? event.deltaY : event.deltaX;
    if (!delta) return;
    event.preventDefault();

    if (busy()) {
      window.clearTimeout(wheelGestureTimer);
      wheelGestureDelta = 0;
      return;
    }

    wheelGestureDelta += delta;
    window.clearTimeout(wheelGestureTimer);
    wheelGestureTimer = window.setTimeout(() => {
      const direction = Math.sign(wheelGestureDelta);
      wheelGestureDelta = 0;
      if (direction) turn(direction);
    }, 130);
  }

  return {
    wheel: handleReaderWheel,
    cancel() { clearTimeout(wheelGestureTimer); wheelGestureDelta = 0; },
  };
}
