// A late optional resource must not hold an interaction or retain its timer.
export function settleWithin(promise, milliseconds, fallback = null) {
  let timer;
  return Promise.race([
    Promise.resolve(promise),
    new Promise(resolve => { timer = setTimeout(() => resolve(fallback), milliseconds); }),
  ]).finally(() => clearTimeout(timer));
}
export function pageFontsReady() {
  return settleWithin(document.fonts?.ready, 600).catch(() => null);
}
