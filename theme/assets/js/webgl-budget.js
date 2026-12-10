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
  return Math.min(window.devicePixelRatio || 1, cap);
}

export const webglBudget = Object.freeze({
  pixelRatioCaps,
  materialSettleThreshold: .002,
  paperFlightDuration: 1740,
  paperBallColumns: 48,
  paperBallRows: 32,
});
