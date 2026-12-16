// Warm-up work waits for the page to load and the main thread to be free.
export function whenIdle(task) {
  const run = () => (window.requestIdleCallback ? requestIdleCallback(() => task(), { timeout: 4000 }) : setTimeout(task, 1200));
  if (document.readyState === "complete") run();
  else addEventListener("load", run, { once: true });
}

// Warm up only on pages that can use it, including those reached by soft navigation.
export function warmWhere(selector, task) {
  const warm = () => { if (document.querySelector(selector)) whenIdle(task); };
  warm();
  document.addEventListener("site:navigation", warm);
}
