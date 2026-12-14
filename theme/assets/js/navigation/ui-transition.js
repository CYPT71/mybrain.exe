// A scope owns all delayed callbacks for one UI transition.
export function createUiTransition(element) {
  const controller = new AbortController();
  const timers = new Set();
  return {
    signal: controller.signal,
    after(duration, callback) {
      if (controller.signal.aborted || !element.isConnected) return;
      if (matchMedia('(prefers-reduced-motion: reduce)').matches) { callback(); return; }
      const timer = setTimeout(() => {
        timers.delete(timer);
        if (!controller.signal.aborted && element.isConnected) callback();
      }, duration);
      timers.add(timer);
    },
    cancel() {
      controller.abort();
      timers.forEach(clearTimeout);
      timers.clear();
    },
  };
}
