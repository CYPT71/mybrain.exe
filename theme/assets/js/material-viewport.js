/** DOM rectangles use a top-left origin; WebGL uses a bottom-left origin. */
export function materialViewport(bounds, clip, width, height, ratio) {
  const left = Math.max(0, bounds.left, clip?.left ?? 0);
  const right = Math.min(width, bounds.right, clip?.right ?? width);
  const top = Math.max(0, bounds.top, clip?.top ?? 0);
  const bottom = Math.min(height, bounds.bottom, clip?.bottom ?? height);
  if (right <= left || bottom <= top || !bounds.width || !bounds.height) return null;
  const x = Math.round(left * ratio);
  const y = Math.round((height - bottom) * ratio);
  return {
    viewport: [Math.round(bounds.left * ratio), Math.round((height - bounds.bottom) * ratio), Math.max(1, Math.round(bounds.width * ratio)), Math.max(1, Math.round(bounds.height * ratio))],
    scissor: [x, y, Math.round(right * ratio) - x, Math.round((height - top) * ratio) - y],
  };
}
