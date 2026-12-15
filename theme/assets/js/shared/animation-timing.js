export const smoothstep = t => t * t * (3 - 2 * t);

// Shared interaction durations in milliseconds. Geometry remains authored in GLB;
// shortening its playback does not remove poses, content or cancellation hooks.
export const animationTiming = Object.freeze({
  pageTurn: 900,
  chapterJump: 1200,
  pull: 120,
  carry: 220,
  place: 180,
  open: 260,
  close: 160,
  expand: 220,
  discard: 800,
  fade: 80,
});
