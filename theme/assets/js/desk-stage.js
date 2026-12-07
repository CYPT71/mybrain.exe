const desktopScene = matchMedia("(min-width: 1000px)");
const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
let frame;
let pointerX = 0;
let pointerY = 0;

function clearStage() {
  document.documentElement.style.removeProperty("--desk-stage-x");
  document.documentElement.style.removeProperty("--desk-stage-y");
}

function paintStage() {
  frame = undefined;
  document.documentElement.style.setProperty("--desk-stage-x", pointerX.toFixed(3));
  document.documentElement.style.setProperty("--desk-stage-y", pointerY.toFixed(3));
}

function updateStage(event) {
  if (!desktopScene.matches || reducedMotion.matches || event.pointerType === "touch") return;
  pointerX = (event.clientX / Math.max(1, innerWidth) - 0.5) * 2;
  pointerY = (event.clientY / Math.max(1, innerHeight) - 0.5) * 2;
  if (!frame) frame = requestAnimationFrame(paintStage);
}

addEventListener("pointermove", updateStage, { passive: true });
addEventListener("pointerleave", clearStage);
desktopScene.addEventListener("change", event => { if (!event.matches) clearStage(); });
reducedMotion.addEventListener("change", event => { if (event.matches) clearStage(); });
