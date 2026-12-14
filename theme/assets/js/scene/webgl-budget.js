import { contextLimits } from "../engine/limits.js";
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

export function pageTextureRatio(width, height, requested = 1.25, faces = 1) {
  const ratio = Number.isFinite(requested) && requested > 0 ? requested : 1;
  return Math.min(ratio, 2048 / Math.max(1, width), 2048 / Math.max(1, height), Math.sqrt(Math.min(2_000_000, 6_000_000 / Math.max(1, faces)) / Math.max(1, width * height)));
}

export const webglBudget = Object.freeze({
  maximumPageTexturePixels: 2_000_000,
  maximumTurnTexturePixels: 6_000_000,
  maximumCachedTextureBytes: 16_000_000,
  maximumPageTextureDimension: 2048,
  pixelRatioCaps,
  ...contextLimits,
  slowFrameMs: 24,
  materialSettleThreshold: .002,
});
