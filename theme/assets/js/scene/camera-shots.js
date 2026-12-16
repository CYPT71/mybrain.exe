import { smoothstep } from "@/shared/animation-timing.js";

// Camera shots: keyframes of a virtual camera, played on transform only (GPU-composited).
// x = tilt (rotateX, deg), y = pan (rotateY, deg), z = dolly (translateZ, px).
// Keyframes are spread evenly over a stage; each stage starts where the previous one ended.
// The journeys end their carry on the "load" breathing pose (1.4°, -0.7°) and land at rest,
// so the book still falls exactly on the reader's page.
const rest = { x: 0, y: 0, z: 0 };
const loading = { x: 1.4, y: -0.7, z: 0 };
export const shots = Object.freeze({
  library: {
    // The pull often lasts a frame or two (the first WebGL frame is slow): it barely moves,
    // and the low angle opens the carry instead.
    pull: [rest, { x: -1, y: 1.5, z: 10 }],
    carry: [{ x: -1, y: 1.5, z: 10 }, { x: -4, y: 6, z: 40 }, { x: 3, y: -10, z: 90 }, loading], // low angle, then a slow orbit
    place: [loading, { x: 0.6, y: 3, z: 24 }, rest],
    open: [rest, rest],
  },
  note: {
    pull: [rest, { x: 0.5, y: -1, z: 5 }],
    carry: [{ x: 0.5, y: -1, z: 5 }, { x: 9, y: -16, z: 70 }, loading], // the wide swing out of the notebook
    place: [loading, { x: 0.7, y: 6, z: 20 }, rest],
    open: [rest, rest],
  },
  reader: {
    expand: [{ x: 7, y: 0, z: -60 }, rest], // the book rises toward the reader
    collapse: [rest, { x: 5, y: 0, z: -40 }],
    lean: 1.5, // during a page turn the spread leans toward the turning leaf (deg), flat at both ends
  },
});

// Smaller screens distort more: phones and short landscapes get 60 % of the angles.
export function cameraAmplitude() {
  return Math.min(innerWidth, innerHeight * 1.6) < 700 ? 0.6 : 1;
}

export function cameraAt(shot, stage, progress, amplitude = cameraAmplitude()) {
  const keys = shots[shot]?.[stage];
  if (!keys) return rest;
  const t = Math.min(1, Math.max(0, progress)) * (keys.length - 1);
  const index = Math.min(keys.length - 2, Math.floor(t));
  const local = smoothstep(t - index);
  const from = keys[index];
  const to = keys[index + 1];
  const mix = (key) => (from[key] + (to[key] - from[key]) * local) * amplitude;
  return { x: mix("x"), y: mix("y"), z: mix("z") };
}

// Page-turn lean: 0 at the start and the end of the turn, at most `reader.lean` halfway.
export function leanAt(progress, forward, amplitude = cameraAmplitude()) {
  return Math.sin(Math.min(1, Math.max(0, progress)) * Math.PI) * shots.reader.lean * amplitude * (forward ? -1 : 1);
}

export function applyCamera(element, pose) {
  element.style.setProperty("--cam-x", `${pose.x.toFixed(3)}deg`);
  element.style.setProperty("--cam-y", `${pose.y.toFixed(3)}deg`);
  element.style.setProperty("--cam-z", `${pose.z.toFixed(2)}px`);
}

export function clearCamera(element) {
  for (const name of ["--cam-x", "--cam-y", "--cam-z"]) element.style.removeProperty(name);
}
