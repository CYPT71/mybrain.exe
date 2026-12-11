// One quality policy for every canvas. A scene may request less, never more.
const pixelRatioCaps = Object.freeze({
  ambient: 1.25,
  material: 1.2,
  interaction: 1.4,
  reader: 1.25,
  card: 1.5,
  link: 1.25,
});

export function webglPixelRatio(profile) {
  const cap = pixelRatioCaps[profile] ?? 1;
  const quality = document.documentElement.dataset.webglDegraded === "true" ? .75 : 1;
  return Math.min(window.devicePixelRatio || 1, cap * quality);
}

export const webglBudget = Object.freeze({
  pixelRatioCaps,
  maximumContexts: 4,
  contextRestoreTimeout: 2000,
  slowFrameMs: 24,
  materialSettleThreshold: .002,
});
