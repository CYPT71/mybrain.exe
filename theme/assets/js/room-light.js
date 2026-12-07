const room = new Proxy({}, {
  set(state, name, value) {
    state[name] = value;
    document.documentElement.style.setProperty(`--room-${name}`, value);
    window.dispatchEvent(new CustomEvent("roomlightchange", { detail: { ...state } }));
    return true;
  }
});

const interactivePointer = matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
let ambientX = 50;
let ambientY = 18;
let currentX = ambientX;
let currentY = ambientY;
let targetX = ambientX;
let targetY = ambientY;
let pointerPosition;
let lightFrame = 0;
let lastLightFrame = 0;

function updateLightTarget() {
  if (pointerPosition && interactivePointer.matches) {
    targetX = Math.max(8, Math.min(92, ambientX + (pointerPosition.x - .5) * 34));
    targetY = Math.max(6, Math.min(56, ambientY + (pointerPosition.y - .5) * 22));
  } else {
    targetX = ambientX;
    targetY = ambientY;
  }
  if (!lightFrame) lightFrame = requestAnimationFrame(animateLight);
}

function animateLight(timestamp) {
  if (timestamp - lastLightFrame < 32) {
    lightFrame = requestAnimationFrame(animateLight);
    return;
  }
  lastLightFrame = timestamp;
  currentX += (targetX - currentX) * .14;
  currentY += (targetY - currentY) * .14;
  room["light-x"] = `${currentX.toFixed(2)}%`;
  room["light-y"] = `${currentY.toFixed(2)}%`;

  if (Math.abs(targetX - currentX) > .12 || Math.abs(targetY - currentY) > .12) {
    lightFrame = requestAnimationFrame(animateLight);
  } else {
    currentX = targetX;
    currentY = targetY;
    room["light-x"] = `${currentX.toFixed(2)}%`;
    room["light-y"] = `${currentY.toFixed(2)}%`;
    lightFrame = 0;
  }
}

function updateRoomLight() {
  const now = new Date();
  const hour = now.getHours() + now.getMinutes() / 60;
  const day = Math.max(0, Math.min(1, (hour - 5.5) / 2.5)) * (1 - Math.max(0, Math.min(1, (hour - 17) / 3)));
  const angle = (hour - 6) / 14 * 1.8 - .9;
  ambientX = 50 + Math.sin(angle) * 36;
  ambientY = 12 + (1 - Math.cos(angle)) * 20;
  room.daylight = day.toFixed(2);
  room.warmth = day > .15 ? "rgba(255, 238, 195, .48)" : "rgba(255, 176, 94, .30)";
  updateLightTarget();
}

window.addEventListener("pointermove", event => {
  if (!interactivePointer.matches) return;
  pointerPosition = {
    x: event.clientX / Math.max(1, innerWidth),
    y: event.clientY / Math.max(1, innerHeight),
  };
  updateLightTarget();
}, { passive: true });

function resetPointerLight() {
  pointerPosition = undefined;
  updateLightTarget();
}

document.addEventListener("pointerleave", resetPointerLight);
window.addEventListener("blur", resetPointerLight);
interactivePointer.addEventListener("change", event => {
  if (!event.matches) resetPointerLight();
});

updateRoomLight();
window.setInterval(updateRoomLight, 60_000);
